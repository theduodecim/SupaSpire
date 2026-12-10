import { mountQuickHelp } from './quick-help';
import './style.css';
import { createAdvancedStage } from './advanced-stage';
import { mountAudio } from './audio';
import { mountCampaign, type CampaignDistrict } from './campaign';
import { createCity, type CityDistrict } from './city';
import { CafeContract } from './contract';
import { mountContract } from './contract-ui';
import { createAttemptStore } from './persistence';
import { mountProgression } from './progression';
import { createScene } from './scene';
import { mountSqlLab } from './sql-lab';
import { createWorkspace, serviceLabels, type Service, type Tool, type WorkspaceState } from './workspace';
import { installQuestEmulator, mountXRView } from './xr-view';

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
const cityPanel = document.querySelector<HTMLElement>('#city-panel')!;
const cafePanel = document.querySelector<HTMLElement>('#cafe-panel')!;
const campaignPanel = document.querySelector<HTMLElement>('#campaign-panel')!;
const returnCity = document.querySelector<HTMLButtonElement>('#return-city')!;
const openDistrict = document.querySelector<HTMLButtonElement>('#open-district')!;
const stageLabel = document.querySelector<HTMLElement>('#stage-label')!;
const districtTitle = document.querySelector<HTMLElement>('#district-title')!;
const districtDescription = document.querySelector<HTMLElement>('#district-description')!;
const districtStatus = document.querySelector<HTMLElement>('#district-status')!;
const logisticsCard = document.querySelector<HTMLButtonElement>('#city-logistics')!;
const enterpriseCard = document.querySelector<HTMLButtonElement>('#city-enterprise')!;
const campaignFinale = document.querySelector<HTMLElement>('#campaign-finale')!;
const openSqlLab = document.querySelector<HTMLButtonElement>('#open-sql-lab')!;
const resourcePrice = {
  database: document.querySelector<HTMLElement>('#database-price')!,
  auth: document.querySelector<HTMLElement>('#auth-price')!,
};

