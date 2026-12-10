import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Raycaster,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  type Material,
  type Object3D,
  type World,
} from '@iwsdk/core';
import type { CampaignDistrict } from './campaign';

type Shape = 'identity' | 'database' | 'storage' | 'policy' | 'function' | 'events' | 'channel' | 'recovery' | 'audit';
type NodeSpec = readonly [key: string, label: string, shape: Shape];
type StageSpec = { plate: string; accent: string; secondary: string; nodes: readonly NodeSpec[] };

const stages: Record<CampaignDistrict, StageSpec> = {
  library: {
    plate: '#19363a',
    accent: '#8ce0e0',
    secondary: '#e5c78e',
    nodes: [
      ['identity', 'Identidad', 'identity'],
      ['relations', 'Préstamos', 'database'],
      ['bucket', 'Bucket', 'storage'],
      ['policy', 'Política', 'policy'],
    ],
  },
  market: {
    plate: '#313021',
    accent: '#edc479',
    secondary: '#98d4a6',
    nodes: [
      ['identity', 'Identidad', 'identity'],
      ['relations', 'Pedidos', 'database'],
      ['fn', 'Función', 'function'],
      ['access', 'Permisos', 'policy'],
    ],
  },
  logistics: {
    plate: '#292a45',
    accent: '#a9adf2',
    secondary: '#f0a983',
    nodes: [
      ['identity', 'Operaciones', 'identity'],
      ['events', 'Eventos', 'events'],
      ['channel', 'Canal', 'channel'],
      ['recovery', 'Reconexión', 'recovery'],
    ],
  },
  enterprise: {
    plate: '#2c2538',
    accent: '#d4aae6',
    secondary: '#a1d4fa',
    nodes: [
      ['membership', 'Organización', 'identity'],
      ['data', 'Datos', 'database'],
      ['audit', 'Auditoría', 'audit'],
    ],
  },
};

function makeTag(text: string, accent: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 78;
  const brush = canvas.getContext('2d');
  if (brush) {
    brush.fillStyle = '#14231f';
    brush.fillRect(0, 0, canvas.width, canvas.height);
    brush.strokeStyle = accent;
    brush.lineWidth = 3;
    brush.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);
    brush.fillStyle = '#fff7e5';
    brush.font = '630 33px system-ui, sans-serif';
    brush.textAlign = 'center';
    brush.textBaseline = 'middle';
    brush.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 32);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return new Sprite(new SpriteMaterial({ map: texture, toneMapped: false }));
}

