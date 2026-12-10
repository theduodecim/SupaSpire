import { verifyCrossOwnerRead } from './synsema';

export type Settings = {
  authSession: boolean;
  reservationsTable: boolean;
  ownerColumn: boolean;
  rls: boolean;
  readPolicy: 'none' | 'owner';
};

export type Topology = {
  database: boolean;
  auth: boolean;
  frontendDatabase: boolean;
  frontendAuth: boolean;
};

export type Result = {
  id: 'T1' | 'T2' | 'T3' | 'T4' | 'T5';
  actor: string;
  operation: string;
  expected: string;
  observed: string;
  passed: boolean;
  reason: string;
  source: string;
  unavailable?: boolean;
};

export type ContractState = {
  accepted: boolean;
  revision: number;
  settings: Settings;
  topology: Topology;
  results: Result[];
  testedRevision: number | null;
  delivered: boolean;
};

const reservations = [
  { id: 'A1', ownerId: 'alice', date: '2026-12-12', status: 'confirmada' },
  { id: 'B1', ownerId: 'bob', date: '2026-12-12', status: 'confirmada' },
] as const;

type OwnerId = (typeof reservations)[number]['ownerId'];
type ReservationId = (typeof reservations)[number]['id'];

const readCases = [
  { id: 'T1', actor: 'Alice', identity: 'alice', expected: ['A1'], target: null },
  { id: 'T2', actor: 'Bob', identity: 'bob', expected: ['B1'], target: null },
  { id: 'T3', actor: 'Alice', identity: 'alice', expected: [], target: 'B1' },
  { id: 'T4', actor: 'Visitante', identity: null, expected: [], target: null },
] as const;

type ReadOutcome =
  | { available: false; reason: string }
  | { available: true; rows: ReservationId[]; reason: string };

function readReservations(
  settings: Settings,
  topology: Topology,
  identity: OwnerId | null,
  target: ReservationId | null,
): ReadOutcome {
  if (!topology.database || !topology.frontendDatabase) {
    return { available: false, reason: 'Falta conectar el Frontend a Database.' };
  }
  if (!settings.reservationsTable) {
    return { available: false, reason: 'La tabla simulada de reservas todavía no existe.' };
  }

  const requestedRows = reservations.filter(({ id }) => target === null || id === target);
  if (!settings.rls) {
    return {
      available: true,
      rows: requestedRows.map(({ id }) => id),
      reason: 'El escenario concede SELECT a los roles de prueba. Con RLS desactivada, esas filas quedan visibles.',
    };
  }
  if (settings.readPolicy === 'none') {
    return {
      available: true,
      rows: [],
      reason: 'RLS está activa y no hay una política de lectura aplicable. La consulta devuelve cero filas.',
    };
  }
  if (!settings.ownerColumn) {
    return {
      available: false,
      reason: 'La política por propietario necesita una columna de propietario en la tabla.',
    };
  }
  const session = topology.auth && topology.frontendAuth && settings.authSession ? identity : null;
  if (!session) {
    return {
      available: true,
      rows: [],
      reason: identity
        ? 'El Frontend no suministra una sesión para este usuario. La política exige un propietario autenticado.'
        : 'El visitante no tiene sesión. La política exige un propietario autenticado.',
    };
  }

  const rows = requestedRows.filter(({ ownerId }) => ownerId === session).map(({ id }) => id);
  return {
    available: true,
    rows,
    reason: rows.length
      ? 'La política deja visibles solo las filas cuyo propietario coincide con la sesión.'
      : 'La reserva solicitada pertenece a otro usuario. La política la excluye del resultado.',
  };
}

function describeRows(rows: readonly ReservationId[]) {
  return rows.length ? rows.join(', ') : 'Ninguna fila';
}

