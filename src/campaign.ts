import './campaign.css';
import { enterpriseDistrict } from './enterprise';

export type CampaignDistrict = 'library' | 'market' | 'logistics' | 'enterprise';

type Choices = Record<string, string>;

interface Control {
  key: string;
  label: string;
  help: string;
  options: readonly (readonly [string, string])[];
  initial: string;
}

interface Observation {
  observed: string;
  reason: string;
  passed: boolean;
}

interface Test {
  actor: string;
  action: string;
  expected: string;
  run(choices: Choices): Observation;
}

export interface District {
  number: string;
  name: string;
  client: string;
  brief: string;
  skills: string[];
  controls: Control[];
  inventory: { name: string; relationship: string }[];
  tests: Test[];
  unlockedBy: string;
}

interface Evidence {
  revision: number;
  choices: Choices;
}

interface Attempt extends Evidence {
  tested: Evidence | null;
  delivered: boolean;
}

interface CampaignOptions {
  onDeliver(district: CampaignDistrict): void;
  isUnlocked(district: CampaignDistrict): boolean;
}

const libraryLoans = [
  { loan: 'PR-01', member: 'ana', book: 'Atlas de aves', file: 'ana/atlas.pdf' },
  { loan: 'PR-02', member: 'bruno', book: 'Guía de bosques', file: 'bruno/guia.pdf' },
] as const;

const marketProducts = [
  { id: 'P17', label: 'Set de cerámica', seller: 'eva' },
  { id: 'P28', label: 'Cuaderno artesanal', seller: 'lia' },
] as const;

const marketOrders = [
  { id: 'PED-41', product: 'P17', buyer: 'mar' },
  { id: 'PED-72', product: 'P28', buyer: 'noa' },
] as const;

const delivery = {
  id: 'ENV-17',
  assignee: 'lucia',
  initialStatus: 'En preparación',
  events: [
    { revision: 1, status: 'En tránsito' },
    { revision: 2, status: 'Entregado' },
  ],
} as const;

function result(observed: string, expected: string, reason: string): Observation {
  return { observed, reason, passed: observed === expected };
}

function inspectReady(missing: string[], success: string): Observation {
  if (missing.length) return result(missing.join(' · '), 'Configuración coherente', 'Completa las dependencias enumeradas antes de entregar.');
  return result('Configuración coherente', 'Configuración coherente', success);
}

function readOwnLoan(choices: Choices): Observation {
  if (choices.identity !== 'session') {
    return result('Sin sesión', 'PR-01', 'La lectura de préstamos necesita la identidad del socio.');
  }
  if (choices.relations !== 'linked') {
    return result('Libro o socio sin vincular', 'PR-01', 'Un préstamo necesita dos referencias independientes. Vincula el libro y la cuenta del socio.');
  }
  const loan = libraryLoans.find(({ member }) => member === 'ana');
  return result(loan?.loan ?? 'Ningún préstamo', 'PR-01', `La relación socio → préstamo → libro devuelve el préstamo de Ana de «${loan?.book}».`);
}

function storageRead(
  choices: Choices,
  member: 'ana' | 'bruno' | null,
  file: (typeof libraryLoans)[number]['file'],
  shouldRead: boolean,
) {
  const expected = shouldRead ? 'Objeto disponible' : 'Acceso denegado';
  const object = libraryLoans.find((loan) => loan.file === file);
  if (!object) return result('Objeto inexistente', expected, 'El identificador solicitado no existe en este escenario.');
  if (choices.bucket === 'public') {
    return result('Objeto disponible', expected, 'Cualquiera con la ruta puede leer un objeto de este bucket público. Usa un bucket privado para documentos de socios.');
  }
  if (choices.policy === 'none') {
    return result('Acceso denegado', expected, 'El bucket privado no tiene una política de lectura. También pierde acceso el propietario.');
  }
  if (member === null || choices.identity !== 'session') {
    return result('Acceso denegado', expected, 'El bucket privado requiere una sesión de socio para evaluar esta política.');
  }
  if (choices.policy === 'members') {
    return result('Objeto disponible', expected, 'La política comprueba que hay sesión, pero no compara el socio con el propietario del objeto.');
  }
  return member === object.member
    ? result('Objeto disponible', expected, 'La política del objeto compara su propietario con el socio de la sesión.')
    : result('Acceso denegado', expected, 'El documento pertenece a otro socio. La política excluye el objeto de la respuesta.');
}

