import './style.css';
import { createScene } from './scene';
import { createWorkspace, serviceLabels, type Service, type Tool } from './workspace';

const container = document.querySelector<HTMLElement>('#scene')!;
const status = document.querySelector<HTMLElement>('#scene-status')!;
const selectedService = document.querySelector<HTMLElement>('#selected-service')!;
const removeButton = document.querySelector<HTMLButtonElement>('#remove-node')!;
const removeDialog = document.querySelector<HTMLDialogElement>('#remove-dialog')!;
const removeDescription = document.querySelector<HTMLElement>('#remove-description')!;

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

async function start() {
  const world = await createScene(container);
  let selected: Service | null = null;
  const workspace = createWorkspace(world, (state) => {
    selected = state.selected;
    selectedService.textContent = selected ? serviceLabels[selected] : 'Ningún componente';
    removeButton.hidden = !selected || selected === 'frontend';
    status.textContent = state.message;

    for (const tool of ['select', 'database', 'auth'] as const) {
      toolButtons[tool].setAttribute('aria-pressed', String(tool === state.tool));
      const placed = tool !== 'select' && state.placed.includes(tool);
      toolButtons[tool].disabled = placed;
      toolButtons[tool].title = placed ? 'Este componente ya está en la mesa.' : '';
    }

    for (const service of ['frontend', 'database', 'auth'] as const) {
      const button = nodeButtons[service];
      button.hidden = !state.placed.includes(service);
      button.disabled = button.hidden;
      button.setAttribute('aria-pressed', String(service === selected));
    }
  });

  for (const tool of ['select', 'database', 'auth'] as const) {
    toolButtons[tool].addEventListener('click', () => workspace.setTool(tool));
  }
  for (const service of ['frontend', 'database', 'auth'] as const) {
    nodeButtons[service].addEventListener('click', () => workspace.select(service));
  }

  removeButton.addEventListener('click', () => {
    if (!selected || selected === 'frontend') return;
    removeDescription.textContent = `Puedes volver a colocar ${serviceLabels[selected]} desde las herramientas.`;
    removeDialog.returnValue = '';
    removeDialog.showModal();
  });
  removeDialog.addEventListener('close', () => {
    if (removeDialog.returnValue === 'remove') {
      workspace.removeSelected();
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