async function evaluate(settings: Settings, topology: Topology): Promise<Result[]> {
  const source = 'Simulación local';
  const reads = await Promise.all(readCases.map(async ({ id, actor, identity, expected, target }): Promise<Result> => {
    const outcome = readReservations(settings, topology, identity, target);
    let enginePassed: boolean | undefined;
    let engineUnavailable = false;
    if (id === 'T3' && outcome.available) {
      try {
        enginePassed = await verifyCrossOwnerRead(outcome.rows);
      } catch {
        engineUnavailable = true;
      }
    }
    const passed = outcome.available &&
      outcome.rows.length === expected.length &&
      expected.every((row) => outcome.rows.includes(row));
    return {
      id,
      actor,
      operation: target ? `Leer la reserva ${target}` : 'Leer reservas',
      expected: describeRows(expected),
      observed: outcome.available ? describeRows(outcome.rows) : 'Consulta no ejecutada',
      passed: engineUnavailable ? false : enginePassed ?? passed,
      reason: engineUnavailable
        ? 'Synsema WASM no pudo evaluar esta consulta. Vuelve a ejecutar las pruebas.'
        : outcome.reason,
      source: id === 'T3' && outcome.available ? 'Synsema WASM' : source,
      ...(engineUnavailable ? { unavailable: true } : {}),
    };
  }));

  const separateOwners = new Set(reservations.map(({ ownerId }) => ownerId)).size >= 2;
  const checks = [
    { ok: topology.database && topology.frontendDatabase, label: 'conexión a Database' },
    { ok: settings.reservationsTable, label: 'tabla de reservas' },
    { ok: settings.ownerColumn && separateOwners, label: 'dos reservas de propietarios distintos' },
    { ok: topology.auth && topology.frontendAuth && settings.authSession, label: 'sesión suministrada por Auth' },
    { ok: settings.rls, label: 'RLS activa' },
    { ok: settings.readPolicy === 'owner', label: 'política SELECT por propietario autenticado' },
  ];
  const missing = checks.filter(({ ok }) => !ok).map(({ label }) => label);
  return [...reads, {
    id: 'T5',
    actor: 'Inspector',
    operation: 'Inspeccionar configuración',
    expected: 'Tabla, identidad, RLS y política coherentes',
    observed: missing.length ? `Falta: ${missing.join(', ')}.` : 'Configuración coherente',
    passed: missing.length === 0,
    reason: missing.length
      ? 'Los resultados de lectura requieren una topología funcional y datos de dos propietarios.'
      : 'La topología conecta Database y Auth con el Frontend, contiene A1 y B1 y aplica RLS a la lectura.',
    source,
  }];
}

export class CafeContract {
  private testGeneration = 0;
  private current: ContractState = {
    accepted: false,
    revision: 0,
    settings: {
      authSession: false,
      reservationsTable: false,
      ownerColumn: false,
      rls: false,
      readPolicy: 'none',
    },
    topology: {
      database: false,
      auth: false,
      frontendDatabase: false,
      frontendAuth: false,
    },
    results: [],
    testedRevision: null,
    delivered: false,
  };

  get state(): ContractState {
    return {
      ...this.current,
      settings: { ...this.current.settings },
      topology: { ...this.current.topology },
      results: this.current.results.map((result) => ({ ...result })),
    };
  }

  get canDeliver() {
    const { accepted, delivered, results, revision, testedRevision } = this.current;
    return accepted && !delivered && testedRevision === revision && results.length === 5 &&
      results.every(({ passed }) => passed);
  }

  accept() {
    this.current.accepted = true;
  }

  async restore(saved: ContractState) {
    this.testGeneration++;
    this.current = {
      ...saved,
      settings: { ...saved.settings },
      topology: { ...saved.topology },
      results: [],
      testedRevision: null,
      delivered: false,
    };
    if (saved.accepted && saved.testedRevision === saved.revision) {
      await this.runTests();
      if (saved.delivered) this.deliver();
    }
  }

  setTopology(topology: Topology) {
    if (!this.current.accepted || this.current.delivered) return;
    const next = {
      ...topology,
      frontendDatabase: topology.database && topology.frontendDatabase,
      frontendAuth: topology.auth && topology.frontendAuth,
    };
    const keys = Object.keys(next) as (keyof Topology)[];
    if (keys.every((key) => next[key] === this.current.topology[key])) return;

    const settings = { ...this.current.settings };
    if (this.current.topology.auth && !next.auth) settings.authSession = false;
    if (this.current.topology.database && !next.database) {
      settings.reservationsTable = false;
      settings.ownerColumn = false;
      settings.rls = false;
      settings.readPolicy = 'none';
    }
    this.current.settings = settings;
    this.current.topology = next;
    this.current.revision++;
  }

  applySettings(settings: Partial<Settings>) {
    if (!this.current.accepted || this.current.delivered) return;
    const next = { ...this.current.settings, ...settings };
    const keys = Object.keys(next) as (keyof Settings)[];
    if (keys.every((key) => next[key] === this.current.settings[key])) return;

    this.current.settings = next;
    this.current.revision++;
  }

  async runTests(): Promise<Result[]> {
    if (this.current.accepted && !this.current.delivered) {
      const { settings, topology, revision } = this.current;
      const generation = ++this.testGeneration;
      const results = await evaluate(settings, topology);
      if (this.testGeneration === generation && this.current.revision === revision && !this.current.delivered) {
        this.current.results = results;
        this.current.testedRevision = revision;
      }
    }
    return this.state.results;
  }

  deliver(): boolean {
    if (!this.canDeliver) return false;
    this.current.delivered = true;
    return true;
  }
}
