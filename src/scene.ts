import {
  BoxGeometry,
  Color,
  GridHelper,
  Group,
  Mesh,
  MeshBasicMaterial,
  World,
} from '@iwsdk/core';

export async function createScene(container: HTMLElement) {
  const world = await World.create(container, {
    xr: false,
    render: {
      camera: { position: [3.3, 2.6, 4.5], lookAt: [0, 0.55, 0] },
    },
  });

  world.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  world.scene.background = new Color('#101916');

  const workspace = new Group();
  const grid = new GridHelper(8, 16, '#3b6654', '#233d32');
  const sample = new Mesh(
    new BoxGeometry(0.85, 0.85, 0.85),
    [
      new MeshBasicMaterial({ color: '#23694e' }),
      new MeshBasicMaterial({ color: '#23694e' }),
      new MeshBasicMaterial({ color: '#9be7c4' }),
      new MeshBasicMaterial({ color: '#23694e' }),
      new MeshBasicMaterial({ color: '#45bd88' }),
      new MeshBasicMaterial({ color: '#45bd88' }),
    ],
  );
  sample.position.y = 0.425;
  workspace.add(grid, sample);
  world.scene.add(workspace);

  return world;
}
