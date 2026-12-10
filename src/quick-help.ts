const guides: Record<string, string[]> = {
  city: [
    'Selecciona un edificio de la ciudad.',
    'Pulsa Atender encargo.',
    'Completa sus pruebas para desbloquear el siguiente cliente.'
  ],
  cafe: [
    'Acepta el contrato de Sofia.',
    'Coloca Database y Auth en las bases libres.',
    'Enlaza ambos componentes con Frontend.',
    'Selecciona Auth, activa el contexto de sesion y pulsa Aplicar.',
    'Selecciona Database. Activa tabla de reservas, propietario y RLS.',
    'Elige Propietario autenticado y pulsa Aplicar.',
    'Ejecuta T1-T5 y entrega el contrato.'
  ],
  library: [
    'Selecciona Sesion del socio.',
    'Vincula el prestamo al libro y al socio.',
    'Configura el bucket como Privado.',
    'Selecciona Solo el propietario autenticado.',
    'Ejecuta las pruebas y entrega.'
  ],
  market: [
    'Selecciona Sesion y rol verificados.',
    'Vincula pedido, producto y participantes.',
    'Publica la lectura controlada.',
    'Autoriza solo al comprador o vendedor del pedido.',
    'Ejecuta las pruebas y entrega.'
  ],
  logistics: [
    'Activa la sesion de operaciones.',
    'Guarda el estado y emite el cambio.',
    'Limita la suscripcion a la cuenta asignada.',
    'Consulta la ultima revision autorizada al reconectar.',
    'Ejecuta las pruebas y entrega.'
  ],
  enterprise: [
    'Valida la pertenencia de la sesion.',
    'Permite solo filas de su organizacion.',
    'Limita la auditoria a la administracion de su organizacion.',
    'Ejecuta las pruebas y entrega.'
  ]
};

export function mountQuickHelp(anchor: HTMLElement) {
  const panel = document.createElement('details');
  panel.className = 'district-brief';
  panel.style.marginBottom = '16px';
  panel.style.borderColor = '#c8a86c';

  const title = document.createElement('summary');
  title.textContent = 'Guía rápida';
  title.style.cursor = 'pointer';
  title.style.color = '#efd294';
  title.style.fontWeight = '700';

  const steps = document.createElement('ol');
  steps.style.cssText =
    'padding-left:18px;font-size:.8rem;line-height:1.6;color:#d1e2d7';

  panel.append(title, steps);
  anchor.after(panel);

  return (view: string) => {
    steps.replaceChildren(...(guides[view] || guides.city).map(step => {
      const li = document.createElement('li');
      li.textContent = step;
      return li;
    }));
  };
}