function libraryEvidence(choices: Choices): Observation {
  const missing: string[] = [];
  if (choices.identity !== 'session') missing.push('Auth debe aportar la identidad del socio');
  if (choices.relations !== 'linked') missing.push('El préstamo debe vincular libro y socio');
  if (choices.bucket !== 'private') missing.push('El bucket debe ser privado');
  if (choices.policy !== 'owner') missing.push('La política de Storage debe comprobar propietario');
  return inspectReady(missing, 'Las referencias viven en Database. El bucket privado autoriza la lectura mediante la política propia de sus objetos.');
}

function invokeOrderReader(
  choices: Choices,
  principal: { role: 'buyer' | 'seller'; id: string } | null,
  requestedOrder: (typeof marketOrders)[number]['id'],
  shouldRead: boolean,
) {
  const expected = shouldRead ? requestedOrder : 'Acceso denegado';
  if (choices.fn !== 'enabled') {
    return result('Ruta sin función', expected, 'El Frontend debe delegar esta lectura a una operación publicada en el servidor simulado.');
  }
  if (choices.relations !== 'linked') {
    return result('Pedido sin relación válida', expected, 'La función necesita vincular cada pedido a su comprador y al vendedor de su producto.');
  }
  if (principal === null || choices.identity !== 'verified') {
    return result('Acceso denegado', expected, 'La función simulada no obtiene un comprador o vendedor desde una sesión verificada.');
  }

  const order = marketOrders.find(({ id }) => id === requestedOrder);
  const product = marketProducts.find(({ id }) => id === order?.product);
  if (!order || !product) return result('Pedido inexistente', expected, 'No hay un pedido con el identificador solicitado.');
  if (choices.access === 'deny') {
    return result('Acceso denegado', expected, 'La autorización de pedidos está cerrada incluso para compradores y vendedores legítimos.');
  }
  if (choices.access === 'all') {
    return result(order.id, expected, 'La función comprueba la sesión, pero omite comparar el pedido con su comprador o vendedor.');
  }

  const ownsOrder = principal.role === 'buyer' ? order.buyer === principal.id : product.seller === principal.id;
  return ownsOrder
    ? result(order.id, expected, 'La función simulada consulta la relación correspondiente al rol y devuelve únicamente el pedido autorizado.')
    : result('Acceso denegado', expected, 'La identidad de la sesión no coincide con el participante del pedido para ese rol.');
}

function marketEvidence(choices: Choices): Observation {
  const missing: string[] = [];
  if (choices.identity !== 'verified') missing.push('La función debe verificar la identidad de la sesión');
  if (choices.relations !== 'linked') missing.push('Vincula comprador, producto y vendedor');
  if (choices.fn !== 'enabled') missing.push('Publica la función de lectura controlada');
  if (choices.access !== 'participant') missing.push('Aplica la autorización por participante y rol');
  return inspectReady(missing, 'El Frontend pide una operación fija. La función aplica autorización por rol y no envía credenciales privadas al navegador.');
}