export function createAdvancedStage(world: World, onSelect: (key: string) => void) {
  const canvas = world.renderer.domElement;
  const ray = new Raycaster();
  const pointer = new Vector2();
  const geometries = {
    box: new BoxGeometry(1, 1, 1),
    cylinder: new CylinderGeometry(1, 1, 1, 16),
    jewel: new DodecahedronGeometry(1),
    sphere: new SphereGeometry(1, 12, 8),
    ring: new TorusGeometry(1, .135, 6, 20),
  };

  type Geometry = keyof typeof geometries;
  type XYZ = [number, number, number];
  type Marker = { ring: Mesh; tag: Sprite };
  type Board = {
    group: Group;
    hitObjects: Object3D[];
    markers: Map<string, Marker>;
    accent: string;
  };

  const boards = new Map<CampaignDistrict, Board>();
  const materials = new Map<string, Material>();
  const hitMaterial = new MeshBasicMaterial({ visible: false });
  let current: Board | undefined;
  let selected: string | null = null;
  let hovered: string | null = null;

  function paint(color: string, unlit = false) {
    const id = `${color}:${unlit}`;
    let material = materials.get(id);
    if (!material) {
      material = unlit
        ? new MeshBasicMaterial({ color, toneMapped: false })
        : new MeshStandardMaterial({ color, roughness: .78 });
      materials.set(id, material);
    }
    return material;
  }

  function part(
    parent: Object3D, kind: Geometry, position: XYZ, size: XYZ, material: Material, rotation?: XYZ,
  ) {
    const mesh = new Mesh(geometries[kind], material);
    mesh.position.set(...position);
    mesh.scale.set(...size);
    if (rotation) mesh.rotation.set(...rotation);
    parent.add(mesh);
    return mesh;
  }

  function addGlyph(parent: Group, shape: Shape, accent: Material, secondary: Material, dark: Material) {
    function detail(kind: Geometry, position: XYZ, size: XYZ, color = accent, rotation?: XYZ) {
      return part(parent, kind, position, size, color, rotation);
    }

    switch (shape) {
      case 'identity':
        detail('ring', [0, .57, 0], [.36, .36, .36], accent);
        detail('sphere', [0, .645, .015], [.103, .108, .103], secondary);
        detail('sphere', [0, .46, .025], [.205, .107, .086], secondary);
        detail('box', [0, .19, 0], [.56, .075, .32], dark);
        break;
      case 'database':
        for (const y of [.29, .51, .73]) {
          detail('cylinder', [0, y, 0], [.32, .157, .27], accent);
          detail('cylinder', [0, y - .084, 0], [.29, .072, .25], dark);
          detail('sphere', [.124, y, .24], [.038, .038, .038], secondary);
        }
        break;
      case 'storage':
        detail('ring', [0, .69, 0], [.27, .27, .27], secondary);
        detail('box', [0, .41, 0], [.59, .42, .47], accent);
        detail('box', [0, .475, .245], [.61, .12, .028], dark);
        detail('box', [0, .472, .272], [.13, .095, .045], secondary);
        break;
      case 'policy':
        detail('box', [0, .56, 0], [.55, .55, .19], accent, [0, 0, Math.PI / 4]);
        detail('ring', [0, .595, .12], [.123, .123, .123], dark);
        detail('box', [0, .455, .13], [.219, .142, .063], dark);
        detail('sphere', [0, .462, .172], [.038, .044, .023], secondary);
        break;
      case 'function':
        detail('box', [0, .55, 0], [.69, .52, .2], dark);
        for (const side of [-1, 1]) {
          detail('box', [side * .21, .56, .122], [.06, .288, .055], accent);
          detail('box', [side * .16, .695, .122], [.125, .051, .055], accent);
          detail('box', [side * .16, .421, .122], [.125, .051, .055], accent);
        }
        detail('box', [0, .55, .137], [.048, .269, .048], secondary, [0, 0, -.39]);
        break;
      case 'events':
        for (const [index, height] of [.27, .55, .39, .69].entries()) {
          const x = (index - 1.5) * .162;
          detail('box', [x, .2 + height / 2, 0], [.095, height, .26], index % 2 ? secondary : accent);
        }
        break;
      case 'channel':
        detail('cylinder', [0, .48, 0], [.065, .61, .065], accent);
        for (const radius of [.17, .29, .4]) {
          detail('ring', [0, .56 + radius * .18, 0], [radius, radius, radius], secondary, [Math.PI / 2, 0, 0]);
        }
        detail('sphere', [0, .79, 0], [.10, .10, .10], accent);
        break;
      case 'recovery':
        detail('ring', [0, .58, 0], [.34, .34, .34], accent);
        detail('box', [0, .58, .05], [.49, .088, .14], secondary, [0, 0, -.39]);
        detail('jewel', [.227, .484, .049], [.108, .14, .089], secondary, [0, 0, -.39]);
        break;
      case 'audit':
        detail('box', [0, .54, 0], [.51, .61, .19], accent);
        for (const y of [.38, .51, .64]) {
          detail('box', [.067, y, .12], [.241, .046, .058], dark);
          detail('sphere', [-.143, y, .12], [.043, .043, .032], secondary);
        }
        detail('box', [0, .857, 0], [.235, .101, .21], dark);
        break;
    }
  }

  function makeBoard(district: CampaignDistrict): Board {
    const theme = stages[district];
    const group = new Group();
    group.name = `SupaSpire · Mesa ${district}`;
    const hitObjects: Object3D[] = [];
    const markers = new Map<string, Marker>();
    const plate = paint(theme.plate);
    const accent = paint(theme.accent);
    const secondary = paint(theme.secondary);
    const trail = paint(theme.accent, true);
    const ink = paint('#182320');
    const dark = paint('#0f2320');
    const steel = paint('#506359');

    part(group, 'box', [0, -.17, .04], [6.82, .31, 3.77], dark);
    part(group, 'box', [0, -.015, .04], [6.86, .04, 3.81], secondary);
    part(group, 'box', [0, .103, .04], [6.73, .194, 3.68], plate);
    part(group, 'box', [0, .214, .08], [6.33, .065, 3.29], ink);
    const floorY = .2465;

    for (const x of [-3.2, 3.2]) {
      for (const z of [-1.63, 1.71]) {
        part(group, 'box', [x, .213, z], [.32, .08, .31], plate);
        part(group, 'cylinder', [x, .263, z], [.062, .035, .062], secondary);
      }
    }

    const railZ = -1.21;
    part(group, 'box', [0, floorY + .04, railZ], [5.97, .08, .23], plate);
    part(group, 'box', [0, floorY + .082, railZ], [5.65, .013, .034], trail);
    for (const [index, [key, label, shape]] of theme.nodes.entries()) {
      const spacing = theme.nodes.length === 3 ? 2.01 : 1.65;
      const x = (index - (theme.nodes.length - 1) / 2) * spacing;
      const z = .21;
      const pedestalY = floorY + .07;

      part(group, 'box', [x, floorY + .027, (z + railZ) / 2], [.34, .052, z - railZ], plate);
      part(group, 'box', [x, floorY + .059, (z + railZ) / 2], [.036, .018, z - railZ], trail);
      part(group, 'cylinder', [x, floorY + .09, railZ], [.07, .029, .07], trail);
      part(group, 'box', [x, pedestalY, z], [1.29, .149, 1.12], steel);
      part(group, 'box', [x, pedestalY + .071, z], [1.20, .061, 1.02], plate);
      part(group, 'box', [x, pedestalY + .074, z + .52], [.71, .023, .032], accent);
      part(group, 'cylinder', [x, pedestalY + .143, z], [.455, .13, .425], dark);

      const ringMaterial = new MeshBasicMaterial({ color: theme.accent, toneMapped: false });
      const ring = part(group, 'ring', [x, pedestalY + .16, z], [.51, .46, .13], ringMaterial, [Math.PI / 2, 0, 0]);
      ring.visible = false;

      const glyph = new Group();
      glyph.position.set(x, pedestalY + .16, z);
      addGlyph(glyph, shape, accent, secondary, dark);
      group.add(glyph);

      const target = part(group, 'box', [x, .69, z], [1.28, .95, 1.07], hitMaterial);
      const tag = makeTag(label, theme.accent);
      tag.scale.set(1.24, .38, 1);
      tag.position.set(x, 1.66, z);
      for (const object of [target, tag]) {
        object.userData.key = key;
        hitObjects.push(object);
      }
      group.add(tag);
      markers.set(key, { ring, tag });
    }

    world.scene.add(group);
    return { group, hitObjects, markers, accent: theme.accent };
  }

  function render() {
    if (current) {
      for (const [key, { ring, tag }] of current.markers) {
        const active = selected === key;
        const over = hovered === key;
        ring.visible = active || over;
        (ring.material as MeshBasicMaterial).color.set(active ? current.accent : '#fff7e3');
        tag.material.color.set(active || over ? '#ffffff' : '#d2d9d0');
      }
    }
    canvas.style.cursor = hovered && current ? 'pointer' : '';
    void world.requestRender();
  }

  function pick(event: MouseEvent) {
    if (!current) return null;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    pointer.set(
      2 * (event.clientX - bounds.left) / bounds.width - 1,
      1 - 2 * (event.clientY - bounds.top) / bounds.height,
    );
    world.camera.updateMatrixWorld();
    current.group.updateMatrixWorld(true);
    ray.setFromCamera(pointer, world.camera);
    return (ray.intersectObjects(current.hitObjects, false)[0]?.object.userData.key as string | undefined) ?? null;
  }

  function click(event: MouseEvent) {
    if (!current) return;
    event.stopImmediatePropagation();
    const key = pick(event);
    if (!key) return;
    selected = key;
    render();
    onSelect(key);
  }

  function move(event: PointerEvent) {
    if (!current) return;
    event.stopImmediatePropagation();
    const key = pick(event);
    if (key === hovered) return;
    hovered = key;
    render();
  }

  function leave(event: PointerEvent) {
    if (!current) return;
    event.stopImmediatePropagation();
    hovered = null;
    render();
  }

  canvas.addEventListener('click', click, true);
  canvas.addEventListener('pointermove', move, true);
  canvas.addEventListener('pointerleave', leave, true);
  world.addCleanup(() => {
    canvas.removeEventListener('click', click, true);
    canvas.removeEventListener('pointermove', move, true);
    canvas.removeEventListener('pointerleave', leave, true);
    for (const { group, markers } of boards.values()) {
      world.scene.remove(group);
      for (const { ring, tag } of markers.values()) {
        (ring.material as MeshBasicMaterial).dispose();
        tag.material.map?.dispose();
        tag.material.dispose();
      }
    }
    for (const geometry of Object.values(geometries)) geometry.dispose();
    for (const material of materials.values()) material.dispose();
    hitMaterial.dispose();
  });

  function hide() {
    if (!current) return;
    current.group.visible = false;
    current = undefined;
    selected = null;
    hovered = null;
    render();
  }

  return {
    show(district: CampaignDistrict) {
      const existing = boards.get(district);
      if (existing && existing === current) return;
      hide();
      const next = existing ?? makeBoard(district);
      boards.set(district, next);
      current = next;
      current.group.visible = true;
      render();
    },
    hide,
  };
}
