const rows = [
  { id: 'A1', owner_id: 'alice', fecha: '2026-12-12', estado: 'confirmada' },
  { id: 'B1', owner_id: 'bob', fecha: '2026-12-12', estado: 'confirmada' },
] as const;
type Column = keyof typeof rows[number];
const columns = ['id', 'owner_id', 'fecha', 'estado'] as const;
const exercises = [
  { label: 'Reservas de Alice', target: 'Devuelve solo la columna id de las reservas de alice.', columns: ['id'], matches: [['A1']] },
  { label: 'Estado de Bob', target: 'Devuelve id y estado de las reservas de bob, respetando el orden de las columnas.', columns: ['id', 'estado'], matches: [['B1', 'confirmada']] },
];
const statement = /^select\s+([\w*,\s]+?)\s+from\s+([a-z_][\w]*)(?:\s+where\s+([a-z_][\w]*)\s*=\s*'([^']*)')?(?:\s+limit\s+(\d+))?\s*;?$/i;
const supportedColumn = (field: string): field is Column => (columns as readonly string[]).includes(field);

function evaluate(query: string) {
  const input = query.trim();
  const keyword = /^[a-z_]+/i.exec(input)?.[0].toLowerCase();
  if (keyword && keyword !== 'select' && ['insert', 'update', 'delete', 'drop', 'alter', 'create', 'grant', 'with', 'truncate'].includes(keyword)) {
    return { kind: 'unsupported' as const, message: 'El laboratorio admite consultas SELECT sobre la tabla ficticia.' };
  }
  const words = input.replace(/'[^']*'/g, "''");
  if (/\b(join|group|order|union|having|offset|distinct|and|or)\b/i.test(words) || /;\s*\S/.test(words)) {
    return { kind: 'unsupported' as const, message: 'Usa una sola consulta, con igualdad opcional en WHERE y un LIMIT opcional.' };
  }
  const match = statement.exec(input);
  if (!match || input.length > 550) {
    return { kind: 'syntax' as const, message: 'Revisa SELECT columnas FROM reservas. En WHERE, escribe el valor entre comillas simples.' };
  }

  const [, projection, table, filter, value, limit] = match;
  if (table.toLowerCase() !== 'reservas') {
    return { kind: 'unsupported' as const, message: 'La única tabla disponible en este laboratorio es reservas.' };
  }
  const fields = projection.trim() === '*' ? [...columns] : projection.toLowerCase().split(',').map((name) => name.trim());
  const where = filter?.toLowerCase();
  if (!fields.every(supportedColumn) || (where && !supportedColumn(where))) {
    return { kind: 'syntax' as const, message: 'Hay un campo desconocido o una coma fuera de lugar. Revisa las columnas disponibles.' };
  }
  const field = where && supportedColumn(where) ? where : null;
  const matching = rows.filter((row) => field === null || row[field] === value);
  const values = (limit === undefined ? matching : matching.slice(0, Number(limit)))
    .map((row) => fields.map((column) => row[column]));
  return { kind: 'rows' as const, fields, values };
}

