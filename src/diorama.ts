import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
} from '@iwsdk/core';

type Point = [number, number, number];

export function createDiorama(): Group {
  const diorama = new Group();
  diorama.name = 'Café Connect';
  const boxGeometry = new BoxGeometry(1, 1, 1);
  const cylinderGeometry = new CylinderGeometry(1, 1, 1, 10);
  const cubeBatches = new Map<MeshStandardMaterial, Object3D[]>();

  const stone = new MeshStandardMaterial({ color: '#213832' });
  const shadow = new MeshStandardMaterial({ color: '#112923' });
  const floor = new MeshStandardMaterial({ color: '#a06642' });
  const floorLight = new MeshStandardMaterial({ color: '#b47d53' });
  const walnut = new MeshStandardMaterial({ color: '#694737' });
  const cream = new MeshStandardMaterial({ color: '#f8dfaa' });
  const teal = new MeshStandardMaterial({ color: '#2c685b' });
  const sienna = new MeshStandardMaterial({ color: '#a74c36' });
  const brass = new MeshStandardMaterial({ color: '#e1ae5e', metalness: 0.2 });
  const leaf = new MeshStandardMaterial({ color: '#55856c' });
  const glass = new MeshStandardMaterial({ color: '#457578', emissive: '#274b4b', emissiveIntensity: 0.45 });
  const glow = new MeshStandardMaterial({ color: '#ffd69a', emissive: '#fdb46a', emissiveIntensity: 1 });

  function box(material: MeshStandardMaterial, position: Point, size: Point, rotation: Point = [0, 0, 0]) {
    const instance = new Object3D();
    instance.position.set(...position);
    instance.rotation.set(...rotation);
    instance.scale.set(...size);
    instance.updateMatrix();
    const batch = cubeBatches.get(material) ?? [];
    batch.push(instance);
    cubeBatches.set(material, batch);
  }

  function cylinder(material: MeshStandardMaterial, position: Point, radius: number, height: number) {
    const mesh = new Mesh(cylinderGeometry, material);
    mesh.position.set(...position);
    mesh.scale.set(radius, height, radius);
    diorama.add(mesh);
  }

  // Floating plinth and inset floorboards.
  box(shadow, [0, -0.21, -0.23], [7.4, 0.4, 5.62]);
  box(brass, [0, -0.085, -0.23], [7.44, 0.035, 5.67]);
  box(stone, [0, -0.025, -0.23], [7.26, 0.12, 5.5]);
  for (let board = 0; board < 18; board++) {
    box(board % 3 === 0 ? floorLight : floor, [board * 0.392 - 3.33, 0.044, -0.23], [0.379, 0.024, 5.28]);
  }

  // Back wall, counter and café canopy.
  box(teal, [-0.3, 1.56, -2.83], [6.5, 3.02, 0.19]);
  box(walnut, [-0.3, 0.27, -2.7], [6.53, 0.38, 0.08]);
  box(cream, [-2, 2.03, -2.718], [2.43, 1.07, 0.065]);
  box(glass, [-2, 2.03, -2.67], [2.28, 0.93, 0.035]);
  box(cream, [-2, 2.03, -2.63], [0.06, 0.98, 0.04]);
  box(cream, [-2, 2.03, -2.63], [2.29, 0.05, 0.04]);
  box(brass, [-2, 1.46, -2.57], [2.49, 0.075, 0.25]);

  box(walnut, [0.12, 0.59, -1.78], [3.5, 1.07, 0.82]);
  box(cream, [0.12, 1.16, -1.78], [3.68, 0.12, 0.97]);
  for (let flute = 0; flute < 17; flute++) {
    box(floor, [flute * 0.195 - 1.44, 0.61, -1.345], [0.12, 0.92, 0.08]);
  }
  box(walnut, [0.12, 0.16, -1.27], [3.5, 0.13, 0.12]);

  const canopyWidth = 4.7;
  for (let stripe = 0; stripe < 10; stripe++) {
    const x = (stripe + 0.5) * canopyWidth / 10 - 2.15;
    const material = stripe % 2 === 0 ? cream : sienna;
    box(material, [x, 2.753, -2.24], [0.467, 0.065, 1.11], [0.28, 0, 0]);
    box(material, [x, 2.518, -1.698], [0.466, 0.17, 0.06]);
  }
  box(brass, [0.2, 2.625, -1.68], [4.72, 0.037, 0.076]);

  // Espresso machine, cups and jars.
  box(shadow, [0.01, 1.49, -1.85], [0.91, 0.54, 0.54]);
  box(sienna, [0.01, 1.58, -1.56], [0.85, 0.38, 0.06]);
  box(brass, [0.01, 1.31, -1.53], [0.9, 0.075, 0.23]);
  box(cream, [0.01, 1.53, -1.516], [0.34, 0.07, 0.035]);
  for (const x of [-0.28, 0.26]) {
    cylinder(glow, [x, 1.64, -1.52], 0.037, 0.034);
    cylinder(cream, [x, 1.816, -1.91], 0.091, 0.11);
  }
  for (const x of [0.85, 1.06, 1.27]) {
    cylinder(teal, [x, 1.3, -1.7], 0.077, 0.17);
    cylinder(brass, [x, 1.395, -1.7], 0.082, 0.03);
  }
  box(teal, [-1.16, 1.42, -1.87], [0.46, 0.43, 0.43]);
  box(glass, [-1.16, 1.46, -1.63], [0.31, 0.23, 0.07]);

  for (const x of [-1.8, 2.12]) {
    box(walnut, [x, 2.31, -2.04], [0.027, 0.25, 0.027]);
    cylinder(brass, [x, 2.17, -2.04], 0.16, 0.11);
    cylinder(glow, [x, 2.103, -2.04], 0.092, 0.035);
  }

  // The table surface remains at y = 0.75 so game pieces can share the workspace.
  for (const x of [-1.94, 1.94]) {
    for (const z of [-0.32, 1.37]) {
      box(walnut, [x, 0.35, z], [0.18, 0.61, 0.18]);
    }
  }
  box(walnut, [0, 0.603, 0.53], [4.75, 0.18, 2.25]);
  box(brass, [0, 0.681, 0.53], [4.81, 0.028, 2.3]);
  box(stone, [0, 0.722, 0.53], [4.8, 0.056, 2.29]);
  for (const x of [-2.3, 2.3]) {
    box(cream, [x, 0.711, 1.689], [0.11, 0.021, 0.012]);
  }

  // Small furniture frames the diorama without intruding on the play area.
  for (const z of [0.03, 0.92]) {
    cylinder(walnut, [-2.91, 0.25, z], 0.085, 0.42);
    cylinder(sienna, [-2.91, 0.5, z], 0.265, 0.115);
    cylinder(shadow, [-2.91, 0.09, z], 0.17, 0.05);
  }
  cylinder(brass, [2.85, 0.37, 1.07], 0.058, 0.62);
  cylinder(walnut, [2.85, 0.68, 1.07], 0.43, 0.095);
  cylinder(shadow, [2.85, 0.09, 1.07], 0.23, 0.05);
  cylinder(cream, [2.78, 0.756, 1.08], 0.117, 0.06);
  cylinder(sienna, [2.78, 0.825, 1.08], 0.064, 0.1);

  for (const [x, z] of [[2.84, -1.67], [-3.0, -1.31]]) {
    cylinder(sienna, [x, 0.236, z], 0.27, 0.36);
    cylinder(walnut, [x, 0.425, z], 0.275, 0.05);
    for (let stem = 0; stem < 5; stem++) {
      const angle = stem * 2.4;
      box(leaf, [x + Math.cos(angle) * 0.16, 0.68 + stem * 0.032, z + Math.sin(angle) * 0.16],
        [0.16, 0.47, 0.1], [0.45, angle, 0.37]);
    }
  }

  for (const [material, instances] of cubeBatches) {
    const mesh = new InstancedMesh(boxGeometry, material, instances.length);
    instances.forEach((instance, index) => mesh.setMatrixAt(index, instance.matrix));
    diorama.add(mesh);
  }

  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 128;
  const brush = signCanvas.getContext('2d');
  if (brush) {
    brush.fillStyle = '#183329';
    brush.fillRect(0, 0, 512, 128);
    brush.strokeStyle = '#c39556';
    brush.lineWidth = 3;
    brush.strokeRect(8, 8, 496, 112);
    brush.fillStyle = '#ffe4a9';
    brush.font = 'bold 54px Georgia, serif';
    brush.textAlign = 'center';
    brush.textBaseline = 'middle';
    brush.fillText('Café Connect', 256, 67);
    const signTexture = new CanvasTexture(signCanvas);
    signTexture.colorSpace = SRGBColorSpace;
    const sign = new Mesh(
      new PlaneGeometry(1.85, 0.463),
      new MeshBasicMaterial({ map: signTexture }),
    );
    sign.position.set(0.22, 2.60, -1.63);
    diorama.add(sign);
  }

  return diorama;
}
