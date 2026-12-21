// Geometría pura del lienzo de grafos (sin Vue ni DOM).

function num(valor, nombre) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    throw new Error(`${nombre} debe ser un número finito`);
  }
  return valor;
}

function punto(p, nombre) {
  if (p === null || typeof p !== 'object') throw new Error(`${nombre} es requerido`);
  num(p.x, `${nombre}.x`);
  num(p.y, `${nombre}.y`);
  return p;
}

function vistaValida(v) {
  if (v === null || typeof v !== 'object') throw new Error('vista es requerida');
  num(v.x, 'vista.x');
  num(v.y, 'vista.y');
  if (num(v.k, 'vista.k') <= 0) throw new Error('vista.k debe ser > 0');
  return v;
}

function requerirConfig(config) {
  if (config === null || typeof config !== 'object') throw new Error('config es requerida');
  for (const c of ['ancho', 'altoCabecera', 'altoFila', 'radioPuerto']) num(config[c], `config.${c}`);
  return config;
}

// ---------- I-01 Vista ----------
export function crearVista({ x = 0, y = 0, k = 1 } = {}) {
  return vistaValida({ x, y, k });
}

export function pantallaAMundo(p, v) {
  punto(p, 'p');
  vistaValida(v);
  return { x: (p.x - v.x) / v.k, y: (p.y - v.y) / v.k };
}

export function mundoAPantalla(p, v) {
  punto(p, 'p');
  vistaValida(v);
  return { x: p.x * v.k + v.x, y: p.y * v.k + v.y };
}

export function zoomEnPunto(vista, pto, factor, limites) {
  vistaValida(vista);
  punto(pto, 'punto');
  if (num(factor, 'factor') <= 0) throw new Error('factor debe ser > 0');
  if (limites === null || typeof limites !== 'object') throw new Error('limites {min,max} es requerido');
  const { min, max } = limites;
  num(min, 'min');
  num(max, 'max');
  if (min <= 0 || max < min) throw new Error('límites de zoom inválidos');
  const k = Math.min(max, Math.max(min, vista.k * factor));
  const m = pantallaAMundo(pto, vista);
  return { x: pto.x - m.x * k, y: pto.y - m.y * k, k };
}

export function panear(vista, dx, dy) {
  vistaValida(vista);
  num(dx, 'dx');
  num(dy, 'dy');
  return { x: vista.x + dx, y: vista.y + dy, k: vista.k };
}

// ---------- I-02 Nodos y puertos ----------
const ALTO_MINIMO = 60;

export function configPorDefecto() {
  return { ancho: 200, altoCabecera: 32, altoFila: 24, radioPuerto: 6 };
}

export function dimensionesDeNodo(nodo, config) {
  if (!nodo) throw new Error('nodo es requerido');
  requerirConfig(config);
  const filas = Math.max(nodo.entradas.length, nodo.salidas.length);
  const calculado = Math.max(ALTO_MINIMO, config.altoCabecera + filas * config.altoFila);
  // Alto mínimo opcional declarado por el consumidor en datos.ui.alto.
  const altoUi = nodo.datos?.ui?.alto;
  if (altoUi === undefined) return { ancho: config.ancho, alto: calculado };
  if (typeof altoUi !== 'number' || !Number.isFinite(altoUi) || altoUi <= 0) {
    throw new Error('datos.ui.alto debe ser un número finito positivo');
  }
  return { ancho: config.ancho, alto: Math.max(calculado, altoUi) };
}

export function posicionPuerto(nodo, lado, indice, config) {
  if (lado !== 'entrada' && lado !== 'salida') throw new Error("lado debe ser 'entrada' o 'salida'");
  const lista = lado === 'entrada' ? nodo.entradas : nodo.salidas;
  if (!Number.isInteger(indice) || indice < 0 || indice >= lista.length) {
    throw new Error('índice de puerto fuera de rango');
  }
  const { ancho, alto } = dimensionesDeNodo(nodo, config);
  const util = alto - config.altoCabecera;
  const y = nodo.y + config.altoCabecera + (indice + 0.5) * (util / lista.length);
  return { x: lado === 'entrada' ? nodo.x : nodo.x + ancho, y };
}

export function buscarPuerto(nodo, lado, idPuerto, config) {
  if (lado !== 'entrada' && lado !== 'salida') throw new Error("lado debe ser 'entrada' o 'salida'");
  const lista = lado === 'entrada' ? nodo.entradas : nodo.salidas;
  const i = lista.findIndex((p) => p.id === idPuerto);
  if (i < 0) throw new Error(`No existe el puerto ${idPuerto} en el nodo ${nodo.id}`);
  return posicionPuerto(nodo, lado, i, config);
}

// ---------- I-03 Bézier ----------
function controles(p0, p1, opciones) {
  punto(p0, 'p0');
  punto(p1, 'p1');
  const { tension = 0.5, minimo = 40 } = opciones === undefined ? {} : opciones;
  num(tension, 'tension');
  num(minimo, 'minimo');
  const off = Math.max(minimo, Math.abs(p1.x - p0.x) * tension);
  return { c1: { x: p0.x + off, y: p0.y }, c2: { x: p1.x - off, y: p1.y } };
}

export function trazoBezier(p0, p1, opciones) {
  const { c1, c2 } = controles(p0, p1, opciones);
  return `M ${p0.x} ${p0.y} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${p1.x} ${p1.y}`;
}

