import {
  BoxGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Raycaster,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  type BufferGeometry,
  type World,
} from '@iwsdk/core';

export type CityDistrict = 'cafe' | 'library' | 'market';

type Point = [number, number, number];

const DISTRICTS = {
  cafe: { name: 'Café Connect', x: -3.55, z: 1.44, lot: [3.12, 2.55], height: 2.24, labelY: 2.67, accent: '#f3b078' },
  library: { name: 'Digital Library', x: 0, z: -2.71, lot: [3.52, 2.49], height: 2.66, labelY: 3.65, accent: '#9edcdd' },
  market: { name: 'Market Hub', x: 3.42, z: 1.42, lot: [3.68, 2.55], height: 2.11, labelY: 2.79, accent: '#f4cf79' },
} as const;

function makeLabel(text: string, accent: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 88;
  const brush = canvas.getContext('2d');
  if (brush) {
    brush.fillStyle = '#142721';
    brush.fillRect(0, 0, canvas.width, canvas.height);
    brush.strokeStyle = accent;
    brush.lineWidth = 3;
    brush.strokeRect(3, 3, 378, 82);
    brush.fillStyle = accent;
    brush.beginPath();
    brush.arc(32, 44, 8, 0, 2 * Math.PI);
    brush.fill();
    brush.fillStyle = '#fff6df';
    brush.font = '600 37px system-ui, sans-serif';
    brush.textAlign = 'center';
    brush.textBaseline = 'middle';
    brush.fillText(text, 211, 44, 310);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const label = new Sprite(new SpriteMaterial({ map: texture, toneMapped: false }));
  label.scale.set(2.46, 0.56, 1);
  return label;
}

export function createCity(world: World, onSelect: (district: CityDistrict) => void) {
  const city = new Group();
  city.name = 'SupaSpire · Ciudad';
  city.visible = false;
  world.scene.add(city);

  const palette = {
    base: '#152e29',
    trim: '#ac8158',
    grass: '#416253',
    park: '#617c52',
    leaf: '#376c4c',
    leafLight: '#5e8f5b',
    stone: '#b6ad8e',
    lightStone: '#ddc8a3',
    asphalt: '#333d3a',
    ink: '#293431',
    lane: '#e1b971',
    coffee: '#ac6548',
    coffeeDark: '#683b32',
    wood: '#674e39',
    cream: '#e7cca2',
    golden: '#b38543',
    blue: '#4d8485',
    blueDark: '#365d63',
    green: '#2e6b59',
    glass: '#4d686a',
    lamp: '#ffe4ac',
    rust: '#bb5a45',
    pear: '#82964a',
  };

  type Paint = keyof typeof palette;
  const material = Object.fromEntries(Object.entries(palette).map(([paint, color]) => [
    paint,
    paint === 'lamp'
      ? new MeshBasicMaterial({ color, toneMapped: false })
      : new MeshStandardMaterial({ color, roughness: 0.88 }),
  ])) as Record<Paint, MeshStandardMaterial | MeshBasicMaterial>;

  const shapes = {
    box: new BoxGeometry(1, 1, 1),
    cylinder: new CylinderGeometry(1, 1, 1, 10),
    roof: new ConeGeometry(1, 1, 4, 1),
    foliage: new DodecahedronGeometry(1, 0),
  };

  const batches = new Map<string, { paint: Paint; model: BufferGeometry; pieces: Object3D[] }>();
  function add(
    shape: keyof typeof shapes, paint: Paint, position: Point, size: Point, rotation?: Point,
  ) {
    const instance = new Object3D();
    instance.position.set(...position);
    instance.scale.set(...size);
    if (rotation) instance.rotation.set(...rotation);
    instance.updateMatrix();
    const key = `${shape}:${paint}`;
    const batch = batches.get(key) ?? { paint, model: shapes[shape], pieces: [] };
    batch.pieces.push(instance);
    batches.set(key, batch);
  }

  function box(paint: Paint, position: Point, size: Point, rotation?: Point) {
    add('box', paint, position, size, rotation);
  }

  // A raised edge keeps the city legible as a single model.
  box('base', [0, -.31, 0], [11.6, .54, 8.8]);
  box('trim', [0, -.12, 0], [11.65, .055, 8.85]);
  box('grass', [0, -.02, 0], [11.43, .22, 8.62]);
  box('ink', [0, .101, -.69], [11.44, .035, 1.56]);
  box('asphalt', [0, .128, -.69], [11.44, .025, 1.31]);
  for (const side of [-1, 1]) {
    box('stone', [0, .139, -.69 + side * .85], [11.43, .095, .31]);
  }

  for (const x of [-5.35, -4.55, -2.83, -2.02, -.86, .86, 2.02, 2.83, 4.55, 5.35]) {
    box('lane', [x, .145, -.69], [.36, .01, .035]);
  }
  for (const x of [-3.61, 0, 3.66]) {
    for (let stripe = 0; stripe < 6; stripe++) {
      box('lightStone', [x, .146, -1.23 + stripe * .22], [.49, .012, .085]);
    }
  }

  // Pedestrian plaza, approaches and a shallow fountain.
  box('lightStone', [0, .121, 2], [2.27, .085, 3.54]);
  box('stone', [0, .119, 2], [7.6, .077, .65]);
  box('lightStone', [0, .13, -1.88], [.68, .08, 1.19]);
  for (const x of [-.53, 0, .53]) {
    for (const z of [.58, 1.05, 2.87, 3.34]) {
      box('stone', [x, .166, z], [.49, .011, .43]);
    }
  }
  add('cylinder', 'stone', [0, .218, 1.98], [.7, .16, .7]);
  add('cylinder', 'blueDark', [0, .3, 1.98], [.61, .055, .61]);
  add('cylinder', 'blue', [0, .336, 1.98], [.51, .033, .51]);
  add('cylinder', 'stone', [0, .49, 1.98], [.12, .32, .12]);
  add('cylinder', 'blue', [0, .654, 1.98], [.27, .075, .27]);

  for (const [x, z, scale] of [
    [-5.14, -2.89, 1.04], [-3.95, -2.48, .84], [-2.96, -3.27, .94],
    [3.28, -3.03, 1.12], [4.44, -2.47, .90], [5.25, -3.45, .99],
    [-5.05, 3.36, .88], [-3.75, 3.6, .72], [4.6, 3.56, .88], [5.28, 2.91, .84],
  ]) {
    add('cylinder', 'park', [x, .117, z], [.45, .074, .45]);
    add('cylinder', 'wood', [x, .43 * scale + .12, z], [.054, .65 * scale, .054]);
    add('foliage', 'leaf', [x, .81 * scale + .18, z], [.41 * scale, .55 * scale, .4 * scale]);
    add('foliage', 'leafLight', [x + .15, .93 * scale + .18, z + .07],
      [.27 * scale, .32 * scale, .3 * scale], [0, .61, 0]);
  }

  for (const [x, z] of [[-4.81, .17], [-1.84, -1.58], [1.9, -1.58], [4.96, .17], [-1.22, 2.9], [1.22, 2.9]]) {
    add('cylinder', 'ink', [x, .54, z], [.046, .87, .046]);
    box('lamp', [x, 1.04, z], [.135, .16, .135]);
    box('ink', [x, 1.135, z], [.23, .075, .23]);
  }

  for (const district of Object.values(DISTRICTS)) {
    box('stone', [district.x, .173, district.z], [district.lot[0], .17, district.lot[1]]);
  }

  const cafe = DISTRICTS.cafe;
  box('coffee', [cafe.x, .96, cafe.z - .18], [2.49, 1.42, 1.7]);
  box('coffeeDark', [cafe.x, 1.742, cafe.z - .18], [2.63, .17, 1.81]);
  box('cream', [cafe.x, 1.86, cafe.z - .18], [2.52, .075, 1.71]);
  box('wood', [cafe.x, .654, cafe.z + .69], [.49, .76, .122]);
  for (const x of [cafe.x - .76, cafe.x + .76]) {
    box('cream', [x, .91, cafe.z + .69], [.61, .56, .095]);
    box('glass', [x, .908, cafe.z + .744], [.51, .46, .045]);
    box('cream', [x, .908, cafe.z + .78], [.034, .46, .025]);
  }
  for (let stripe = 0; stripe < 9; stripe++) {
    box(stripe % 2 === 0 ? 'cream' : 'rust',
      [cafe.x + (stripe - 4) * .26, 1.43, cafe.z + .84], [.26, .065, .55], [.3, 0, 0]);
  }
  // The roof sign is a simple cup silhouette built in the same model.
  add('cylinder', 'coffeeDark', [cafe.x, 1.925, cafe.z - .1], [.28, .07, .28]);
  add('cylinder', 'cream', [cafe.x, 2.115, cafe.z - .1], [.188, .324, .188]);
  add('cylinder', 'coffeeDark', [cafe.x, 2.279, cafe.z - .1], [.164, .018, .164]);
  box('cream', [cafe.x + .21, 2.129, cafe.z - .1], [.14, .155, .072]);

  const library = DISTRICTS.library;
  box('blueDark', [library.x, 1.16, library.z - .1], [2.95, 1.82, 1.78]);
  box('stone', [library.x, .325, library.z + .94], [2.66, .16, .55]);
  box('lightStone', [library.x, .416, library.z + .81], [2.5, .11, .45]);
  box('glass', [library.x, .866, library.z + .821], [.65, .88, .064]);
  for (const x of [-1.03, -.56, .56, 1.03]) {
    add('cylinder', 'cream', [x, 1.19, library.z + .89], [.086, 1.49, .086]);
    box('lightStone', [x, 1.974, library.z + .89], [.25, .11, .22]);
  }
  for (const x of [-1.05, 1.05]) {
    box('lamp', [x, 1.36, library.z + .804], [.39, .51, .047]);
    box('blueDark', [x, 1.36, library.z + .84], [.045, .53, .047]);
  }
  box('blue', [0, 2.102, library.z - .04], [3.11, .19, 2.05]);
  add('roof', 'blueDark', [0, 2.478, library.z - .04], [2.2, .63, 1.45], [0, Math.PI / 4, 0]);
  box('cream', [0, 2.202, library.z + 1.0], [.61, .2, .06]);

  const market = DISTRICTS.market;
  box('golden', [market.x, .952, market.z - .26], [2.89, 1.32, 1.53]);
  box('wood', [market.x, 1.652, market.z - .26], [3.03, .14, 1.64]);
  for (const shift of [-1.23, -.62, 0, .62, 1.23]) {
    box('cream', [market.x + shift, 1.043, market.z + .52], [.22, .55, .065]);
  }
  for (let band = 0; band < 11; band++) {
    box(band % 2 === 0 ? 'green' : 'cream',
      [market.x + (band - 5) * .277, 1.49, market.z + .73], [.277, .074, .91], [.34, 0, 0]);
  }
  for (const [index, x] of [market.x - .81, market.x, market.x + .81].entries()) {
    box('wood', [x, .408, market.z + .77], [.64, .33, .51]);
    for (const dx of [-.16, .03, .16]) {
      add('foliage', index === 0 ? 'rust' : index === 1 ? 'golden' : 'pear',
        [x + dx, .63, market.z + .77], [.101, .092, .086]);
    }
  }
  box('green', [market.x, 1.88, market.z - .27], [2.9, .35, 1.37]);
  box('golden', [market.x, 2.095, market.z - .27], [2.95, .08, 1.39]);

  for (const { paint, model, pieces } of batches.values()) {
    const batch = new InstancedMesh(model, material[paint], pieces.length);
    pieces.forEach((piece, index) => batch.setMatrixAt(index, piece.matrix));
    city.add(batch);
  }

  const hitMaterial = new MeshBasicMaterial({ visible: false });
  const targets: Object3D[] = [];
  const markers = new Map<CityDistrict, {
    borders: Mesh<BoxGeometry, MeshBasicMaterial>[];
    label: Sprite;
  }>();
  const entries = Object.entries(DISTRICTS) as [CityDistrict, (typeof DISTRICTS)[CityDistrict]][];
  for (const [district, { name, accent, x, z, lot, height, labelY }] of entries) {
    const target = new Mesh(shapes.box, hitMaterial);
    target.scale.set(lot[0] - .14, height, lot[1] - .15);
    target.position.set(x, height / 2, z);
    target.userData.district = district;
    targets.push(target);
    city.add(target);

    const borderMaterial = new MeshBasicMaterial({ color: accent, toneMapped: false });
    const borders = [];
    for (const side of [-1, 1]) {
      const horizontal = new Mesh(shapes.box, borderMaterial);
      horizontal.position.set(x, .266, z + side * lot[1] * .495);
      horizontal.scale.set(lot[0], .036, .042);
      const vertical = new Mesh(shapes.box, borderMaterial);
      vertical.position.set(x + side * lot[0] * .495, .266, z);
      vertical.scale.set(.042, .036, lot[1]);
      borders.push(horizontal, vertical);
    }

    const label = makeLabel(name, accent);
    label.position.set(x, labelY, z);
    label.userData.district = district;
    targets.push(label);
    markers.set(district, { borders, label });
    city.add(label, ...borders);
  }

  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const canvas = world.renderer.domElement;
  let hovered: CityDistrict | null = null;
  let chosen: CityDistrict = 'cafe';

  function update() {
    for (const [district, marker] of markers) {
      const active = district === chosen;
      const over = district === hovered;
      for (const edge of marker.borders) {
        edge.visible = active || over;
        edge.material.color.set(active ? DISTRICTS[district].accent : '#fff4d5');
      }
      marker.label.material.color.set(active || over ? '#ffffff' : '#c3c9c0');
    }
    canvas.style.cursor = city.visible && hovered ? 'pointer' : '';
    void world.requestRender();
  }

  function pick(event: MouseEvent) {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    pointer.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
    );
    world.camera.updateMatrixWorld();
    city.updateMatrixWorld(true);
    raycaster.setFromCamera(pointer, world.camera);
    const hit = raycaster.intersectObjects(targets, false)[0];
    return hit ? hit.object.userData.district as CityDistrict : null;
  }

  function click(event: MouseEvent) {
    if (!city.visible) return;
    event.stopImmediatePropagation();
    const district = pick(event);
    if (district) onSelect(district);
  }

  function move(event: PointerEvent) {
    if (!city.visible) return;
    event.stopImmediatePropagation();
    const district = pick(event);
    if (district !== hovered) {
      hovered = district;
      update();
    }
  }

  function leave(event: PointerEvent) {
    if (!city.visible) return;
    event.stopImmediatePropagation();
    if (hovered) {
      hovered = null;
      update();
    }
  }

  canvas.addEventListener('click', click, true);
  canvas.addEventListener('pointermove', move, true);
  canvas.addEventListener('pointerleave', leave, true);
  world.addCleanup(() => {
    canvas.removeEventListener('click', click, true);
    canvas.removeEventListener('pointermove', move, true);
    canvas.removeEventListener('pointerleave', leave, true);
    for (const shape of Object.values(shapes)) shape.dispose();
    for (const paint of Object.values(material)) paint.dispose();
    hitMaterial.dispose();
    for (const { label, borders } of markers.values()) {
      borders[0].material.dispose();
      label.material.map?.dispose();
      label.material.dispose();
    }
    world.scene.remove(city);
  });

  return {
    show() {
      city.visible = true;
      update();
    },
    hide() {
      city.visible = false;
      hovered = null;
      update();
    },
    select(district: CityDistrict) {
      chosen = district;
      if (city.visible) update();
    },
  };
}