const districts = {
  cafe: { title: 'CafÃ© Connect', id: 'C01', description: 'SofÃ­a necesita proteger las reservas de su cafeterÃ­a sin bloquear a sus clientes.' },
  library: { title: 'Digital Library', id: 'C02', description: 'MartÃ­n quiere registrar prÃ©stamos y mantener privados los documentos de cada socio.' },
  market: { title: 'Market Hub', id: 'C03', description: 'Valentina necesita separar pedidos de vendedores y compradores en su marketplace.' },
  logistics: { title: 'Live Logistics', id: 'C04', description: 'Diego necesita enviar novedades solo a los repartidores asignados y recuperar el Ãºltimo estado al reconectar.' },
  enterprise: { title: 'Enterprise Cloud', id: 'C05', description: 'LucÃ­a quiere compartir una plataforma entre dos empresas sin divulgar sus proyectos ni sus bitÃ¡coras.' },
} satisfies Record<ContractDistrict, { title: string; id: string; description: string }>;
const districtIds = ['cafe', 'library', 'market', 'logistics', 'enterprise'] as const;
type ContractDistrict = 'cafe' | CampaignDistrict;
type View = 'city' | ContractDistrict;
const cityZone = (zone: ContractDistrict): CityDistrict => zone === 'logistics' ? 'market' : zone === 'enterprise' ? 'library' : zone;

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
  await installQuestEmulator();
  const { world, setView: setCamera } = await createScene(container);
  const contract = new CafeContract();
  const store = createAttemptStore();
  const progression = mountProgression(
    document.querySelector<HTMLElement>('#studio-progress')!,
    document.querySelector<HTMLElement>('#studio-balance')!,
  );
  const audio = mountAudio(
    document.querySelector<HTMLButtonElement>('#audio-toggle')!,
    document.querySelector<HTMLInputElement>('#audio-volume')!,
  );
  mountSqlLab(openSqlLab, document.querySelector<HTMLDialogElement>('#sql-lab')!);
  const quickHelp = mountQuickHelp(returnCity);
  let view: View = 'city';
  let district: ContractDistrict = 'cafe';
  let lastTestRevision: number | null = null;
  const city = createCity(world, (zone) => {
    if (view === 'city') selectDistrict(zone);
  });
  const advanced = createAdvancedStage(world, (key) => {
    const field = campaignPanel.querySelector<HTMLSelectElement>(`select[data-setting="${key}"]`);
    if (field) {
      field.scrollIntoView({ block: 'nearest' });
      if (!field.disabled) field.focus({ preventScroll: true });
      audio.cue('select');
    }
  });
  const campaign = mountCampaign(campaignPanel, {
    onDeliver(zone) {
      progression.record(zone);
      audio.cue('deliver');
      renderDistrict();
    },
    isUnlocked,
  });
  for (const zone of ['library', 'market', 'logistics', 'enterprise'] as const) {
    if (campaign.isCompleted(zone)) progression.record(zone);
  }
  let activity: 'loading' | 'saving' | null = store ? 'loading' : null;
  let storageError: 'load' | 'save' | null = null;
  let savedKey: string | undefined;
  let recovered = false;
  let needsRevalidation = false;
  let pendingDeliverySave = false;
  let placement: WorkspaceState | undefined;
  let workspace: ReturnType<typeof createWorkspace> | undefined;
  const panel = mountContract(contractRoot, contract, (deliveredNow) => {
    const { testedRevision, revision, results } = contract.state;
    if (view === 'cafe' && testedRevision !== null && testedRevision === revision && testedRevision !== lastTestRevision) {
      audio.cue(results.every((result) => result.passed) ? 'pass' : 'fail');
    }
    lastTestRevision = testedRevision;
    refresh();
    if (deliveredNow) {
      audio.cue('deliver');
      if (activity === 'saving') pendingDeliverySave = true;
      else void saveAttempt();
    }
  }, contractBrief);
  const acceptButton = contractBrief.querySelector<HTMLButtonElement>('#accept-contract')!;

  function isUnlocked(zone: ContractDistrict) {
    return zone === 'cafe' || (zone === 'library' ? progression.has('cafe')
      : zone === 'market' ? progression.has('library')
      : zone === 'logistics' ? progression.has('market') : progression.has('logistics'));
  }

  function renderDistrict() {
    const current = districts[district];
    const completed = district === 'cafe' ? progression.has('cafe') : campaign.isCompleted(district);
    const unlocked = isUnlocked(district);
    logisticsCard.hidden = !isUnlocked('logistics');
    enterpriseCard.hidden = !isUnlocked('enterprise');
    campaignFinale.hidden = !progression.has('enterprise');
    districtTitle.textContent = current.title;
    districtDescription.textContent = unlocked ? current.description : district === 'library'
      ? 'Entrega CafÃ© Connect para recibir la llamada de MartÃ­n.'
      : district === 'market' ? 'Entrega Digital Library para recibir la llamada de Valentina.'
      : district === 'logistics' ? 'Entrega Market Hub para recibir la llamada de Diego.'
      : 'Entrega Live Logistics para recibir la llamada de LucÃ­a.';
    districtStatus.textContent = `${current.id} Â· ${completed ? 'Entregado' : unlocked ? 'Disponible' : 'Bloqueado'}`;
    openDistrict.disabled = !unlocked;
    openDistrict.textContent = completed ? 'Revisar entrega' : 'Atender encargo';
    for (const zone of districtIds) {
      document.querySelector<HTMLButtonElement>(`#city-${zone}`)!
        .setAttribute('aria-pressed', String(zone === district));
    }
  }

  function selectDistrict(zone: ContractDistrict) {
    district = zone;
    city.select(cityZone(zone));
    renderDistrict();
    audio.cue('select');
  }

  function showView(next: View, updateAddress = true) {
    if (world.renderer.xr.isPresenting || world.sessionRequestPending) return;
    if (next !== 'city' && !isUnlocked(next)) next = 'city';
    view = next;
    quickHelp(next);
    if (next !== 'city') district = next;
    const cafe = next === 'cafe';
    cityPanel.hidden = next !== 'city';
    cafePanel.hidden = !cafe;
    returnCity.hidden = next === 'city';
    workspace?.setVisible(cafe);
    setCamera(cafe ? 'cafe' : next === 'city' ? 'city' : 'advanced');
    if (next === 'city') {
      city.show();
      city.select(cityZone(district));
    } else {
      city.hide();
    }
    if (next !== 'city' && next !== 'cafe') {
      campaign.show(next);
      advanced.show(next);
    } else {
      campaign.hide();
      advanced.hide();
    }
    stageLabel.textContent = cafe ? 'Mesa de arquitectura' : next === 'city' ? 'Ciudad SupaSpire' : districts[next].title;
    openSqlLab.hidden = next === 'city' || (cafe && placement?.selected !== 'database');
    status.textContent = next === 'city' ? 'Selecciona un edificio o un cliente.' : cafe
      ? 'Abre el encargo de SofÃ­a para trabajar en la mesa.'
      : 'Consulta los requisitos y prueba la arquitectura del contrato.';
    renderDistrict();
    refresh();
    if (updateAddress) {
      const url = new URL(location.href);
      if (next === 'city') url.searchParams.delete('contract');
      else url.searchParams.set('contract', next);
      history.replaceState(null, '', url);
    }
    document.querySelector<HTMLElement>('.sidebar')?.scrollTo({ top: 0 });
  }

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
      message = 'Guardado sin configurar. La partida permanece en esta pÃ¡gina.';
    } else if (activity === 'loading') {
      storageState = 'loading';
      message = 'Buscando una partida guardadaâ€¦';
    } else if (activity === 'saving') {
      storageState = 'saving';
      message = 'Esperando confirmaciÃ³n de Supabaseâ€¦';
    } else if (storageError) {
      storageState = 'error';
      message = storageError === 'save'
        ? 'Supabase no confirmÃ³ el guardado. Puedes reintentar con los cambios que siguen en la mesa.'
        : 'No se pudo recuperar la partida de Supabase. Recarga la pÃ¡gina para volver a intentarlo.';
    } else if (needsRevalidation) {
      message = 'Se recuperÃ³ la mesa. Ejecuta las pruebas para volver a validar la entrega.';
    } else if (currentIsSaved) {
      storageState = recovered ? 'recovered' : 'saved';
      message = recovered
        ? `RevisiÃ³n ${revision} recuperada de Supabase.`
        : `Supabase confirmÃ³ el guardado de la revisiÃ³n ${revision}.`;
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
    if (accepted) progression.record('cafeAccepted');
    if (topology.database) progression.record('database');
    if (topology.auth) progression.record('auth');
    if (delivered) progression.record('cafe');
    resourcePrice.database.textContent = progression.has('database') ? 'Adquirido' : '200 CR';
    resourcePrice.auth.textContent = progression.has('auth') ? 'Adquirido' : '100 CR';
    const editable = accepted && !delivered;
    selectedService.textContent = selected ? serviceLabels[selected] : 'NingÃºn componente';
    removeButton.hidden = !editable || !selected || selected === 'frontend';
    if (view === 'cafe') {
      status.textContent = accepted ? message : 'Acepta el contrato de SofÃ­a para editar la mesa.';
      openSqlLab.hidden = selected !== 'database';
    }

    for (const option of ['select', 'database', 'auth'] as const) {
      const alreadyPlaced = option !== 'select' && placed.includes(option);
      toolButtons[option].setAttribute('aria-pressed', String(option === tool));
      toolButtons[option].disabled = option !== 'select' && (!editable || alreadyPlaced);
      toolButtons[option].title = alreadyPlaced ? 'Este componente ya estÃ¡ en la mesa.' : '';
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
    if (view === 'city') renderDistrict();
  }

  workspace = createWorkspace(world, (state) => {
    const previous = placement;
    placement = state;
    if (view === 'cafe' && previous && previous.placed.length !== state.placed.length) audio.cue('connect');
    else if (view === 'cafe' && state.selected && previous?.selected !== state.selected) audio.cue('select');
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
  const route = new URLSearchParams(location.search).get('contract');
  const requested = districtIds.find((zone) => zone === route);
  showView(requested ?? 'city', false);
  mountXRView(world, document.querySelector<HTMLElement>('#xr-panel')!, () => {
    setCamera(view === 'cafe' || view === 'city' ? view : 'advanced');
  });
  for (const zone of districtIds) {
    document.querySelector<HTMLButtonElement>(`#city-${zone}`)!.addEventListener('click', () => selectDistrict(zone));
  }
  openDistrict.addEventListener('click', () => showView(district));
  returnCity.addEventListener('click', () => showView('city'));

  document.querySelector<HTMLAnchorElement>('.brand')?.addEventListener('click', (event) => {
    event.preventDefault();
    showView('city');
  });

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
      audio.cue('connect');
      refresh();
    });
  }

  removeButton.addEventListener('click', () => {
    const selected = placement?.selected;
    if (!selected || selected === 'frontend') return;
    removeDescription.textContent = `Se quitarÃ¡n ${serviceLabels[selected]}, su enlace y su configuraciÃ³n. Las pruebas anteriores quedarÃ¡n desactualizadas.`;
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
  status.textContent = 'No se pudo iniciar la escena 3D. Comprueba que tu navegador admite WebGL 2 y recarga la pÃ¡gina.';
});

