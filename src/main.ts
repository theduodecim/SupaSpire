import './style.css';
import { CafeContract } from './contract';
import { mountContract } from './contract-ui';
import { createAttemptStore } from './persistence';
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
const storageSection = document.querySelector<HTMLElement>('#attempt-storage')!;
const saveStatus = document.querySelector<HTMLElement>('#save-status')!;
const saveButton = document.querySelector<HTMLButtonElement>('#save-attempt')!;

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
  const store = createAttemptStore();
  let activity: 'loading' | 'saving' | null = store ? 'loading' : null;
  let storageError: 'load' | 'save' | null = null;
  let savedKey: string | undefined;
  let recovered = false;
  let needsRevalidation = false;
  let pendingDeliverySave = false;
  let placement: WorkspaceState | undefined;
  let workspace: ReturnType<typeof createWorkspace> | undefined;
  const panel = mountContract(contractRoot, contract, (deliveredNow) => {
    refresh();
    if (deliveredNow) {
      if (activity === 'saving') pendingDeliverySave = true;
      else void saveAttempt();
    }
  }, contractBrief);
  const acceptButton = contractBrief.querySelector<HTMLButtonElement>('#accept-contract')!;

  function snapshot() {
    return { contract: contract.state, slots: workspace?.getSlots() ?? [] };
  }

  function refreshStorage() {
    const { accepted, revision } = contract.state;
    const currentIsSaved = savedKey !== undefined && savedKey === JSON.stringify(snapshot());
    storageSection.hidden = !accepted && activity !== 'loading' && storageError !== 'load';
    saveButton.disabled = !store || !accepted || activity !== null || currentIsSaved;
    saveButton.textContent = storageError === 'save' ? 'Reintentar guardado' : 'Guardar intento';
    acceptButton.disabled = activity === 'loading';

    let storageState = 'unsaved';
    let message = 'Intento sin guardar.';
    if (!store) {
      storageState = 'unconfigured';
      message = 'Guardado sin configurar. La partida permanece en esta página.';
    } else if (activity === 'loading') {
      storageState = 'loading';
      message = 'Buscando una partida guardada…';
    } else if (activity === 'saving') {
      storageState = 'saving';
      message = 'Esperando confirmación de Supabase…';
    } else if (storageError) {
      storageState = 'error';
      message = storageError === 'save'
        ? 'Supabase no confirmó el guardado. Puedes reintentar con los cambios que siguen en la mesa.'
        : 'No se pudo recuperar la partida de Supabase. Recarga la página para volver a intentarlo.';
    } else if (needsRevalidation) {
      message = 'Se recuperó la mesa. Ejecuta las pruebas para volver a validar la entrega.';
    } else if (currentIsSaved) {
      storageState = recovered ? 'recovered' : 'saved';
      message = recovered
        ? `Revisión ${revision} recuperada de Supabase.`
        : `Supabase confirmó el guardado de la revisión ${revision}.`;
    }
    saveStatus.dataset.state = storageState;
    saveStatus.textContent = message;
  }

  async function saveAttempt() {
    if (!store || !workspace || activity || !contract.state.accepted) return;
    const attempt = snapshot();
    activity = 'saving';
    storageError = null;
    refreshStorage();
    try {
      await store.save(attempt);
      savedKey = JSON.stringify(attempt);
      recovered = false;
      needsRevalidation = false;
    } catch (error) {
      console.warn('Guardado de Supabase sin confirmar', error instanceof Error ? error.message : '');
      storageError = 'save';
    } finally {
      activity = null;
      refreshStorage();
      if (pendingDeliverySave) {
        pendingDeliverySave = false;
        void saveAttempt();
      }
    }
  }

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
    refreshStorage();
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
  saveButton.addEventListener('click', () => { void saveAttempt(); });

  await world.requestRender();
  status.dataset.state = 'ready';
  if (store) {
    try {
      const attempt = await store.load();
      if (attempt) {
        await contract.restore(attempt.contract);
        workspace.restoreSlots(attempt.slots);
        needsRevalidation = attempt.contract.delivered && !contract.state.delivered;
        recovered = true;
        if (!needsRevalidation) savedKey = JSON.stringify(snapshot());
      }
    } catch (error) {
      console.warn('Partida de Supabase sin recuperar', error instanceof Error ? error.message : '');
      storageError = 'load';
    } finally {
      activity = null;
      refresh();
    }
  }
}

void start().catch((error: unknown) => {
  console.error('No se pudo iniciar la escena 3D', error);
  status.dataset.state = 'error';
  status.textContent = 'No se pudo iniciar la escena 3D. Comprueba que tu navegador admite WebGL 2 y recarga la página.';
});