export function puntoEnBezier(p0, p1, t, opciones) {
  num(t, 't');
  const { c1, c2 } = controles(p0, p1, opciones);
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return {
    x: a * p0.x + b * c1.x + c * c2.x + d * p1.x,
    y: a * p0.y + b * c1.y + c * c2.y + d * p1.y,
  };
}

export function puntoMedioBezier(p0, p1, opciones) {
  return puntoEnBezier(p0, p1, 0.5, opciones);
}

// ---------- I-04 Hit-testing ----------
function rectValido(r, nombre) {
  if (r === null || typeof r !== 'object') throw new Error(`${nombre} es requerido`);
  for (const c of ['x', 'y', 'ancho', 'alto']) num(r[c], `${nombre}.${c}`);
  return r;
}

export function puntoEnRect(p, rect) {
  punto(p, 'p');
  rectValido(rect, 'rect');
  return p.x >= rect.x && p.x <= rect.x + rect.ancho && p.y >= rect.y && p.y <= rect.y + rect.alto;
}

export function rectsIntersectan(a, b) {
  rectValido(a, 'a');
  rectValido(b, 'b');
  return a.x <= b.x + b.ancho && b.x <= a.x + a.ancho && a.y <= b.y + b.alto && b.y <= a.y + a.alto;
}

export function normalizarRect(p0, p1) {
  punto(p0, 'p0');
  punto(p1, 'p1');
  return {
    x: Math.min(p0.x, p1.x),
    y: Math.min(p0.y, p1.y),
    ancho: Math.abs(p1.x - p0.x),
    alto: Math.abs(p1.y - p0.y),
  };
}

function rectDeNodo(nodo, config) {
  const { ancho, alto } = dimensionesDeNodo(nodo, config);
  return { x: nodo.x, y: nodo.y, ancho, alto };
}

export function nodoEnPunto(nodos, pto, config) {
  punto(pto, 'punto');
  for (let i = nodos.length - 1; i >= 0; i--) {
    if (puntoEnRect(pto, rectDeNodo(nodos[i], config))) return nodos[i];
  }
  return null;
}

export function puertoEnPunto(nodos, pto, config, opciones) {
  punto(pto, 'punto');
  const { radio = 10 } = opciones === undefined ? {} : opciones;
  num(radio, 'radio');
  for (let i = nodos.length - 1; i >= 0; i--) {
    const nodo = nodos[i];
    for (const lado of ['entrada', 'salida']) {
      const lista = lado === 'entrada' ? nodo.entradas : nodo.salidas;
      for (let j = 0; j < lista.length; j++) {
        const pos = posicionPuerto(nodo, lado, j, config);
        if (Math.hypot(pos.x - pto.x, pos.y - pto.y) <= radio) {
          return { nodo, lado, puerto: lista[j] };
        }
      }
    }
  }
  return null;
}

export function nodosEnRect(nodos, rect, config) {
  rectValido(rect, 'rect');
  return nodos.filter((n) => rectsIntersectan(rect, rectDeNodo(n, config))).map((n) => n.id);
}

function distPuntoSegmento(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  let t = l2 === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function distanciaPuntoBezier(p0, p1, pto, opciones, muestras = 24) {
  punto(pto, 'punto');
  if (!Number.isInteger(muestras) || muestras < 1) throw new Error('muestras debe ser entero >= 1');
  let prev = puntoEnBezier(p0, p1, 0, opciones);
  let min = Infinity;
  for (let i = 1; i <= muestras; i++) {
    const cur = puntoEnBezier(p0, p1, i / muestras, opciones);
    min = Math.min(min, distPuntoSegmento(pto, prev, cur));
    prev = cur;
  }
  return min;
}

export function conexionEnPunto(conexiones, resolverExtremos, pto, opciones) {
  if (typeof resolverExtremos !== 'function') throw new Error('resolverExtremos es requerido');
  punto(pto, 'punto');
  const { umbral = 6 } = opciones === undefined ? {} : opciones;
  num(umbral, 'umbral');
  let mejor = null;
  let mejorDist = Infinity;
  for (const c of conexiones) {
    const { p0, p1 } = resolverExtremos(c);
    const d = distanciaPuntoBezier(p0, p1, pto);
    if (d <= umbral && d < mejorDist) {
      mejor = c.id;
      mejorDist = d;
    }
  }
  return mejor;
}

export function limitesDeNodos(nodos, config) {
  if (nodos.length === 0) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const n of nodos) {
    const r = rectDeNodo(n, config);
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.ancho);
    y1 = Math.max(y1, r.y + r.alto);
  }
  return { x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 };
}

export function calcularPosicionArrastre(inicio, delta, k, cuadricula) {
  punto(inicio, 'inicio');
  punto(delta, 'delta');
  if (num(k, 'k') <= 0) throw new Error('k debe ser > 0');
  if (num(cuadricula, 'cuadricula') < 0) throw new Error('cuadricula debe ser >= 0');
  let x = inicio.x + delta.x / k;
  let y = inicio.y + delta.y / k;
  if (cuadricula > 0) {
    x = Math.round(x / cuadricula) * cuadricula;
    y = Math.round(y / cuadricula) * cuadricula;
  }
  return { x, y };
}

// a y b: {nodo, lado}; nodo puede ser el objeto o su id.
export function compatiblePuertos(a, b) {
  if (!a || !b) throw new Error('a y b son requeridos');
  const idA = a.nodo !== null && typeof a.nodo === 'object' ? a.nodo.id : a.nodo;
  const idB = b.nodo !== null && typeof b.nodo === 'object' ? b.nodo.id : b.nodo;
  return a.lado !== b.lado && idA !== idB;
}
