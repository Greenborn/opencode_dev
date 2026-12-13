// Estado de las acciones del juego, sin DOM. Las fuentes (teclado, mouse, táctil, gamepad) escriben
// acá y el juego lee acciones por nombre, sin saber de qué dispositivo vienen.
//
// Tipos de acción:
//   vector  dirección con módulo <= 1, en ejes de pantalla (x derecha, y abajo)
//   boton   activo / recién presionado / recién soltado
//   delta   desplazamiento acumulado desde el cuadro anterior (mirar), en radianes
//   escala  factor multiplicativo acumulado desde el cuadro anterior (zoom); 1 = sin cambio

export const TIPOS = ['vector', 'boton', 'delta', 'escala'];

export function crearEntrada(acciones) {
  if (!acciones || typeof acciones !== 'object') throw new TypeError('crearEntrada: falta "acciones"');
  const estado = new Map();
  for (const [nombre, def] of Object.entries(acciones)) {
    if (!def || !TIPOS.includes(def.tipo)) {
      throw new TypeError(`Acción "${nombre}": tipo inválido (${def && def.tipo}). Válidos: ${TIPOS.join(', ')}`);
    }
    estado.set(nombre, nuevoEstado(def.tipo));
  }

  function de(nombre, tipo) {
    const e = estado.get(nombre);
    if (!e) throw new Error(`Acción desconocida: "${nombre}"`);
    if (e.tipo !== tipo) throw new Error(`La acción "${nombre}" es de tipo ${e.tipo}, no ${tipo}`);
    return e;
  }

  return {
    // ---------- Escritura (fuentes) ----------
    fijarVector(fuente, nombre, x, y) {
      const e = de(nombre, 'vector');
      if (x === 0 && y === 0) e.fuentes.delete(fuente);
      else e.fuentes.set(fuente, { x, y });
    },
    fijarBoton(fuente, nombre, activo) {
      const e = de(nombre, 'boton');
      if (!activo) { e.fuentes.delete(fuente); return; }
      if (e.fuentes.has(fuente)) return;
      // Se cuenta aparte: un toque que empieza y termina entre dos cuadros no se pierde.
      if (e.fuentes.size === 0) e.pulsado = true;
      e.fuentes.add(fuente);
    },
    sumarDelta(nombre, x, y) {
      const e = de(nombre, 'delta');
      e.acX += x; e.acY += y;
    },
    multiplicarEscala(nombre, factor) {
      if (!(factor > 0) || !Number.isFinite(factor)) return;
      de(nombre, 'escala').ac *= factor;
    },

    /** Cierra el cuadro: lo acumulado pasa a ser lo que se lee hasta la próxima llamada. */
    actualizar() {
      for (const e of estado.values()) {
        if (e.tipo === 'vector') {
          let x = 0, y = 0;
          for (const v of e.fuentes.values()) { x += v.x; y += v.y; }
          const m = Math.hypot(x, y);
          if (m > 1) { x /= m; y /= m; }
          e.x = x; e.y = y;
        } else if (e.tipo === 'boton') {
          const antes = e.activo;
          e.activo = e.fuentes.size > 0 || e.pulsado;
          e.presionado = e.pulsado;
          e.soltado = antes && !e.activo;
          e.pulsado = false;
        } else if (e.tipo === 'delta') {
          e.x = e.acX; e.y = e.acY; e.acX = 0; e.acY = 0;
        } else {
          e.valor = e.ac; e.ac = 1;
        }
      }
    },
    /** Suelta todo (pausa, pérdida de foco) para que no quede nada pegado. */
    soltarTodo() {
      for (const [nombre, e] of estado) estado.set(nombre, nuevoEstado(e.tipo));
    },

    // ---------- Lectura (juego) ----------
    vector(nombre) { const e = de(nombre, 'vector'); return { x: e.x, y: e.y }; },
    delta(nombre) { const e = de(nombre, 'delta'); return { x: e.x, y: e.y }; },
    escala(nombre) { return de(nombre, 'escala').valor; },
    activo(nombre) { return de(nombre, 'boton').activo; },
    presionado(nombre) { return de(nombre, 'boton').presionado; },
    soltado(nombre) { return de(nombre, 'boton').soltado; },
  };
}

function nuevoEstado(tipo) {
  if (tipo === 'vector') return { tipo, fuentes: new Map(), x: 0, y: 0 };
  if (tipo === 'boton') return { tipo, fuentes: new Set(), pulsado: false, activo: false, presionado: false, soltado: false };
  if (tipo === 'delta') return { tipo, acX: 0, acY: 0, x: 0, y: 0 };
  return { tipo, ac: 1, valor: 1 };
}
