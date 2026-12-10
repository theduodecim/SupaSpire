import { createClient } from '@supabase/supabase-js';
import type { ContractState, Result } from './contract';
import type { Service } from './workspace';

export interface SavedAttempt {
  contract: ContractState;
  slots: (Service | null)[];
}

interface AttemptStore {
  load(): Promise<SavedAttempt | null>;
  save(attempt: SavedAttempt): Promise<void>;
}

const contractId = 'cafe-connect';
const caseIds: ReadonlySet<string> = new Set(['T1', 'T2', 'T3', 'T4', 'T5']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2_147_483_647;
}

function isResult(value: unknown): value is Result {
  return isRecord(value)
    && typeof value.id === 'string'
    && caseIds.has(value.id)
    && typeof value.actor === 'string'
    && typeof value.operation === 'string'
    && typeof value.expected === 'string'
    && typeof value.observed === 'string'
    && typeof value.passed === 'boolean'
    && typeof value.reason === 'string'
    && typeof value.source === 'string'
    && (value.unavailable === undefined || typeof value.unavailable === 'boolean')
    && (value.unavailable !== true || (value.id === 'T3' && !value.passed));
}

function isContractState(value: unknown): value is ContractState {
  if (!isRecord(value)) return false;
  const { accepted, delivered, revision, testedRevision, results, topology, settings } = value;
  if (typeof accepted !== 'boolean' || typeof delivered !== 'boolean' || !isRevision(revision)) return false;
  if (!Array.isArray(results) || !Array.from(results).every(isResult)) return false;
  if (!isRecord(topology) || !isRecord(settings)) return false;
  if (typeof topology.database !== 'boolean' || typeof topology.frontendDatabase !== 'boolean'
    || typeof topology.auth !== 'boolean' || typeof topology.frontendAuth !== 'boolean') return false;
  if (typeof settings.authSession !== 'boolean' || typeof settings.reservationsTable !== 'boolean'
    || typeof settings.ownerColumn !== 'boolean' || typeof settings.rls !== 'boolean'
    || (settings.readPolicy !== 'none' && settings.readPolicy !== 'owner')) return false;

  if (!topology.auth && (topology.frontendAuth || settings.authSession)) return false;
  if (!topology.database
    && (topology.frontendDatabase || settings.reservationsTable || settings.ownerColumn
      || settings.rls || settings.readPolicy !== 'none')) return false;

  if (!accepted && (revision !== 0 || topology.auth || topology.database || testedRevision !== null)) return false;
  if (testedRevision === null) {
    return results.length === 0 && !delivered;
  }
  if (!isRevision(testedRevision) || testedRevision > revision || results.length !== caseIds.size
    || new Set(results.map(({ id }) => id)).size !== caseIds.size) return false;

  return !delivered || (accepted && testedRevision === revision && results.every(({ passed }) => passed));
}

function isSavedAttempt(value: unknown): value is SavedAttempt {
  if (!isRecord(value) || !isContractState(value.contract) || !Array.isArray(value.slots)) return false;
  const { slots, contract: { topology } } = value;
  if (slots.length !== 3 || slots[0] !== 'frontend') return false;
  if (![slots[1], slots[2]].every((slot) => slot === null || slot === 'database' || slot === 'auth')) return false;

  const databaseCount = slots.filter((slot) => slot === 'database').length;
  const authCount = slots.filter((slot) => slot === 'auth').length;
  return databaseCount === Number(topology.database) && authCount === Number(topology.auth);
}

let configuredStore: AttemptStore | undefined;

export function createAttemptStore(): AttemptStore | null {
  if (configuredStore) return configuredStore;

  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return null;

  const client = createClient(url, key, { auth: { detectSessionInUrl: false } });
  const guestLock = `supaspire:guest:${new URL(url).origin}`;
  let pendingIdentity: Promise<string> | undefined;
  let writes = Promise.resolve();

  async function sessionPlayerId() {
    const { data, error } = await client.auth.getSession();
    if (error) throw new Error('No se pudo recuperar la sesión de Supabase.', { cause: error });
    return data.session?.user.id ?? null;
  }

  async function resolveIdentity() {
    const existingPlayer = await sessionPlayerId();
    if (existingPlayer) return existingPlayer;

    const signIn = await client.auth.signInAnonymously();
    if (signIn.error || !signIn.data.session) {
      throw new Error('No se pudo iniciar una sesión anónima en Supabase.', { cause: signIn.error });
    }
    return signIn.data.session.user.id;
  }

  function getPlayerId() {
    if (!pendingIdentity) {
      // A separate browser lock keeps two new tabs from provisioning two guest users.
      const locks = globalThis.navigator?.locks;
      const attempt = locks ? locks.request(guestLock, resolveIdentity) : resolveIdentity();
      pendingIdentity = attempt.finally(() => { pendingIdentity = undefined; });
    }
    return pendingIdentity;
  }

  async function load(): Promise<SavedAttempt | null> {
    await writes;
    const playerId = await sessionPlayerId();
    if (!playerId) return null;
    const { data, error } = await client
      .from('cafe_attempts')
      .select('revision,snapshot')
      .eq('player_id', playerId)
      .eq('contract_id', contractId)
      .maybeSingle();
    if (error) throw new Error('No se pudo cargar la partida de Supabase.', { cause: error });
    if (!data) return null;

    const snapshot: unknown = data.snapshot;
    if (!isSavedAttempt(snapshot) || data.revision !== snapshot.contract.revision) {
      throw new Error('La partida de Supabase tiene un formato inválido.');
    }
    return snapshot;
  }

  async function save(attempt: SavedAttempt): Promise<void> {
    if (!isSavedAttempt(attempt)) throw new Error('La partida no tiene un formato válido para guardar.');
    const snapshot = structuredClone(attempt);
    const revision = snapshot.contract.revision;
    const operation = writes.then(async () => {
      const playerId = await getPlayerId();
      const { data, error } = await client
        .from('cafe_attempts')
        .upsert({
          player_id: playerId,
          contract_id: contractId,
          revision,
          snapshot,
        }, { onConflict: 'player_id,contract_id' })
        .select('player_id,contract_id,revision')
        .single();
      if (error) throw new Error('No se pudo guardar la partida en Supabase.', { cause: error });
      if (data.player_id !== playerId || data.contract_id !== contractId || data.revision !== revision) {
        throw new Error('Supabase no confirmó el guardado de esta revisión.');
      }
    });
    // Keep the queue usable after a rejected write, while returning the error to its caller.
    writes = operation.catch(() => {});
    return operation;
  }

  configuredStore = { load, save };
  return configuredStore;
}