function watchDelivery(
  choices: Choices,
  viewer: 'lucia' | 'juli' | null,
  reconnect: boolean,
  shouldReceive: boolean,
) {
  const expected = shouldReceive
    ? reconnect ? 'Entregado · revisión 2' : 'En tránsito · revisión 1'
    : 'Sin datos';
  if (choices.channel === 'off') {
    return result('Sin datos', expected, 'El cliente no está suscrito al canal de actualizaciones.');
  }
  if (choices.identity !== 'session' || viewer === null) {
    return result('Sin datos', expected, 'La suscripción simulada requiere una sesión de operaciones.');
  }
  if (choices.channel === 'assignee' && viewer !== delivery.assignee) {
    return result('Sin datos', expected, 'Esta entrega está asignada a otra cuenta. El mismo permiso limita los eventos y la recuperación.');
  }

  const event = delivery.events[reconnect ? 1 : 0];
  if (!reconnect) {
    const permission = choices.channel === 'team'
      ? 'La suscripción admite a cualquier cuenta de operaciones, incluso si la entrega está asignada a otra persona.'
      : 'El canal emitió el cambio a la persona asignada.';
    return result(`${event.status} · revisión ${event.revision}`, expected, permission);
  }

  const previous = delivery.events[0];
  if (choices.recovery !== 'snapshot' || choices.events !== 'persisted') {
    const reason = choices.events !== 'persisted'
      ? 'El emisor no guardó el cambio que ocurrió durante la desconexión. Reabrir el canal no puede recuperar ese estado.'
      : 'El cambio está guardado, pero el cliente solo esperó eventos nuevos al reconectar y conservó un estado antiguo.';
    return result(`${previous.status} · revisión ${previous.revision}`, expected, reason);
  }

  return result(
    `${event.status} · revisión ${event.revision}`,
    expected,
    'Al reconectar, el cliente recupera del registro persistido la última revisión autorizada y continúa escuchando el canal.',
  );
}

function logisticsEvidence(choices: Choices): Observation {
  const missing: string[] = [];
  if (choices.identity !== 'session') missing.push('Identifica la cuenta de operaciones');
  if (choices.events !== 'persisted') missing.push('Guarda cada estado antes de emitir su evento');
  if (choices.channel !== 'assignee') missing.push('Limita la suscripción a la cuenta asignada');
  if (choices.recovery !== 'snapshot') missing.push('Recupera el estado autorizado al reconectar');
  return inspectReady(missing, 'Database conserva la última revisión. El canal de eventos y la consulta de recuperación comparten una regla de acceso por asignación en este modelo.');
}

