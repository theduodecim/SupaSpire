import './contract.css';
import type { CafeContract } from './contract';
import type { Service } from './workspace';

const requirements = [
  'Configurar una tabla de reservas con un propietario por fila.',
  'Identificar al cliente mediante una sesión autenticada.',
  'Activar RLS en la tabla de reservas.',
  'Permitir que solo el propietario autenticado lea sus filas.',
  'Demostrar el aislamiento sin bloquear el acceso legítimo.',
];

const cases = [
  'Alice consulta reservas. Debe recibir solo A1.',
  'Bob consulta reservas. Debe recibir solo B1.',
  'Alice intenta leer B1. No debe recibir ninguna fila.',
  'Un visitante consulta reservas. No debe recibir ninguna fila.',
  'La tabla, el contexto de identidad y la política deben estar configurados.',
];

function property(list: HTMLDListElement, label: string, value: unknown) {
  const term = document.createElement('dt');
  term.textContent = label;
  const description = document.createElement('dd');
  if (Array.isArray(value)) {
    description.textContent = value.length ? value.join(', ') : 'Ninguna fila';
  } else {
    description.textContent = String(value ?? '—');
  }
  list.append(term, description);
}

export function mountContract(
  root: HTMLElement,
  contract: CafeContract,
  onContractChange?: (deliveredNow: boolean) => void,
  briefMount?: HTMLElement,
): { render(selected: Service | null): void } {
  root.innerHTML = `
    <section class="contract-section" id="contract-brief" aria-labelledby="contract-objective">
      <h2 id="contract-objective">El encargo</h2>
      <details>
        <summary>Requisitos y casos de prueba</summary>
        <ol>${requirements.map((requirement) => `<li>${requirement}</li>`).join('')}</ol>
        <ol class="contract-cases">${cases.map((test) => `<li>${test}</li>`).join('')}</ol>
      </details>
      <button type="button" class="contract-primary" id="accept-contract">Aceptar contrato</button>
      <p class="contract-note" id="contract-progress" role="status" hidden>Contrato en curso.</p>
    </section>
    <section class="contract-section" id="contract-inspector" aria-labelledby="settings-title" hidden>
      <h2 id="settings-title">Configuración</h2>
      <p class="contract-note" id="settings-hint">Selecciona Database o Auth en la mesa.</p>
      <form id="contract-settings" hidden>
        <fieldset id="auth-settings" hidden>
          <legend>Auth</legend>
          <label class="contract-option"><input type="checkbox" id="auth-session"> Proporcionar contexto de sesión</label>
        </fieldset>
        <fieldset id="database-settings" hidden>
          <legend>Database</legend>
          <label class="contract-option"><input type="checkbox" id="reservations-table"> Crear tabla de reservas</label>
          <label class="contract-option"><input type="checkbox" id="owner-column"> Registrar propietario por fila</label>
          <label class="contract-option"><input type="checkbox" id="rls-enabled"> Activar RLS en reservas</label>
          <label class="contract-policy" for="read-policy">Política de lectura</label>
          <select id="read-policy">
            <option value="none">Sin política</option>
            <option value="owner">Propietario autenticado</option>
          </select>
        </fieldset>
        <div class="contract-action-row">
          <button type="submit" class="contract-primary" id="apply-settings">Aplicar</button>
          <button type="button" id="cancel-settings">Cancelar</button>
        </div>
        <p class="contract-note" id="settings-note" role="status"></p>
      </form>
    </section>
    <section class="contract-section" id="contract-checks" aria-labelledby="contract-checks-title" hidden>
      <h2 id="contract-checks-title">Pruebas de aislamiento</h2>
      <p class="contract-note">Alice, Bob y las reservas son datos del ejercicio.</p>
      <button type="button" id="run-tests">Ejecutar T1–T5</button>
      <p class="contract-note" id="tests-status" role="status"></p>
      <ol id="test-results" aria-label="Resultados de prueba"></ol>
      <button type="button" class="contract-primary" id="deliver-contract" disabled>Entregar contrato</button>
      <p class="contract-note" id="delivery-requirement">Aprueba T1–T5 en la revisión actual para entregar.</p>
      <div id="contract-summary" hidden>
        <h3>Contrato C01 completado</h3>
        <dl>
          <dt>DB · Database</dt><dd>Cada reserva tiene un propietario.</dd>
          <dt>AU · Auth</dt><dd>La sesión aporta identidad a la lectura.</dd>
          <dt>SC · Seguridad</dt><dd>RLS limita la lectura a las filas de su dueño.</dd>
        </dl>
        <p class="contract-note">Revisión validada. Consulta el estado de guardado debajo.</p>
      </div>
    </section>
  `;

  function element<T extends HTMLElement>(id: string): T {
    return root.querySelector<T>(`#${id}`)!;
  }

  const accept = element<HTMLButtonElement>('accept-contract');
  const progress = element('contract-progress');
  const inspector = element('contract-inspector');
  const settingsHint = element('settings-hint');
  const form = element<HTMLFormElement>('contract-settings');
  const authFields = element('auth-settings');
  const databaseFields = element('database-settings');
  const authSession = element<HTMLInputElement>('auth-session');
  const reservationsTable = element<HTMLInputElement>('reservations-table');
  const ownerColumn = element<HTMLInputElement>('owner-column');
  const rls = element<HTMLInputElement>('rls-enabled');
  const readPolicy = element<HTMLSelectElement>('read-policy');
  const apply = element<HTMLButtonElement>('apply-settings');
  const cancel = element<HTMLButtonElement>('cancel-settings');
  const settingsNote = element('settings-note');
  const checks = element('contract-checks');
  const run = element<HTMLButtonElement>('run-tests');
  const testsStatus = element('tests-status');
  const resultList = element<HTMLOListElement>('test-results');
  const deliver = element<HTMLButtonElement>('deliver-contract');
  const deliveryRequirement = element('delivery-requirement');
  const summary = element('contract-summary');
  briefMount?.append(element('contract-brief'));

  let selected: Service | null = null;
  let committedAuth: boolean | undefined;
  let committedDatabaseKey = '';
  let resultsKey = '';
  let testing = false;
  let authPlaced = false;
  let databasePlaced = false;

  function resetAuth() {
    authSession.checked = contract.state.settings.authSession;
  }

  function resetDatabase() {
    const settings = contract.state.settings;
    reservationsTable.checked = settings.reservationsTable;
    ownerColumn.checked = settings.ownerColumn;
    rls.checked = settings.rls;
    readPolicy.value = settings.readPolicy;
  }

  function readDraft() {
    const policy = readPolicy.value === 'owner' ? 'owner' : 'none';
    return {
      reservationsTable: reservationsTable.checked,
      ownerColumn: ownerColumn.checked,
      rls: rls.checked,
      readPolicy: policy,
    } as const;
  }

  function renderDraftState() {
    const { settings: saved, delivered } = contract.state;
    const draft = readDraft();
    const authChanged = authSession.checked !== saved.authSession;
    const databaseChanged = draft.reservationsTable !== saved.reservationsTable
      || draft.ownerColumn !== saved.ownerColumn
      || draft.rls !== saved.rls
      || draft.readPolicy !== saved.readPolicy;
    const changed = selected === 'auth' ? authChanged : selected === 'database' && databaseChanged;
    const pending = [
      ...(authChanged ? ['Auth'] : []),
      ...(databaseChanged ? ['Database'] : []),
    ];

    apply.disabled = !changed;
    cancel.disabled = !changed;
    settingsNote.textContent = changed ? 'Cambios sin aplicar. Las pruebas usan la última configuración aplicada.' : '';
    deliver.disabled = testing || !contract.canDeliver || pending.length > 0;
    deliveryRequirement.hidden = delivered || !deliver.disabled;
    deliveryRequirement.textContent = pending.length > 0
      ? `Selecciona ${pending.join(' y ')} y aplica o cancela los cambios pendientes antes de entregar.`
      : 'Aprueba T1–T5 en la revisión actual para entregar.';
  }

  function renderResults() {
    const { results, revision, testedRevision } = contract.state;
    const stale = results.length > 0 && testedRevision !== revision;
    if (results.length === 0) {
      testsStatus.textContent = 'Todavía no ejecutaste las pruebas.';
    } else if (stale) {
      testsStatus.textContent = 'Cambió la arquitectura. Ejecuta las pruebas de nuevo.';
    } else {
      const passed = results.filter((result) => result.passed).length;
      testsStatus.textContent = `${passed} de ${results.length} pruebas aprobadas · Revisión ${revision}`;
    }

    if (testing) testsStatus.textContent = 'Evaluando la revisión con el motor local y Synsema WASM…';
    const resultsSignature = JSON.stringify([stale, results]);
    if (resultsSignature === resultsKey) return;
    resultsKey = resultsSignature;
    const expanded = new Set(
      Array.from(resultList.querySelectorAll('li:has(details[open])'), (row) =>
        row.getAttribute('data-test-id')),
    );
    const rows = results.map((result) => {
      const row = document.createElement('li');
      row.dataset.testId = result.id;
      row.dataset.status = stale ? 'stale' : result.unavailable ? 'unavailable' : result.passed ? 'pass' : 'fail';

      const details = document.createElement('details');
      details.open = expanded.has(result.id);
      const heading = document.createElement('summary');
      const actor = document.createElement('span');
      actor.textContent = `${result.id} · ${result.actor}`;
      const badge = document.createElement('span');
      badge.className = 'test-badge';
      badge.textContent = stale ? 'Obsoleta' : result.unavailable ? 'Sin evaluar' : result.passed ? 'PASS' : 'FAIL';
      heading.append(actor, badge);

      const evidence = document.createElement('dl');
      property(evidence, 'Operación', result.operation);
      property(evidence, 'Esperado', result.expected);
      property(evidence, 'Observado', result.observed);
      property(evidence, 'Motivo', result.reason);
      property(evidence, 'Origen', result.source);

      details.append(heading, evidence);
      row.append(details);
      return row;
    });
    resultList.replaceChildren(...rows);
  }

  function render(currentSelection: Service | null) {
    selected = currentSelection;
    const { accepted, delivered, settings, topology } = contract.state;
    accept.hidden = accepted;
    progress.hidden = !accepted;
    progress.textContent = delivered ? 'Contrato completado.' : 'Contrato en curso.';
    inspector.hidden = !accepted || delivered;
    form.hidden = selected !== 'auth' && selected !== 'database';
    settingsHint.hidden = !form.hidden;
    authFields.hidden = selected !== 'auth';
    databaseFields.hidden = selected !== 'database';

    const { authSession, ...databaseSettings } = settings;
    if (committedAuth !== authSession || (authPlaced && !topology.auth)) {
      committedAuth = authSession;
      resetAuth();
    }
    const databaseKey = JSON.stringify(databaseSettings);
    if (committedDatabaseKey !== databaseKey || (databasePlaced && !topology.database)) {
      committedDatabaseKey = databaseKey;
      resetDatabase();
    }
    authPlaced = topology.auth;
    databasePlaced = topology.database;
    renderDraftState();

    checks.hidden = !accepted;
    run.hidden = delivered;
    run.disabled = testing;
    deliver.hidden = delivered;
    summary.hidden = !delivered;
    renderResults();
  }

  function notifyChange(deliveredNow = false) {
    render(selected);
    onContractChange?.(deliveredNow);
  }

  accept.addEventListener('click', () => {
    contract.accept();
    notifyChange();
  });

  form.addEventListener('input', renderDraftState);
  form.addEventListener('change', renderDraftState);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (selected === 'auth') {
      contract.applySettings({ authSession: authSession.checked });
    } else if (selected === 'database') {
      contract.applySettings(readDraft());
    }
    notifyChange();
  });

  cancel.addEventListener('click', () => {
    if (selected === 'auth') resetAuth();
    if (selected === 'database') resetDatabase();
    renderDraftState();
  });

  run.addEventListener('click', async () => {
    if (testing) return;
    testing = true;
    render(selected);
    try {
      await contract.runTests();
    } finally {
      testing = false;
      notifyChange();
    }
  });

  deliver.addEventListener('click', () => {
    if (deliver.disabled) return;
    notifyChange(contract.deliver());
  });

  render(null);
  return { render };
}
