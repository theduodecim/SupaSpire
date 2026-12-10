import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Raycaster,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type World,
} from '@iwsdk/core';

export type Service = 'frontend' | 'database' | 'auth';
export type Tool = 'select' | Exclude<Service, 'frontend'>;

export const serviceLabels: Record<Service, string> = {
  frontend: 'Frontend',
  database: 'Database',
  auth: 'Auth',
};

export interface WorkspaceState {
  tool: Tool;
  selected: Service | null;
  placed: Service[];
  message: string;
}

interface WorkspaceDisplay {
  frontendDatabase: boolean;
  frontendAuth: boolean;
  rls: boolean;
  editable: boolean;
}

interface Slot {
  anchor: Group;
  pad: Mesh<BoxGeometry, MeshLambertMaterial>;
  marker: Mesh<BoxGeometry, MeshBasicMaterial>;
  hit: Mesh<BoxGeometry, MeshBasicMaterial>;
  service: Service | null;
}

const palette: Record<Service, { body: string; detail: string; ink: string }> = {
  frontend: { body: '#0e7771', detail: '#79f4d7', ink: '#b3fff0' },
  database: { body: '#485694', detail: '#a0adff', ink: '#d3d9ff' },
  auth: { body: '#925435', detail: '#ffd38c', ink: '#ffe3ad' },
};

function labelFor(service: Service, text = serviceLabels[service]) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const context = canvas.getContext('2d')!;
  context.beginPath();
  context.roundRect(5, 5, 246, 62, 20);
  context.fillStyle = '#14251f';
  context.fill();
  context.lineWidth = 4;
  context.strokeStyle = palette[service].detail;
  context.stroke();
  context.fillStyle = palette[service].ink;
  context.font = 'bold 36px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, 128, 36);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map: texture, depthWrite: false }));
  sprite.scale.set(0.93, 0.26, 1);
  sprite.position.y = 0.86;
  return sprite;
}

function createNode(service: Service) {
  const node = new Group();
  const body = new MeshLambertMaterial({ color: palette[service].body });
  const detail = new MeshBasicMaterial({ color: palette[service].detail });
  const dark = new MeshLambertMaterial({ color: '#172b37' });

  function box(
    width: number,
    height: number,
    depth: number,
    y: number,
    z: number,
    material: MeshLambertMaterial | MeshBasicMaterial = body,
  ) {
    const mesh = new Mesh(new BoxGeometry(width, height, depth), material);
    mesh.position.set(0, y, z);
    node.add(mesh);
  }

  if (service === 'frontend') {
    box(0.61, 0.39, 0.15, 0.41, 0);
    box(0.53, 0.30, 0.02, 0.42, 0.087, dark);
    box(0.11, 0.19, 0.11, 0.17, 0);
    box(0.40, 0.07, 0.28, 0.07, 0);
    box(0.36, 0.025, 0.012, 0.512, 0.101, detail);
    box(0.26, 0.025, 0.012, 0.426, 0.101, detail);
    box(0.17, 0.025, 0.012, 0.354, 0.101, detail);
  } else if (service === 'database') {
    for (const y of [0.14, 0.32, 0.50]) {
      const tier = new Mesh(new CylinderGeometry(0.30, 0.30, 0.14, 18), body);
      const rim = new Mesh(new CylinderGeometry(0.302, 0.302, 0.03, 18), detail);
      tier.position.y = y;
      rim.position.y = y + 0.075;
      node.add(tier, rim);
    }
  } else {
    box(0.50, 0.53, 0.16, 0.33, 0);
    box(0.54, 0.07, 0.29, 0.07, 0);
    const head = new Mesh(new SphereGeometry(0.072, 10, 8), detail);
    const shoulders = new Mesh(new SphereGeometry(0.13, 12, 8), detail);
    head.position.set(0, 0.42, 0.09);
    shoulders.position.set(0, 0.28, 0.09);
    shoulders.scale.set(1, 0.58, 0.45);
    node.add(head, shoulders);
  }

  node.add(labelFor(service));
  return node;
}

function createSlot(x: number): Slot {
  const anchor = new Group();
  anchor.position.set(x, 0.75, 0.55);

  const pad = new Mesh(
    new BoxGeometry(0.95, 0.035, 0.85),
    new MeshLambertMaterial({ color: '#456659' }),
  );
  pad.position.y = 0.018;

  const marker = new Mesh(
    new BoxGeometry(0.64, 0.027, 0.043),
    new MeshBasicMaterial({ color: '#80c9a7' }),
  );
  marker.position.set(0, 0.041, 0.36);

  // The low pad and the object above it share the same pointer target.
  const hit = new Mesh(
    new BoxGeometry(1.06, 0.80, 0.98),
    new MeshBasicMaterial({ visible: false }),
  );
  hit.position.y = 0.40;
  anchor.add(pad, marker, hit);

  return { anchor, pad, marker, hit, service: null };
}

