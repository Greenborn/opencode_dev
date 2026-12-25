// Armazón de la demo: selector de escenarios, HUD, pantalla y controles. Cada escenario vive en escenarios/<id>.js.
import { crearMarco, WASD_Y_FLECHAS, BOTONES_GAMEPAD as G } from '@greenborn/controles-juego';
import { crearMedidor } from '@greenborn/mapa-tiles/bucle';
import { ESCENARIOS } from './escenarios/index.js';
import { crearHud } from './hud.js';

const $ = id => document.getElementById(id);
const raiz = document.documentElement;

// ---------- Escenario pedido ----------
const pedido = new URLSearchParams(location.search).get('escenario');
const elegido = ESCENARIOS.find(e => e.id === pedido) ?? ESCENARIOS[0];
for (const e of ESCENARIOS) $('escenario').add(new Option(e.titulo, e.id, false, e === elegido));
// Recargar al cambiar garantiza que un escenario no deje memoria ni estado para el siguiente.
$('escenario').addEventListener('change', e => location.assign(`?escenario=${e.target.value}`));
$('pTitulo').textContent = elegido.titulo;
$('pDescripcion').textContent = elegido.descripcion;
const { iniciar } = await elegido.cargar();
$('btnPanel').addEventListener('click', () => { $('panel').hidden = true; });

// ---------- Pantalla y controles ----------
const marco = crearMarco({
  contenedor: $('juego'),
  acciones: {
    mover: { tipo: 'vector', teclas: WASD_Y_FLECHAS, gamepad: 'izquierdo' },
    // Sensibilidad 1: el desplazamiento llega en píxeles, que es lo que usa la cámara del mapa.
    desplazar: { tipo: 'delta', mouse: true, tactil: true },
    zoom: { tipo: 'escala', mouse: true, tactil: true },
    saltar: { tipo: 'boton', teclas: ['Space'], gamepad: [G.A] },
  },
  mouse: { modo: 'arrastre', sensibilidad: 1 },
  // Mientras el escenario esté pendiente no hay nada que mover: sin joystick ni botones en pantalla.
  tactil: { ...(iniciar && elegido.tactil), sensibilidad: 1 },
  reanudarAlVolver: true,
});
const { controles, pantalla } = marco;
const lienzo = $('lienzo');
$('btnCompleta').hidden = !pantalla.soportaCompleta;
$('btnCompleta').addEventListener('click', () => pantalla.alternarCompleta());
pantalla.on('completa', ({ completa }) => { $('btnCompleta').textContent = completa ? 'Salir' : 'Completa'; });
$('btnHud').addEventListener('click', e => {
  $('hud').hidden = !$('hud').hidden;
  e.currentTarget.setAttribute('aria-expanded', String(!$('hud').hidden));
});

// ---------- Escenario ----------
let escenario = null;
function informar(estado, texto) {
  raiz.dataset.estado = estado;
  $('pEstado').textContent = texto;
  $('panel').hidden = false;
}
if (iniciar === null) {
  informar('pendiente', `Pendiente de implementar. Depende de las tareas ${elegido.tareas.join(', ')} de PLAN_MAPA_TILES.md. El mapa todavía no se dibuja.`);
} else {
  try {
    escenario = await iniciar({ lienzo, marco, controles, pantalla, contenedor: $('juego') });
    informar('listo', elegido.ayuda);
  } catch (e) {
    console.error('[demo]', e);
    informar('error', e.message);
  }
}

// ---------- Bucle ----------
const medidorCuadro = crearMedidor(), medidorCpu = crearMedidor();
const hud = crearHud({ medidorCuadro, medidorCpu, pantalla, controles });
let anterior = performance.now();
requestAnimationFrame(function cuadro(ahora) {
  requestAnimationFrame(cuadro);
  // Al volver de una pestaña oculta el salto no es un cuadro lento.
  const dt = Math.min(0.1, Math.max(0, (ahora - anterior) / 1000));
  if (ahora - anterior < 1000) medidorCuadro.registrar(ahora - anterior);
  anterior = ahora;
  controles.actualizar(dt);
  if (escenario) {
    const t = performance.now();
    escenario.actualizar(marco.pausado ? 0 : dt);
    escenario.dibujar(ahora);
    medidorCpu.registrar(performance.now() - t);
  }
  hud.actualizar(ahora, escenario ? escenario.metricas() : null);
});

// Solo para inspeccionar la demo desde la consola y desde las pruebas de navegador.
window.demo = { marco, medidorCuadro, medidorCpu, get escenario() { return escenario; } };