const districts: Record<CampaignDistrict, District> = {
  enterprise: enterpriseDistrict,
  library: {
    number: 'C02',
    name: 'Digital Library',
    client: 'Martín · Biblioteca',
    brief: 'Los socios necesitan consultar sus préstamos y abrir sus propios documentos. El catálogo puede ser visible, los archivos de los socios son privados.',
    skills: ['Database', 'Auth', 'Storage'],
    unlockedBy: 'Café Connect',
    inventory: libraryLoans.map(({ loan, member, book, file }) => ({
      name: `${loan} · ${book}`,
      relationship: `${member === 'ana' ? 'Ana' : 'Bruno'} → ${file}`,
    })),
    controls: [
      { key: 'identity', label: 'Identidad del socio', help: 'Auth aporta el contexto de identidad. La política decide qué puede leer.', options: [['none', 'Sin sesión'], ['session', 'Sesión del socio']], initial: 'session' },
      { key: 'relations', label: 'Relaciones de préstamos', help: 'El registro del préstamo referencia al libro y al socio.', options: [['catalog', 'Solo catálogo de libros'], ['linked', 'Préstamo vinculado a libro y socio']], initial: 'catalog' },
      { key: 'bucket', label: 'Bucket «documentos»', help: 'La visibilidad del bucket afecta la lectura de objetos desde su ruta.', options: [['public', 'Público'], ['private', 'Privado']], initial: 'public' },
      { key: 'policy', label: 'Política de lectura de Storage', help: 'Se aplica al objeto del bucket privado, no a la fila del préstamo.', options: [['none', 'Sin política'], ['members', 'Cualquier socio con sesión'], ['owner', 'Solo el propietario autenticado']], initial: 'members' },
    ],
    tests: [
      { actor: 'Ana', action: 'Consulta su préstamo', expected: 'PR-01', run: readOwnLoan },
      { actor: 'Ana', action: 'Abre ana/atlas.pdf', expected: 'Objeto disponible', run: (choices) => storageRead(choices, 'ana', 'ana/atlas.pdf', true) },
      { actor: 'Ana', action: 'Consulta bruno/guia.pdf', expected: 'Acceso denegado', run: (choices) => storageRead(choices, 'ana', 'bruno/guia.pdf', false) },
      { actor: 'Visitante', action: 'Consulta ana/atlas.pdf', expected: 'Acceso denegado', run: (choices) => storageRead(choices, null, 'ana/atlas.pdf', false) },
      { actor: 'Inspector', action: 'Comprueba relaciones y política', expected: 'Configuración coherente', run: libraryEvidence },
    ],
  },
  market: {
    number: 'C03',
    name: 'Market Hub',
    client: 'Valentina · Marketplace',
    brief: 'Los compradores y vendedores necesitan consultar sus pedidos. Una sesión válida no debe dar acceso a los pedidos de terceros.',
    skills: ['Database', 'Seguridad', 'Edge Functions'],
    unlockedBy: 'Digital Library',
    inventory: marketOrders.map(({ id, product, buyer }) => {
      const item = marketProducts.find((entry) => entry.id === product);
      return { name: `${id} · ${item?.label}`, relationship: `${buyer === 'mar' ? 'Mar' : 'Noa'} compra · ${item?.seller === 'eva' ? 'Eva' : 'Lía'} vende` };
    }),
    controls: [
      { key: 'identity', label: 'Identidad en la función', help: 'Comprueba la sesión y usa su identidad al autorizar el pedido.', options: [['none', 'Sin identidad verificada'], ['verified', 'Sesión y rol verificados']], initial: 'verified' },
      { key: 'relations', label: 'Relaciones de pedidos', help: 'El comprador está en el pedido y el vendedor se obtiene del producto asociado.', options: [['incomplete', 'Sin vincular participantes'], ['linked', 'Pedido, producto y participantes vinculados']], initial: 'linked' },
      { key: 'fn', label: 'Función «leer pedido»', help: 'La operación fija recibe el identificador del pedido y aplica autorización en el servidor.', options: [['disabled', 'Función no publicada'], ['enabled', 'Lectura controlada publicada']], initial: 'enabled' },
      { key: 'access', label: 'Autorización de lectura', help: 'Determina qué comprador o vendedor puede leer un pedido específico.', options: [['deny', 'Denegar todos'], ['all', 'Cualquier usuario con sesión'], ['participant', 'Solo comprador o vendedor del pedido']], initial: 'all' },
    ],
    tests: [
      { actor: 'Eva · Vendedora', action: 'Consulta su venta PED-41', expected: 'PED-41', run: (choices) => invokeOrderReader(choices, { role: 'seller', id: 'eva' }, 'PED-41', true) },
      { actor: 'Eva · Vendedora', action: 'Consulta la venta PED-72 de Lía', expected: 'Acceso denegado', run: (choices) => invokeOrderReader(choices, { role: 'seller', id: 'eva' }, 'PED-72', false) },
      { actor: 'Mar · Compradora', action: 'Consulta su compra PED-41', expected: 'PED-41', run: (choices) => invokeOrderReader(choices, { role: 'buyer', id: 'mar' }, 'PED-41', true) },
      { actor: 'Mar · Compradora', action: 'Consulta la compra PED-72 de Noa', expected: 'Acceso denegado', run: (choices) => invokeOrderReader(choices, { role: 'buyer', id: 'mar' }, 'PED-72', false) },
      { actor: 'Visitante', action: 'Consulta el pedido PED-41', expected: 'Acceso denegado', run: (choices) => invokeOrderReader(choices, null, 'PED-41', false) },
      { actor: 'Inspector', action: 'Comprueba función y autorización', expected: 'Configuración coherente', run: marketEvidence },
    ],
  },
  logistics: {
    number: 'C04',
    name: 'Live Logistics',
    client: 'Diego · Logística',
    brief: 'El panel de operaciones debe mostrar los cambios de estado de cada entrega a la cuenta asignada y recuperar los cambios ocurridos durante una desconexión.',
    skills: ['Database', 'Realtime', 'Seguridad'],
    unlockedBy: 'Market Hub',
    inventory: [
      { name: `${delivery.id} · Entrega asignada`, relationship: `Lucía opera · ${delivery.initialStatus}` },
      { name: 'Secuencia de prueba', relationship: 'En tránsito → Desconexión → Entregado' },
    ],
    controls: [
      { key: 'identity', label: 'Identidad de operaciones', help: 'El modelo usa la cuenta que abre el canal y consulta la entrega.', options: [['none', 'Sin sesión'], ['session', 'Sesión de operaciones']], initial: 'session' },
      { key: 'events', label: 'Emisión de actualizaciones', help: 'Guardar la revisión permite recuperar el estado aunque un mensaje no llegue.', options: [['ephemeral', 'Emitir sin guardar estado'], ['persisted', 'Guardar estado y emitir el cambio']], initial: 'ephemeral' },
      { key: 'channel', label: 'Suscripción al canal', help: 'Un canal activo también necesita decidir a quién pertenece cada entrega.', options: [['off', 'Sin suscripción'], ['team', 'Cualquier cuenta de operaciones'], ['assignee', 'Solo la cuenta asignada']], initial: 'team' },
      { key: 'recovery', label: 'Recuperación al reconectar', help: 'Una suscripción nueva solo escucha eventos futuros. La consulta a Database permite retomar el estado.', options: [['listen', 'Solo escuchar eventos nuevos'], ['snapshot', 'Consultar última revisión autorizada']], initial: 'listen' },
    ],
    tests: [
      { actor: 'Lucía · Operaciones', action: 'Recibe la actualización de ENV-17', expected: 'En tránsito · revisión 1', run: (choices) => watchDelivery(choices, 'lucia', false, true) },
      { actor: 'Juli · Otra ruta', action: 'Escucha actualizaciones de ENV-17', expected: 'Sin datos', run: (choices) => watchDelivery(choices, 'juli', false, false) },
      { actor: 'Visitante', action: 'Escucha actualizaciones de ENV-17', expected: 'Sin datos', run: (choices) => watchDelivery(choices, null, false, false) },
      { actor: 'Lucía · Operaciones', action: 'Reconecta después de perder un evento', expected: 'Entregado · revisión 2', run: (choices) => watchDelivery(choices, 'lucia', true, true) },
      { actor: 'Juli · Otra ruta', action: 'Reconecta y consulta el estado de ENV-17', expected: 'Sin datos', run: (choices) => watchDelivery(choices, 'juli', true, false) },
      { actor: 'Inspector', action: 'Comprueba persistencia y suscripción', expected: 'Configuración coherente', run: logisticsEvidence },
    ],
  },
};