export function createWorkspace(
  world: World,
  onChange: (state: WorkspaceState) => void,
) {
  const slots = [-1.25, 0, 1.25].map(createSlot);
  const nodes: Record<Service, Group> = {
    frontend: createNode('frontend'),
    database: createNode('database'),
    auth: createNode('auth'),
  };
  const workspace = new Group();
  workspace.name = 'Mesa de arquitectura';
  workspace.add(...slots.map(({ anchor }) => anchor));
  world.scene.add(workspace);

  const initial = slots[0]!;
  initial.service = 'frontend';
  initial.anchor.add(nodes.frontend);

  const rlsBadge = labelFor('database', 'RLS');
  rlsBadge.position.set(0.36, 0.49, 0.29);
  rlsBadge.scale.set(0.40, 0.14, 1);
  rlsBadge.visible = false;
  nodes.database.add(rlsBadge);

  const links = {
    database: new Line(new BufferGeometry(), new LineBasicMaterial({ color: '#97b4ff' })),
    auth: new Line(new BufferGeometry(), new LineBasicMaterial({ color: '#ffd184' })),
  };
  for (const link of Object.values(links)) {
    link.frustumCulled = false;
    link.visible = false;
    workspace.add(link);
  }

  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const canvas = world.renderer.domElement;
  let tool: Tool = 'select';
  let selected: Service | null = null;
  let hovered: Slot | null = null;
  let editable = true;

  function showLink(service: 'database' | 'auth', enabled: boolean) {
    const target = slots.find((slot) => slot.service === service);
    const link = links[service];
    link.visible = Boolean(enabled && target);
    if (!enabled || !target) return;
    const lane = initial.anchor.position.z + (service === 'database' ? 0.51 : -0.51);
    const start = initial.anchor.position.x;
    const end = target.anchor.position.x;
    link.geometry.setFromPoints([
      new Vector3(start, 0.79, initial.anchor.position.z),
      new Vector3(start, 0.79, lane),
      new Vector3(end, 0.79, lane),
      new Vector3(end, 0.79, target.anchor.position.z),
    ]);
  }

  function setDisplay(display: WorkspaceDisplay) {
    editable = display.editable;
    rlsBadge.visible = display.rls;
    showLink('database', display.frontendDatabase);
    showLink('auth', display.frontendAuth);
    void world.requestRender();
  }

  function refresh() {
    for (const slot of slots) {
      const isSelected = slot.service !== null && selected === slot.service;
      const canPlace = slot.service === null && tool !== 'select';
      const isHovered = hovered === slot && (slot.service !== null || canPlace);
      slot.pad.material.color.set(isSelected ? '#bc994e' : isHovered ? '#4f9d78' : canPlace ? '#3f795d' : '#456659');
      slot.marker.material.color.set(isSelected ? '#ffdd89' : isHovered || canPlace ? '#a7fbc9' : '#80c9a7');
      slot.marker.scale.x = isSelected ? 1.29 : 1;
    }
    const canClick = hovered && (hovered.service !== null || tool !== 'select');
    canvas.style.cursor = canClick ? (hovered?.service === null ? 'crosshair' : 'pointer') : 'default';
    void world.requestRender();
  }

  function publish(message: string) {
    refresh();
    const placed = slots.flatMap(({ service }) => service === null ? [] : [service]);
    onChange({ tool, selected, placed, message });
  }

  function slotAt(event: MouseEvent) {
    if (!workspace.visible || world.renderer.xr.isPresenting) return null;
    const bounds = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
    );
    world.camera.updateWorldMatrix(true, false);
    raycaster.setFromCamera(pointer, world.camera);

    const targets = slots.map((slot) => slot.service === null ? slot.pad : slot.hit);
    const nearest = raycaster.intersectObjects(targets, false)[0]?.object;
    return slots.find((slot) => nearest === slot.pad || nearest === slot.hit) ?? null;
  }

  function select(service: Service) {
    if (!slots.some((slot) => slot.service === service)) return;
    tool = 'select';
    selected = service;
    publish(`${serviceLabels[service]} seleccionado.`);
  }

  function setTool(next: Tool) {
    if (next === 'select') {
      tool = next;
      publish('Haz clic sobre una pieza para seleccionarla.');
      return;
    }
    if (!editable) return;
    if (slots.some((slot) => slot.service === next)) {
      select(next);
      return;
    }
    tool = next;
    selected = null;
    publish(`Elige una base libre para colocar ${serviceLabels[next]}.`);
  }

  function removeSelected() {
    if (!editable || selected === null || selected === 'frontend') return;
    const slot = slots.find(({ service }) => service === selected);
    if (!slot) return;

    const service = selected;
    slot.anchor.remove(nodes[service]);
    slot.service = null;
    selected = null;
    publish(`${serviceLabels[service]} retirado de la mesa.`);
  }

  function restoreSlots(saved: readonly (Service | null)[]) {
    for (const [index, slot] of slots.entries()) {
      if (slot.service) slot.anchor.remove(nodes[slot.service]);
      slot.service = saved[index] ?? null;
      if (slot.service) slot.anchor.add(nodes[slot.service]);
    }
    selected = null;
    hovered = null;
    tool = 'select';
    publish('Mesa recuperada. Selecciona un componente para revisarlo.');
  }

  function click(event: MouseEvent) {
    const slot = slotAt(event);
    if (!slot) return;
    if (tool === 'select') {
      if (slot.service) select(slot.service);
      return;
    }
    if (!editable) return;
    if (slot.service) {
      publish('Esa base ya está ocupada. Elige una base libre.');
      return;
    }

    const service = tool;
    slot.service = service;
    slot.anchor.add(nodes[service]);
    tool = 'select';
    selected = service;
    publish(`${serviceLabels[service]} colocado en la mesa.`);
  }

  function move(event: PointerEvent) {
    const slot = slotAt(event);
    if (slot === hovered) return;
    hovered = slot;
    refresh();
  }

  function leave() {
    if (!hovered) return;
    hovered = null;
    refresh();
  }

  canvas.addEventListener('click', click);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerleave', leave);
  world.addCleanup(() => {
    canvas.removeEventListener('click', click);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerleave', leave);
  });

  publish('Selecciona una pieza en la mesa o elige un componente para colocarlo.');
  return {
    setTool, select, removeSelected, setDisplay, restoreSlots,
    getSlots: () => slots.map(({ service }) => service),
    setVisible(visible: boolean) {
      workspace.visible = visible;
      if (!visible) leave();
      void world.requestRender();
    },
  };
}