export function mountSqlLab(button: HTMLButtonElement, dialog: HTMLDialogElement) {
  dialog.innerHTML = `
    <form method="dialog" class="sql-header">
      <div><p class="contract-id">Sandbox didáctico</p><h2 id="sql-title">Laboratorio SQL</h2></div>
      <button type="submit">Cerrar</button>
    </form>
    <p>Consultas de lectura sobre dos filas ficticias. Este ejercicio está separado de Supabase y de las reglas de tu contrato.</p>
    <label for="sql-exercise">Ejercicio</label>
    <select id="sql-exercise">${exercises.map(({ label }, index) => `<option value="${index}">${label}</option>`).join('')}</select>
    <p id="sql-target"></p>
    <p>Tabla <code>reservas</code> · campos <code>id</code>, <code>owner_id</code>, <code>fecha</code>, <code>estado</code>.</p>
    <details>
      <summary>Datos de referencia y sintaxis</summary>
      <ul><li>A1 · alice · 2026-12-12 · confirmada</li><li>B1 · bob · 2026-12-12 · confirmada</li></ul>
      <p><code>SELECT campo FROM reservas WHERE campo = 'valor' LIMIT 1</code></p>
    </details>
    <label for="sql-query">Consulta</label>
    <textarea id="sql-query" maxlength="550" spellcheck="false" placeholder="SELECT … FROM reservas"></textarea>
    <div class="sql-actions"><button type="button" id="sql-run" disabled>Evaluar consulta</button><button type="button" id="sql-clear">Limpiar</button></div>
    <p id="sql-result" role="status"></p>
    <div id="sql-rows"></div>
    <details id="sql-history-panel" hidden><summary>Últimos intentos del ejercicio</summary><ol id="sql-history"></ol></details>
  `;
  const choice = dialog.querySelector<HTMLSelectElement>('#sql-exercise')!;
  const target = dialog.querySelector<HTMLElement>('#sql-target')!;
  const query = dialog.querySelector<HTMLTextAreaElement>('#sql-query')!;
  const run = dialog.querySelector<HTMLButtonElement>('#sql-run')!;
  const status = dialog.querySelector<HTMLElement>('#sql-result')!;
  const tableContainer = dialog.querySelector<HTMLElement>('#sql-rows')!;
  const historyPanel = dialog.querySelector<HTMLDetailsElement>('#sql-history-panel')!;
  const history = dialog.querySelector<HTMLOListElement>('#sql-history')!;
  const historyByTask = [[], []] as string[][];

  function pending() {
    run.disabled = !query.value.trim();
    status.dataset.state = run.disabled ? 'empty' : 'pending';
    status.textContent = run.disabled ? '' : 'Consulta pendiente de evaluación.';
    tableContainer.replaceChildren();
  }

  function renderHistory() {
    const logs = historyByTask[choice.selectedIndex]!;
    historyPanel.hidden = !logs.length;
    history.replaceChildren(...logs.map((text) => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
  }

  function renderTable(fields: readonly string[], values: readonly string[][]) {
    const table = document.createElement('table');
    table.createCaption().textContent = values.length ? 'Filas observadas' : 'Sin filas';
    const header = table.createTHead().insertRow();
    for (const field of fields) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = field;
      header.append(th);
    }
    const body = table.createTBody();
    for (const row of values) {
      const entry = body.insertRow();
      for (const value of row) entry.insertCell().textContent = value;
    }
    tableContainer.replaceChildren(table);
  }

  function runQuery() {
    const result = evaluate(query.value);
    const exercise = exercises[choice.selectedIndex]!;
    if (result.kind === 'rows') {
      const passes = JSON.stringify(result.fields) === JSON.stringify(exercise.columns)
        && JSON.stringify(result.values) === JSON.stringify(exercise.matches);
      status.dataset.state = passes ? 'pass' : 'incorrect';
      status.textContent = passes ? 'PASS · La consulta cumple el requisito.'
        : 'Resultado incorrecto. La consulta se ejecutó sobre las filas ficticias. Revisa la proyección y el filtro.';
      renderTable(result.fields, result.values);
    } else {
      status.dataset.state = result.kind;
      status.textContent = (result.kind === 'syntax' ? 'Error de sintaxis o campo · ' : 'Operación no soportada · ') + result.message;
      tableContainer.replaceChildren();
    }
    const logs = historyByTask[choice.selectedIndex]!;
    logs.unshift(`${status.textContent} — ${query.value.trim()}`);
    logs.splice(5);
    renderHistory();
  }

  function renderExercise() {
    target.textContent = exercises[choice.selectedIndex]!.target;
    pending();
    renderHistory();
  }
  button.addEventListener('click', () => { dialog.showModal(); query.focus(); });
  choice.addEventListener('change', renderExercise);
  query.addEventListener('input', pending);
  run.addEventListener('click', runQuery);
  dialog.querySelector('#sql-clear')!.addEventListener('click', () => { query.value = ''; pending(); query.focus(); });
  renderExercise();
}
