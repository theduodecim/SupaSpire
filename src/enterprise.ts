import type { District } from './campaign';

type Controls = Record<string, string>;
type Tenant = 'Vega' | 'Orión';
type Person = { name: string; tenant: Tenant; role: 'admin' | 'member' };
const eva: Person = { name: 'Eva', tenant: 'Vega', role: 'admin' };
const rui: Person = { name: 'Rui', tenant: 'Vega', role: 'member' };
const teo: Person = { name: 'Teo', tenant: 'Orión', role: 'admin' };
const tenants: Record<Tenant, { project: string; audit: string }> = {
  Vega: { project: 'VEG-17 · Portal de socios', audit: 'VEG-A7 · Configuración publicada' },
  Orión: { project: 'ORI-29 · Panel de clientes', audit: 'ORI-A9 · Rol actualizado' },
};

function observe(observed: string, expected: string, reason: string) {
  return { observed, reason, passed: observed === expected };
}

function tenantSession(controls: Controls, actor: Person | null, requested: Tenant): Tenant | null {
  if (!actor) return null;
  if (controls.membership === 'verified') return actor.tenant;
  return controls.membership === 'request' ? requested : null;
}

function readProject(controls: Controls, actor: Person | null, requested: Tenant, allow: boolean) {
  const expected = allow ? tenants[requested].project : 'Acceso denegado';
  const session = tenantSession(controls, actor, requested);
  if (!session || controls.data === 'deny') {
    return observe('Acceso denegado', expected, session
      ? 'La tabla no tiene una política de lectura aplicable.' : 'La solicitud no tiene un contexto de organización verificado.');
  }
  const readable = controls.data === 'all' || session === requested;
  return observe(readable ? tenants[requested].project : 'Acceso denegado', expected, readable
    ? controls.data === 'all'
      ? 'La tabla recibe una sesión, pero su política no comprueba la organización.'
      : controls.membership === 'request'
        ? 'El servidor tomó la organización del formulario. La URL basta para cambiar de contexto en este modelo.'
        : 'La política compara la fila con la pertenencia verificada de la sesión.'
    : 'La política excluye los registros asociados a otra organización.');
}

function readAudit(controls: Controls, actor: Person, requested: Tenant, allow: boolean) {
  const expected = allow ? tenants[requested].audit : 'Acceso denegado';
  if (controls.audit === 'off') return observe('Servicio sin auditoría', expected, 'Falta publicar el lector de bitácora.');
  const session = tenantSession(controls, actor, requested);
  const readable = !!session && (controls.audit === 'shared' || (actor.role === 'admin' && session === requested));
  return observe(readable ? tenants[requested].audit : 'Acceso denegado', expected, readable
    ? controls.audit === 'shared' ? 'La bitácora compartida entrega datos a cualquier sesión.' :
      'La función confirma el rol de administración y la pertenencia a la misma organización.'
    : 'La función de auditoría requiere administrar la organización del registro.');
}

export const enterpriseDistrict: District = {
  number: 'C05',
  name: 'Enterprise Cloud',
  client: 'Lucía · Plataforma multiempresa',
  brief: 'Dos empresas comparten la plataforma. Cada equipo necesita sus proyectos y su auditoría sin exponer información a la otra organización.',
  skills: ['Auth', 'Database', 'Seguridad', 'Edge Functions'],
  unlockedBy: 'Live Logistics',
  inventory: [
    { name: 'Frontend · Sesión de cliente', relationship: 'Eva y Rui → Vega · Teo → Orión' },
    { name: 'Datos · Proyectos', relationship: 'VEG-17 pertenece a Vega · ORI-29 pertenece a Orión' },
    { name: 'Administración · Auditoría', relationship: 'Cada bitácora pertenece a su organización y requiere rol admin' },
  ],
  controls: [
    {
      key: 'membership', label: 'Frontend · Contexto de organización',
      help: 'La organización elegida en la URL es una solicitud del cliente. La pertenencia se confirma en el servidor.',
      options: [['none', 'Sin contexto'], ['request', 'Usar organización de la URL'], ['verified', 'Validar pertenencia de la sesión']],
      initial: 'request',
    },
    {
      key: 'data', label: 'Datos · Política de lectura',
      help: 'La regla se aplica a cada fila de proyectos de acuerdo con la organización verificada.',
      options: [['deny', 'Cerrar la lectura'], ['all', 'Cualquier sesión'], ['tenant', 'Solo filas de su organización']],
      initial: 'all',
    },
    {
      key: 'audit', label: 'Administración · Lectura de auditoría',
      help: 'Una función puede exponer un lector de bitácora controlado sin entregar privilegios al frontend.',
      options: [['off', 'Sin servicio'], ['shared', 'Bitácora compartida'], ['admin', 'Solo administración de su organización']],
      initial: 'shared',
    },
  ],
  tests: [
    { actor: eva.name, action: 'Lee el proyecto de Vega', expected: tenants.Vega.project, run: (controls) => readProject(controls, eva, 'Vega', true) },
    { actor: teo.name, action: 'Lee el proyecto de Orión', expected: tenants.Orión.project, run: (controls) => readProject(controls, teo, 'Orión', true) },
    { actor: eva.name, action: 'Cambia la URL a Orión y pide el proyecto', expected: 'Acceso denegado', run: (controls) => readProject(controls, eva, 'Orión', false) },
    { actor: 'Visitante', action: 'Abre el proyecto de Vega sin sesión', expected: 'Acceso denegado', run: (controls) => readProject(controls, null, 'Vega', false) },
    { actor: eva.name, action: 'Abre la bitácora de Vega', expected: tenants.Vega.audit, run: (controls) => readAudit(controls, eva, 'Vega', true) },
    { actor: rui.name, action: 'Abre la bitácora como miembro de Vega', expected: 'Acceso denegado', run: (controls) => readAudit(controls, rui, 'Vega', false) },
    { actor: teo.name, action: 'Abre la bitácora de Vega como admin de Orión', expected: 'Acceso denegado', run: (controls) => readAudit(controls, teo, 'Vega', false) },
  ],
};
