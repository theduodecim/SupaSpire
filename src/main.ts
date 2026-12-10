import './style.css';
import { createScene } from './scene';

const container = document.querySelector<HTMLElement>('#scene')!;
const status = document.querySelector<HTMLElement>('#scene-status')!;

createScene(container).then(() => {
  status.dataset.state = 'ready';
  status.textContent = 'Escena 3D lista.';
}).catch((error: unknown) => {
  console.error('No se pudo iniciar la escena 3D', error);
  status.dataset.state = 'error';
  status.textContent = 'No se pudo iniciar la escena 3D. Comprueba que tu navegador admite WebGL 2 y recarga la página.';
});
