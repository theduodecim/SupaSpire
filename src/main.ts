import './style.css';
import { CafeContract } from './contract';
import { mountContract } from './contract-ui';
import { createScene } from './scene';
import { createWorkspace, serviceLabels, type Service, type Tool, type WorkspaceState } from './workspace';

const container = document.querySelector<HTMLElement>('#scene')!;
const status = document.querySelector<HTMLElement>('#scene-status')!;
const selectedService = document.querySelector<HTMLElement>('#selected-service')!;
const removeButton = document.querySelector<HTMLButtonElement>('#remove-node')!;
const removeDialog = document.querySelector<HTMLDialogElement>('#remove-dialog')!;
const removeDescription = document.querySelector<HTMLElement>('#remove-description')!;
const contractBrief = document.querySelector<HTMLElement>('#contract-brief-slot')!;
const contractRoot = document.querySelector<HTMLElement>('#contract-controls')!;

const toolButtons: Record<Tool, HTMLButtonElement> = {
  select: document.querySelector<HTMLButtonElement>('#select-tool')!,
  database: document.querySelector<HTMLButtonElement>('#add-database')!,
  auth: document.querySelector<HTMLButtonElement>('#add-auth')!,
};
const nodeButtons: Record<Service, HTMLButtonElement> = {
  frontend: document.querySelector<HTMLButtonElement>('#node-frontend')!,
  database: document.querySelector<HTMLButtonElement>('#node-database')!,
  auth: document.querySelector<HTMLButtonElement>('#node-auth')!,
};
const linkButtons = {
  database: document.querySelector<HTMLButtonElement>('#link-database')!,
  auth: document.querySelector<HTMLButtonElement>('#link-auth')!,
};

async function start() {
  const world = await createScene(container);
  const contract = new CafeContract();
  let placement: WorkspaceState | undefined;
  let workspace: ReturnType<typeof createWorkspace> | undefined;
  const panel = mountContract(contractRoot, contract, refresh, contractBrief);

  function refresh() {
    if (!placement) return;
    const { selected, placed, tool, message } = placement;
    const { accepted, delivered, settings, topology } = contract.state;
    const editable = accepted && !delivered;
    selectedService.textContent = selected ? serviceLabels[selected] : 'Ningún componente';
    removeButton.hidden = !editable || !selected || selected === 'frontend';
    status.textContent = accepted
      ? message
      : 'Acepta el contrato de Sofía para editar la mesa.';

    for (const option of ['select', 'database', 'auth'] as const) {
      const alreadyPlaced = option !== 'select' && placed.includes(option);
      toolButtons[option].setAttribute('aria-pressed', String(option === tool));
      toolButtons[option].disabled = option !== 'select' && (!editable || alreadyPlaced);
      toolButtons[option].title = alreadyPlaced ? 'Este componente ya está en la mesa.' : '';
    }

    for (const service of ['frontend', 'database', 'auth'] as const) {
      const button = nodeButtons[service];
      button.hidden = !placed.includes(service);
      button.disabled = button.hidden;
      button.setAttribute('aria-pressed', String(service === selected));
    }

    for (const service of ['database', 'auth'] as const) {
      const linked = service === 'database' ? topology.frontendDatabase : topology.frontendAuth;
      const button = linkButtons[service];
      button.disabled = !editable || !placed.includes(service);
      button.setAttribute('aria-pressed', String(linked));
      button.textContent = `${linked ? 'Desenlazar' : 'Enlazar'} ${serviceLabels[service]}`;
      button.title = service === 'database' ? 'Frontend solicita datos a Database' : 'Auth aporta contexto de identidad al Frontend';
    }

    workspace?.setDisplay({
      editable,
      rls: settings.reservationsTable && settings.rls,
      frontendDatabase: topology.frontendDatabase,
      frontendAuth: topology.frontendAuth,
    });
    panel.render(selected);
  }

  workspace = createWorkspace(world, (state) => {
    placement = state;
    const database = state.placed.includes('database');
    const auth = state.placed.includes('auth');
    const current = contract.state.topology;
    contract.setTopology({
      database,
      auth,
      frontendDatabase: database && current.frontendDatabase,
      frontendAuth: auth && current.frontendAuth,
    });
    refresh();
  });
  refresh();

  for (const tool of ['select', 'database', 'auth'] as const) {
    toolButtons[tool].addEventListener('click', () => workspace?.setTool(tool));
  }
  for (const service of ['frontend', 'database', 'auth'] as const) {
    nodeButtons[service].addEventListener('click', () => workspace?.select(service));
  }
  for (const service of ['database', 'auth'] as const) {
    linkButtons[service].addEventListener('click', () => {
      const { topology } = contract.state;
      const key = service === 'database' ? 'frontendDatabase' : 'frontendAuth';
      contract.setTopology({ ...topology, [key]: !topology[key] });
      refresh();
    });
  }

  removeButton.addEventListener('click', () => {
    const selected = placement?.selected;
    if (!selected || selected === 'frontend') return;
    removeDescription.textContent = `Se quitarán ${serviceLabels[selected]}, su enlace y su configuración. Las pruebas anteriores quedarán desactualizadas.`;
    removeDialog.returnValue = '';
    removeDialog.showModal();
  });
  removeDialog.addEventListener('close', () => {
    if (removeDialog.returnValue === 'remove') {
      workspace?.removeSelected();
      toolButtons.select.focus();
    }
  });

  await world.requestRender();
  status.dataset.state = 'ready';
}

void start().catch((error: unknown) => {
  console.error('No se pudo iniciar la escena 3D', error);
  status.dataset.state = 'error';
  status.textContent = 'No se pudo iniciar la escena 3D. Comprueba que tu navegador admite WebGL 2 y recarga la página.';
});
