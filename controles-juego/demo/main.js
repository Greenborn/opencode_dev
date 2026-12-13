// Demo: el mismo juego (juntar monedas) en three.js y en Phaser, con una sola definición de controles.
import { crearMarco, WASD_Y_FLECHAS, BOTONES_GAMEPAD as G } from '@greenborn/controles-juego';

const $ = id => document.getElementById(id);
const pedido = new URLSearchParams(location.search).get('motor');
const motor = pedido === 'phaser' ? 'phaser' : 'three';
document.querySelector(`[data-motor="${motor}"]`).setAttribute('aria-current', 'page');

const marco = crearMarco({
  contenedor: $('juego'),
  pantalla: { orientacion: 'libre' },
  acciones: {
    mover: { tipo: 'vector', teclas: WASD_Y_FLECHAS, gamepad: 'izquierdo' },
    mirar: { tipo: 'delta', mouse: true, tactil: true, gamepad: 'derecho' },
    zoom: { tipo: 'escala', mouse: true, tactil: true },
    correr: { tipo: 'boton', teclas: ['ShiftLeft', 'ShiftRight'], gamepad: [G.LB, G.RT] },
    saltar: { tipo: 'boton', teclas: ['Space'], gamepad: [G.A] },
    pausa: { tipo: 'boton', teclas: ['KeyP', 'Escape'], gamepad: [G.INICIO], enPausa: true },
  },
  mouse: { modo: 'arrastre' },
  tactil: {
    joysticks: [{ accion: 'mover', lado: 'izquierda', accionTope: 'correr' }],
    botones: [
      { accion: 'saltar', texto: 'Saltar', tamano: 84, posicion: { derecha: 24, abajo: 28 } },
      { accion: 'correr', texto: 'Correr', tamano: 72, posicion: { derecha: 120, abajo: 24 } },
    ],
  },
});
const { controles, pantalla } = marco;

// ---------- Interfaz ----------
const AYUDA = {
  three: {
    escritorio: 'WASD o flechas: mover · Shift: correr · Espacio: saltar · Arrastrar: girar la cámara · Rueda: zoom',
    gamepad: 'Stick izquierdo: mover · Derecho: cámara · A: saltar · RT: correr · Start: pausa',
  },
  phaser: {
    escritorio: 'WASD o flechas: mover · Shift: correr · Espacio: saltar · Clic: ir a un punto · Rueda: zoom',
    gamepad: 'Stick izquierdo: mover · A: saltar · RT: correr · Start: pausa',
  },
};
const pintarAyuda = () => { $('ayuda').textContent = AYUDA[motor][controles.dispositivo] ?? ''; };
controles.on('dispositivo', pintarAyuda);
pintarAyuda();

marco.on('pausa', ({ motivos }) => {
  const abierto = motivos.includes('manual');
  $('menu').hidden = !abierto;
  if (abierto) $('btnReanudar').focus();
  else document.activeElement?.blur();
});
$('btnPausa').addEventListener('click', e => { e.currentTarget.blur(); marco.pausar(); });
$('btnReanudar').addEventListener('click', () => marco.reanudar());
$('btnCompleta').hidden = !pantalla.soportaCompleta;
$('btnCompleta').addEventListener('click', () => pantalla.alternarCompleta());
pantalla.on('completa', ({ completa }) => { $('btnCompleta').textContent = completa ? 'Salir de pantalla completa' : 'Pantalla completa'; });
$('optMostrar').addEventListener('change', e => controles.fijarMostrarTactil(e.target.value));
$('optJoystick').addEventListener('change', e => controles.fijarModoJoystick(e.target.value));

let puntos = 0;
const api = {
  marco,
  contenedor: $('juego'),
  sumarPunto() { $('puntos').textContent = ++puntos; },
  /** Una vez por cuadro, después de controles.actualizar(). */
  cuadro() {
    if (controles.presionado('pausa')) marco.alternarPausa();
    const m = controles.vector('mover');
    const { ancho, alto, dpr } = pantalla.medidas;
    $('eDispositivo').textContent = controles.dispositivo;
    $('eMover').textContent = `${m.x.toFixed(2)}, ${m.y.toFixed(2)}`;
    $('eBotones').textContent = ['correr', 'saltar'].filter(a => controles.activo(a)).join(' + ') || 'ninguno';
    $('ePantalla').textContent = `${ancho} x ${alto} (x${dpr.toFixed(1)})`;
  },
};

const { iniciar } = motor === 'phaser' ? await import('./juego-phaser.js') : await import('./juego-three.js');
// Solo para inspeccionar la demo desde la consola.
window.demo = { marco, juego: iniciar(api) };
