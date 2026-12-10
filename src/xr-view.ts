import type { World } from '@iwsdk/core';

export async function installQuestEmulator() {
  if (!import.meta.env.DEV || new URLSearchParams(location.search).get('emulateXR') !== 'quest3') return;
  const { XRDevice, metaQuest3 } = await import('iwer');
  const device = new XRDevice(metaQuest3);
  device.installRuntime({ forceInstall: true });
  Object.assign(window, { supaspireEmulator: device });
}

export function mountXRView(world: World, panel: HTMLElement, onExit: () => void) {
  const button = panel.querySelector<HTMLButtonElement>('#enter-xr')!;
  const status = panel.querySelector<HTMLElement>('#xr-status')!;
  const manager = world.renderer.xr;

  const start = () => {
    world.player.position.set(0, 0, 2.52);
    world.player.updateMatrixWorld(true);
    world.renderMode = 'continuous';
    panel.dataset.state = 'presenting';
    button.textContent = 'Salir de VR';
    button.disabled = false;
    status.textContent = 'Muévete y mira alrededor para explorar la mesa.';
  };
  const end = () => {
    panel.dataset.state = 'ready';
    button.disabled = false;
    button.textContent = 'Ver Café Connect en VR';
    status.textContent = '';
    world.renderMode = 'on-demand';
    window.requestAnimationFrame(onExit);
  };
  manager.addEventListener('sessionstart', start);
  manager.addEventListener('sessionend', end);
  world.addCleanup(() => {
    manager.removeEventListener('sessionstart', start);
    manager.removeEventListener('sessionend', end);
  });

  void navigator.xr?.isSessionSupported('immersive-vr').then((supported) => {
    if (supported) {
      panel.hidden = false;
      panel.dataset.state = 'ready';
    }
  }).catch(() => { /* Desktop remains available. */ });

  button.addEventListener('click', () => {
    if (manager.isPresenting) {
      void manager.getSession()?.end().catch(() => { status.textContent = 'Usa el menú del visor para salir.'; });
      return;
    }
    if (world.sessionRequestPending) return;
    button.disabled = true;
    status.textContent = 'Conectando con el visor…';
    world.launchXR();
    const check = () => {
      if (world.sessionRequestPending) {
        window.setTimeout(check, 200);
      } else if (!manager.isPresenting) {
        button.disabled = false;
        status.textContent = 'El visor no inició la sesión. Puedes reintentar.';
      }
    };
    window.setTimeout(check, 200);
  });
}
