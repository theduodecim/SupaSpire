import { Color, DirectionalLight, HemisphereLight, ReferenceSpaceType, SessionMode, World } from '@iwsdk/core';
import { createDiorama } from './diorama';

export async function createScene(container: HTMLElement) {
  const world = await World.create(container, {
    xr: {
      sessionMode: SessionMode.ImmersiveVR,
      referenceSpace: { type: ReferenceSpaceType.LocalFloor, required: true },
      offer: 'none',
    },
    render: {
      camera: { position: [6, 5.7, 8.7], lookAt: [0, 0.7, -0.3] },
      far: 35,
    },
  });

  world.renderMode = 'on-demand';
  world.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  world.scene.background = new Color('#11231e');

  const ambient = new HemisphereLight('#fff1db', '#446859', 2.2);
  const key = new DirectionalLight('#ffe3bc', 2.6);
  key.position.set(2.5, 7, 4);
  const cafe = createDiorama();
  world.scene.add(ambient, key, cafe);
  let cityView = false;

  // IWSDK uses the viewport size by default. The desktop scene occupies its own panel.
  const fitScene = () => {
    const { clientWidth: width, clientHeight: height } = container;
    if (width === 0 || height === 0 || world.renderer.xr.isPresenting) return;
    world.camera.aspect = width / height;
    world.camera.fov = world.camera.aspect < 1 ? (cityView ? 54 : 49) : 38;
    world.camera.updateProjectionMatrix();
    world.renderer.setSize(width, height, false);
    void world.requestRender();
  };

  const resize = new ResizeObserver(fitScene);
  resize.observe(container);
  window.addEventListener('resize', fitScene);
  world.addCleanup(() => {
    resize.disconnect();
    window.removeEventListener('resize', fitScene);
  });
  fitScene();

  function setView(view: 'city' | 'cafe' | 'advanced') {
    cityView = view === 'city';
    cafe.visible = view === 'cafe';
    if (!world.renderer.xr.isPresenting) {
      world.player.position.set(0, 0, 0);
      if (cityView) {
        world.camera.position.set(8.2, 10.8, 12.8);
        world.camera.lookAt(0, 0.65, 0);
      } else {
        world.camera.position.set(6, 5.7, 8.7);
        if (view === 'cafe') world.camera.lookAt(0, 0.7, -0.3);
        else world.camera.lookAt(0, 0.65, 0);
      }
      fitScene();
    }
  }

  return { world, setView };
}
