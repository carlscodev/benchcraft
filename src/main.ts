import './ui/styles.css';
import { Game } from './app/Game';

const canvas = document.getElementById('scene');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Canvas no encontrado');

const game = new Game(canvas);
game.init().catch((error: unknown) => {
  console.error('[benchcraft] error durante el arranque', error);
  const line = document.querySelector('.boot__line');
  if (line) line.textContent = 'No se pudo iniciar el taller. Revisa la consola del navegador.';
});
