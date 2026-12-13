// Utilidades puras y registro de errores.

export const limitar = (v, min, max) => Math.max(min, Math.min(max, v));

/** Emisor de eventos mínimo. `on` devuelve la función para desuscribirse. */
export function crearEmisor() {
  const oyentes = new Map();
  return {
    on(evento, fn) {
      if (typeof fn !== 'function') throw new TypeError(`on("${evento}"): falta la función`);
      if (!oyentes.has(evento)) oyentes.set(evento, new Set());
      oyentes.get(evento).add(fn);
      return () => oyentes.get(evento).delete(fn);
    },
    emitir(evento, datos) {
      const set = oyentes.get(evento);
      if (set) for (const fn of [...set]) fn(datos);
    },
    limpiar() { oyentes.clear(); },
  };
}

/** Junta listeners del DOM para quitarlos todos juntos. */
export function crearEscuchas() {
  const quitar = [];
  return {
    en(destino, evento, fn, opciones) {
      destino.addEventListener(evento, fn, opciones);
      quitar.push(() => destino.removeEventListener(evento, fn, opciones));
    },
    quitarTodas() { quitar.splice(0).forEach(q => q()); },
  };
}

/** Registra un error que no corta el juego (API no soportada o denegada por el navegador). */
export function registrar(contexto, error) {
  console.log(`[controles-juego] ${contexto}:`, error);
}

/**
 * Zona muerta radial: por debajo de `zm` da 0 y de ahí al borde va de 0 a 1 sin salto.
 * La salida nunca supera módulo 1. `m` es el módulo resultante.
 */
export function zonaMuerta(x, y, zm) {
  const m = Math.hypot(x, y);
  if (!Number.isFinite(m) || m <= zm) return { x: 0, y: 0, m: 0 };
  const k = (Math.min(1, m) - zm) / (1 - zm);
  return { x: (x / m) * k, y: (y / m) * k, m: k };
}

/** ¿El elemento es un campo donde se escribe? */
export function esEditable(el) {
  return !!(el && el.closest && el.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'));
}
