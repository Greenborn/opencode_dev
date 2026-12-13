// Une las fuentes de entrada con el estado de acciones y decide qué dispositivo está en uso.
import { crearEntrada } from './entrada.js';
import { crearEmisor, crearEscuchas } from './util.js';
import { crearTeclado } from './fuentes/teclado.js';
import { crearMouse } from './fuentes/mouse.js';
import { crearGamepad } from './fuentes/gamepad.js';
import { crearTactil, MODOS_MOSTRAR } from './fuentes/tactil.js';
import { esTactil } from './pantalla.js';
import { instalarEstilos } from './estilos.js';

export function crearControles({ contenedor, acciones, tactil = {}, mouse = {}, gamepad = {} }) {
  if (!(contenedor instanceof HTMLElement)) throw new TypeError('crearControles: "contenedor" tiene que ser un elemento del DOM');
  const entrada = crearEntrada(acciones);
  const emisor = crearEmisor();
  const escuchas = crearEscuchas();
  let mostrar = tactil.mostrar ?? 'auto';
  if (!MODOS_MOSTRAR.includes(mostrar)) throw new Error(`tactil.mostrar inválido: "${mostrar}"`);
  let activo = true;
  let dispositivo = esTactil() ? 'tactil' : 'escritorio';

  instalarEstilos();
  contenedor.classList.add('cj-contenedor');

  const base = {
    acciones, entrada, contenedor,
    emitir: emisor.emitir,
    // Sin acción: ¿están activos los controles? Con acción: en pausa solo pasan las marcadas con enPausa.
    habilitado: accion => activo || (accion !== undefined && !!acciones[accion].enPausa),
  };
  const usar = d => () => {
    if (d === dispositivo) return;
    dispositivo = d;
    fuentes.tactil.pintar();
    emisor.emitir('dispositivo', { dispositivo });
  };
  const fuentes = {
    teclado: crearTeclado({ ...base, alUsar: usar('escritorio') }),
    // Táctil antes que mouse: asigna el dedo o el puntero antes de que el mouse lo mire.
    tactil: crearTactil({
      ...base, opciones: tactil, alUsar: usar('tactil'),
      visible: () => mostrar === 'siempre' || (mostrar === 'auto' && dispositivo === 'tactil'),
    }),
    mouse: crearMouse({ ...base, opciones: mouse, alUsar: usar('escritorio') }),
    gamepad: crearGamepad({ ...base, opciones: gamepad, alUsar: usar('gamepad') }),
  };
  fuentes.tactil.pintar();

  function soltarTodo() {
    fuentes.teclado.soltarTodo();
    fuentes.mouse.soltarTodo();
    fuentes.tactil.soltarTodo();
    fuentes.gamepad.soltarTodo();
    entrada.soltarTodo();
  }
  escuchas.en(window, 'blur', soltarTodo);
  escuchas.en(document, 'visibilitychange', () => { if (document.hidden) soltarTodo(); });

  return {
    /** Una vez por cuadro, antes de leer. `dt` en segundos. */
    actualizar(dt) {
      if (!Number.isFinite(dt)) throw new TypeError('controles.actualizar: falta dt (segundos)');
      fuentes.gamepad.actualizar(dt);
      entrada.actualizar();
    },
    vector: entrada.vector,
    delta: entrada.delta,
    escala: entrada.escala,
    activo: entrada.activo,
    presionado: entrada.presionado,
    soltado: entrada.soltado,
    /** Eventos: 'dispositivo' { dispositivo }, 'toque' { x, y }, 'bloqueo' { bloqueado }. */
    on: emisor.on,
    get dispositivo() { return dispositivo; },
    get habilitado() { return activo; },
    habilitar(si) {
      if (si === activo) return;
      activo = si;
      soltarTodo();
      fuentes.tactil.pintar();
    },
    soltarTodo,
    fijarMostrarTactil(modo) {
      if (!MODOS_MOSTRAR.includes(modo)) throw new Error(`modo inválido: "${modo}"`);
      mostrar = modo;
      fuentes.tactil.pintar();
    },
    fijarModoJoystick: fuentes.tactil.fijarModoJoystick,
    fijarVibracion: fuentes.tactil.fijarVibracion,
    capturarMouse: fuentes.mouse.pedirBloqueo,
    liberarMouse: fuentes.mouse.liberar,
    destruir() {
      escuchas.quitarTodas();
      fuentes.teclado.destruir();
      fuentes.mouse.destruir();
      fuentes.tactil.destruir();
      emisor.limpiar();
      contenedor.classList.remove('cj-contenedor');
    },
  };
}
