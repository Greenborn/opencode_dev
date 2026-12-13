// Gamepad con mapeo estándar. La API no tiene eventos de botones: se consulta una vez por cuadro.
import { registrar, zonaMuerta } from '../util.js';

const STICKS = { izquierdo: [0, 1], derecho: [2, 3] };
const CRUCETA = { arriba: 12, abajo: 13, izquierda: 14, derecha: 15 };
export const BOTONES_GAMEPAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, ATRAS: 8, INICIO: 9 };

/** Lee un gamepad y devuelve { vectores, deltas, botones, uso }. Puro. */
export function leerGamepad(pad, acciones, { zonaMuerta: zm, sensibilidad, dt }) {
  const apretado = i => { const b = pad.buttons[i]; return !!b && (b.pressed || b.value > 0.5); };
  const stick = nombre => {
    const ejes = STICKS[nombre];
    if (!ejes) throw new Error(`Stick desconocido: "${nombre}"`);
    return zonaMuerta(pad.axes[ejes[0]] ?? 0, pad.axes[ejes[1]] ?? 0, zm);
  };
  const r = { vectores: {}, deltas: {}, botones: {}, uso: false };
  for (const [accion, def] of Object.entries(acciones)) {
    if (def.gamepad === undefined) continue;
    if (def.tipo === 'vector') {
      let { x, y } = stick(def.gamepad);
      if (def.gamepad === 'izquierdo') {
        x += apretado(CRUCETA.derecha) - apretado(CRUCETA.izquierda);
        y += apretado(CRUCETA.abajo) - apretado(CRUCETA.arriba);
      }
      r.vectores[accion] = { x, y };
      if (x || y) r.uso = true;
    } else if (def.tipo === 'delta') {
      const { x, y } = stick(def.gamepad);
      // La velocidad de giro va por segundo, para que no dependa de los cuadros por segundo.
      r.deltas[accion] = { x: x * sensibilidad * dt, y: y * sensibilidad * dt };
      if (x || y) r.uso = true;
    } else if (def.tipo === 'boton') {
      r.botones[accion] = def.gamepad.some(apretado);
      if (r.botones[accion]) r.uso = true;
    }
  }
  return r;
}

export function crearGamepad({ acciones, entrada, opciones, habilitado, alUsar }) {
  const { zonaMuerta: zm = 0.18, sensibilidad = 2.6 } = opciones;
  // Lo que estaba apretado al soltar todo no vuelve a contar hasta que se suelte de verdad.
  const retenidos = new Set();
  let retener = false;
  let disponible = typeof navigator.getGamepads === 'function';

  return {
    actualizar(dt) {
      if (!disponible) return;
      let pads;
      try { pads = navigator.getGamepads(); } catch (e) {
        // Una política de permisos (iframe) puede bloquearla: no se vuelve a intentar.
        registrar('gamepad no disponible', e);
        disponible = false;
        return;
      }
      const pad = [...pads].find(p => p && p.connected && p.mapping === 'standard');
      // Sin gamepad se lee uno en reposo: si se desconectó con algo apretado, se suelta.
      const r = leerGamepad(pad ?? { axes: [], buttons: [] }, acciones, { zonaMuerta: zm, sensibilidad, dt });
      if (r.uso) alUsar();
      for (const [a, b] of Object.entries(r.botones)) {
        if (!b) retenidos.delete(a);
        else if (retener) retenidos.add(a);
        entrada.fijarBoton('gamepad', a, b && !retenidos.has(a) && habilitado(a));
      }
      retener = false;
      if (!habilitado()) return;
      for (const [a, v] of Object.entries(r.vectores)) entrada.fijarVector('gamepad', a, v.x, v.y);
      for (const [a, d] of Object.entries(r.deltas)) entrada.sumarDelta(a, d.x, d.y);
    },
    soltarTodo() { retener = true; },
  };
}
