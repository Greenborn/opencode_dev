// CSS de los controles en pantalla y de la capa de giro. Se inyecta una sola vez.
// Se personaliza con variables --cj-* definidas en el contenedor o más arriba.

const ID = 'cj-estilos';
const CSS = `
.cj-contenedor { position: relative; overflow: hidden; touch-action: none; overscroll-behavior: none;
  -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
.cj-tactil { position: absolute; inset: 0; z-index: var(--cj-z, 10); pointer-events: none; font-family: var(--cj-fuente, system-ui, sans-serif); }
.cj-tactil.cj-oculto { display: none; }
.cj-tactil.cj-pausado > :not(.cj-en-pausa) { display: none; }
.cj-joystick { position: absolute; width: calc(120px * var(--cj-escala, 1)); height: calc(120px * var(--cj-escala, 1));
  border-radius: 50%; pointer-events: auto; touch-action: none; opacity: var(--cj-opacidad, .55);
  background: var(--cj-fondo, rgba(20,24,32,.45)); box-shadow: inset 0 0 0 2px var(--cj-borde, rgba(255,255,255,.35)); }
.cj-joystick.cj-izquierda { left: calc(24px * var(--cj-escala, 1) + env(safe-area-inset-left, 0px)); }
.cj-joystick.cj-derecha { right: calc(24px * var(--cj-escala, 1) + env(safe-area-inset-right, 0px)); }
.cj-joystick { bottom: calc(24px * var(--cj-escala, 1) + env(safe-area-inset-bottom, 0px)); }
.cj-joystick.cj-activo { opacity: 1; }
.cj-joystick.cj-tope { box-shadow: inset 0 0 0 3px var(--cj-acento, #ffd166); }
.cj-perilla { position: absolute; left: 50%; top: 50%; width: 44%; height: 44%; margin: -22% 0 0 -22%; border-radius: 50%;
  background: var(--cj-acento, #ffd166); pointer-events: none; }
.cj-boton { position: absolute; display: flex; align-items: center; justify-content: center; padding: 0; border: 0;
  border-radius: 50%; pointer-events: auto; touch-action: none; font: 600 calc(13px * var(--cj-escala, 1))/1.1 inherit;
  font-family: inherit; color: var(--cj-texto, #fff); opacity: var(--cj-opacidad-boton, .85);
  background: var(--cj-fondo, rgba(20,24,32,.45)); box-shadow: inset 0 0 0 2px var(--cj-borde, rgba(255,255,255,.35)); }
.cj-boton.cj-activo { opacity: 1; background: var(--cj-acento, #ffd166); color: var(--cj-texto-activo, #14181f); }
.cj-girar { position: absolute; inset: 0; z-index: var(--cj-z-girar, 100); display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 12px; padding: 24px; text-align: center;
  font: 600 18px/1.4 var(--cj-fuente, system-ui, sans-serif); color: var(--cj-texto, #fff); background: var(--cj-fondo-girar, #14181f); }
.cj-girar[hidden] { display: none; }
.cj-girar::before { content: ''; width: 34px; height: 60px; border: 3px solid var(--cj-acento, #ffd166); border-radius: 8px;
  animation: cj-giro 1.8s ease-in-out infinite; }
@keyframes cj-giro { 0%, 20% { transform: rotate(0); } 60%, 100% { transform: rotate(90deg); } }
@media (prefers-reduced-motion: reduce) { .cj-girar::before { animation: none; } }
`;

export function instalarEstilos() {
  if (document.getElementById(ID)) return;
  const s = document.createElement('style');
  s.id = ID;
  s.textContent = CSS;
  // Primero en <head>: los estilos del juego, que vienen después, pueden pisar estos.
  document.head.prepend(s);
}