function complete(district: District, attempt: Attempt) {
  return attempt.tested?.revision === attempt.revision
    && district.tests.every(({ run }) => run(attempt.choices).passed);
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readChoices(value: unknown, district: District): Choices | null {
  if (!record(value)) return null;

  const choices: Choices = {};
  for (const control of district.controls) {
    const choice = value[control.key];
    if (typeof choice !== 'string' || !control.options.some(([option]) => option === choice)) return null;
    choices[control.key] = choice;
  }
  return choices;
}

function readEvidence(value: unknown, district: District): Evidence | null {
  if (!record(value) || typeof value.revision !== 'number' || !Number.isSafeInteger(value.revision) || value.revision < 0) return null;
  const choices = readChoices(value.choices, district);
  return choices ? { revision: value.revision, choices } : null;
}

function storageKey(district: CampaignDistrict, delivered = false) {
  return `supaspire:campaign:v1:${district}${delivered ? ':delivery' : ''}`;
}

function readAttempt(value: unknown, district: District): Attempt | null {
  if (!record(value)) return null;
  const current = readEvidence(value, district);
  if (!current) return null;

  const previous = readEvidence(value.tested, district);
  const validEvidence = previous && previous.revision <= current.revision
    && (previous.revision < current.revision
      || Object.keys(current.choices).every((key) => current.choices[key] === previous.choices[key]));
  const attempt = { ...current, tested: validEvidence ? previous : null, delivered: false };
  attempt.delivered = value.delivered === true && complete(district, attempt);
  return attempt;
}

function load(district: CampaignDistrict): Attempt | null {
  function read(delivered: boolean) {
    try {
      const stored = localStorage.getItem(storageKey(district, delivered));
      return stored ? readAttempt(JSON.parse(stored), districts[district]) : null;
    } catch {
      return null;
    }
  }

  // A draft in another tab cannot overwrite a completed delivery.
  const completion = read(true);
  return completion?.delivered ? completion : read(false);
}

function store(district: CampaignDistrict, attempt: Attempt) {
  try {
    localStorage.setItem(storageKey(district, attempt.delivered), JSON.stringify(attempt));
    return true;
  } catch {
    return false;
  }
}

function initialAttempt(district: District): Attempt {
  return {
    revision: 0,
    choices: Object.fromEntries(district.controls.map(({ key, initial }) => [key, initial])),
    tested: null,
    delivered: false,
  };
}

function screen(district: District, districtId: CampaignDistrict) {
  return `
    <section class="campaign-frame" aria-labelledby="campaign-title">
      <header class="campaign-banner">
        <div>
          <p class="campaign-contract">Contrato ${district.number} <span>·</span> ${district.client}</p>
          <h1 id="campaign-title">${district.name}</h1>
          <p class="campaign-brief">${district.brief}</p>
        </div>
        <p class="campaign-mode">Simulación local</p>
      </header>
      <div class="campaign-layout">
        <section class="campaign-card campaign-config" aria-labelledby="campaign-config-title">
          <h2 id="campaign-config-title">Configurar arquitectura</h2>
          <div class="campaign-skills">${district.skills.map((skill) => `<span>${skill}</span>`).join('')}</div>
          <div class="campaign-inputs">
            ${district.controls.map((control) => {
              const id = `campaign-${districtId}-${control.key}`;
              return `
                <div class="campaign-input">
                  <label for="${id}">${control.label}</label>
                  <select data-setting="${control.key}" id="${id}" aria-describedby="${id}-help">
                    ${control.options.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
                  </select>
                  <p id="${id}-help">${control.help}</p>
                </div>`;
            }).join('')}
          </div>
          <div class="campaign-controls">
            <button type="button" data-campaign-action="test">Ejecutar pruebas</button>
            <button type="button" data-campaign-action="deliver" aria-describedby="campaign-status">Entregar contrato</button>
          </div>
          <p class="campaign-status" id="campaign-status" role="status"></p>
        </section>
        <div class="campaign-detail">
          <section class="campaign-card campaign-inventory" aria-labelledby="campaign-data-title">
            <h2 id="campaign-data-title">Datos ficticios</h2>
            <ul>${district.inventory.map(({ name, relationship }) => `<li><strong>${name}</strong><span>${relationship}</span></li>`).join('')}</ul>
          </section>
          <section class="campaign-card campaign-verification" aria-labelledby="campaign-tests-title">
            <header>
              <h2 id="campaign-tests-title">Pruebas de aceptación</h2>
              <p id="campaign-test-revision"></p>
            </header>
            <ol id="campaign-results"></ol>
          </section>
        </div>
      </div>
    </section>`;
}

export function mountCampaign(root: HTMLElement, options: CampaignOptions): {
  show(district: CampaignDistrict): void;
  hide(): void;
  isCompleted(district: CampaignDistrict): boolean;
} {
  const attempts: Partial<Record<CampaignDistrict, Attempt>> = {};
  let active: CampaignDistrict | null = null;
  root.classList.add('campaign');
  root.hidden = true;

  function get(district: CampaignDistrict) {
    return attempts[district] ??= load(district) ?? initialAttempt(districts[district]);
  }

  function isCompleted(district: CampaignDistrict) {
    return get(district).delivered || load(district)?.delivered === true;
  }

  function render(districtId: CampaignDistrict, notice?: string) {
    if (active !== districtId) return;

    const district = districts[districtId];
    const attempt = get(districtId);
    const valid = complete(district, attempt);
    for (const input of root.querySelectorAll<HTMLSelectElement>('select[data-setting]')) {
      input.value = attempt.choices[input.dataset.setting!];
      input.disabled = attempt.delivered;
    }

    root.querySelector<HTMLButtonElement>('[data-campaign-action=test]')!.disabled = attempt.delivered;
    root.querySelector<HTMLButtonElement>('[data-campaign-action=deliver]')!.disabled = attempt.delivered || !valid;
    root.querySelector('#campaign-status')!.textContent = notice ?? (
      attempt.delivered ? 'Contrato entregado. La evidencia de entrega está guardada en este navegador.'
        : valid ? 'Todas las pruebas vigentes pasaron. Ya puedes entregar.'
        : attempt.tested?.revision === attempt.revision ? 'Corrige los fallos indicados y vuelve a probar.'
        : attempt.tested ? 'La configuración cambió. Vuelve a probar antes de entregar.'
        : 'Comprueba la configuración para habilitar la entrega.'
    );
    root.querySelector('#campaign-test-revision')!.textContent = !attempt.tested
      ? `Revisión ${attempt.revision} · Sin pruebas`
      : attempt.tested.revision !== attempt.revision
        ? `Revisión ${attempt.revision} · Evidencia anterior de la revisión ${attempt.tested.revision}`
        : `Revisión ${attempt.revision} · Evidencia vigente`;

    root.querySelector('#campaign-results')!.innerHTML = district.tests.map((test) => {
      const observation = attempt.tested ? test.run(attempt.tested.choices) : null;
      const stale = attempt.tested && attempt.tested.revision !== attempt.revision;
      const label = observation ? stale ? 'Anterior' : observation.passed ? 'PASS' : 'FAIL' : 'Pendiente';
      const status = observation && !stale ? observation.passed ? 'pass' : 'fail' : 'pending';
      return `
        <li>
          <div class="campaign-test-heading">
            <div><span>${test.actor}</span><strong>${test.action}</strong></div>
            <span class="campaign-test-status" data-result="${status}">${label}</span>
          </div>
          <p>Esperado <strong>${test.expected}</strong>${observation ? ` · Observado <strong>${observation.observed}</strong>` : ''}</p>
          ${observation ? `<p class="campaign-reason">${observation.reason}</p>` : ''}
        </li>`;
    }).join('');
  }

  function show(district: CampaignDistrict) {
    const definition = districts[district];
    root.dataset.district = district;
    root.hidden = false;
    if (!options.isUnlocked(district)) {
      active = null;
      root.innerHTML = `<section class="campaign-frame"><div class="campaign-card campaign-locked"><h1>${definition.name}</h1><p>Entrega ${definition.unlockedBy} para desbloquear este contrato.</p></div></section>`;
      return;
    }

    active = district;
    const stored = load(district);
    if (stored?.delivered) attempts[district] = stored;
    root.innerHTML = screen(definition, district);
    render(district);
  }

  function hide() {
    active = null;
    root.hidden = true;
  }

  function deliver(district: CampaignDistrict) {
    const current = get(district);
    if (current.delivered || !complete(districts[district], current)) return;

    // The stored completion is checked again while holding the cross-tab lock.
    const previous = load(district);
    if (previous?.delivered) {
      attempts[district] = previous;
      render(district);
      return;
    }

    const delivered = { ...current, delivered: true };
    if (!store(district, delivered)) {
      render(district, 'El navegador bloqueó el guardado de campaña. Habilítalo para registrar la entrega.');
      return;
    }

    attempts[district] = delivered;
    render(district);
    options.onDeliver(district);
  }

  root.addEventListener('change', (event) => {
    const target = event.target;
    if (!active || !(target instanceof HTMLSelectElement) || !target.dataset.setting) return;
    const district = active;
    const control = districts[district].controls.find(({ key }) => key === target.dataset.setting);
    const current = get(district);
    if (!control || current.delivered || current.choices[control.key] === target.value
      || !control.options.some(([value]) => value === target.value)) return;

    current.choices = { ...current.choices, [control.key]: target.value };
    current.revision++;
    store(district, current);
    render(district);
  });

  root.addEventListener('click', (event) => {
    const button = event.target instanceof Element && event.target.closest<HTMLButtonElement>('[data-campaign-action]');
    if (!active || !button || button.disabled) return;
    const district = active;
    const current = get(district);
    if (current.delivered) return;

    if (button.dataset.campaignAction === 'test') {
      current.tested = { choices: { ...current.choices }, revision: current.revision };
      store(district, current);
      render(district);
      return;
    }

    const locks = globalThis.navigator?.locks;
    if (locks) {
      void locks.request(`supaspire:campaign:deliver:${district}`, () => deliver(district));
    } else {
      deliver(district);
    }
  });

  return { show, hide, isCompleted };
}
