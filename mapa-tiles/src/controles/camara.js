// Aplica a la cámara las acciones de controles-juego: arrastre, zoom con foco e inercia.
// Contrato en PLAN_MAPA_TILES.md, tarea T21.
import { ErrorMapaTiles } from '../nucleo/errores.js';

/** Muestras de movimiento con las que se estima la velocidad. */
const MUESTRAS = 4;
/**
 * Segundos sin desplazamiento para dar por terminado el arrastre. No alcanza con un cuadro: en pantallas de
 * 120 Hz o más hay cuadros sin eventos de puntero en medio del gesto.
 */
const PAUSA_FIN = 0.03;

// Posiciones de `datos`: MUESTRAS ternas (dx, dy, dt) y el tiempo quieto desde la última muestra.
const QUIETO = MUESTRAS * 3;

function invalida(mensaje) {
  return new ErrorMapaTiles('OPCION_INVALIDA', mensaje);
}

/**
 * Pan, zoom con foco e inercia a partir de acciones de controles-juego.
 *
 * Orden en cada cuadro: `controles.actualizar(dt)`, `puente.actualizar(dt)`, `camara.actualizar(dt)`. Llamarlo también
 * en pausa: así descarta el arrastre a medias y cancela la inercia en curso.
 *
 * La acción `desplazar` llega en píxeles CSS solo si controles-juego se configuró con `mouse.sensibilidad: 1` y
 * `tactil.sensibilidad: 1` (por defecto son radianes). El gamepad usa su propia `sensibilidad`, en unidades por segundo.
 *
 * controles-juego no informa si el dedo o el botón siguen apoyados: el arrastre se da por terminado tras 30 ms sin
 * desplazamiento, así que frenar en seco sin soltar también lanza la inercia.
 *
 * El zoom usa `controles.foco(zoom)` → `{ x, y }` en px del contenedor si existe y devuelve un punto (el lienzo tiene
 * que ocupar el contenedor); si no, el centro de la vista.
 *
 * @param {Object} opciones
 * @param {Object} opciones.controles  de crearControles o crearMarco
 * @param {Object} opciones.camara
 * @param {string} opciones.desplazar  acción de tipo delta, con sensibilidad 1 (píxeles)
 * @param {string} opciones.zoom  acción de tipo escala
 * @param {boolean} [opciones.inercia]
 * @returns {{actualizar:(dt:number)=>void, destruir:()=>void}} `dt` en segundos
 */
export function conectarCamara({ controles, camara, desplazar, zoom, inercia = true }) {
  if (!controles) throw invalida('conectarCamara: falta "controles"');
  if (!camara) throw invalida('conectarCamara: falta "camara"');
  if (typeof desplazar !== 'string' || desplazar === '') throw invalida('conectarCamara: falta "desplazar" (acción delta)');
  if (typeof zoom !== 'string' || zoom === '') throw invalida('conectarCamara: falta "zoom" (acción escala)');

  const datos = new Float64Array(MUESTRAS * 3 + 1);
  let cantidad = 0;
  let siguiente = 0;
  let conectado = true;

  function descartar() {
    cantidad = 0;
    siguiente = 0;
    datos[QUIETO] = 0;
  }

  function anotar(dx, dy, dt) {
    const base = siguiente * 3;
    datos[base] = dx;
    datos[base + 1] = dy;
    // El intervalo cuenta desde la muestra anterior, incluidos los cuadros sin eventos.
    datos[base + 2] = dt + datos[QUIETO];
    datos[QUIETO] = 0;
    siguiente = (siguiente + 1) % MUESTRAS;
    if (cantidad < MUESTRAS) cantidad++;
  }

  function lanzar() {
    let dx = 0, dy = 0, tiempo = 0;
    // Con menos de MUESTRAS anotadas, las válidas son las primeras; con el anillo lleno, todas.
    for (let i = 0; i < cantidad; i++) {
      dx += datos[i * 3];
      dy += datos[i * 3 + 1];
      tiempo += datos[i * 3 + 2];
    }
    if (tiempo > 0) camara.impulsar(dx / tiempo, dy / tiempo);
    descartar();
  }

  return {
    actualizar(dt) {
      if (!conectado) return;
      if (!(dt >= 0 && dt < Infinity)) throw invalida(`conectarCamara: dt debe ser un número de segundos mayor o igual a 0: ${dt}`);
      // Controles deshabilitados (pausa): no queda arrastre ni inercia pendiente.
      if (controles.habilitado === false) {
        descartar();
        camara.impulsar(0, 0);
        return;
      }

      const delta = controles.delta(desplazar);
      // `mover` cancela la inercia: solo se llama si hubo desplazamiento.
      if (delta.x !== 0 || delta.y !== 0) {
        camara.mover(delta.x, delta.y);
        if (inercia) anotar(delta.x, delta.y, dt);
      } else if (cantidad > 0) {
        datos[QUIETO] += dt;
        if (datos[QUIETO] >= PAUSA_FIN) lanzar();
      }

      const factor = controles.escala(zoom);
      if (factor !== 1) {
        const foco = controles.foco?.(zoom);
        if (foco) camara.zoomEn(factor, foco.x, foco.y);
        else camara.zoomEn(factor, camara.ancho / 2, camara.alto / 2);
        // Un zoom corta el gesto: no se arrastra la velocidad anterior.
        descartar();
      }
    },

    destruir() {
      conectado = false;
      descartar();
    },
  };
}
