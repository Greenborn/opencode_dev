// Utilidades de imagen. Tarea T01 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from './errores.js';

const imagenInvalida = (mensaje, detalle = null) => new ErrorProfundidad('IMAGEN_INVALIDA', mensaje, detalle);
const opcionInvalida = (mensaje, clave) => new ErrorProfundidad('OPCION_INVALIDA', mensaje, { clave });

// Comprueba objeto y medidas y devuelve la cantidad de píxeles.
function contarPixeles(x, nombre) {
  if (x === null || typeof x !== 'object') throw imagenInvalida(`${nombre} no es una imagen`, { nombre });
  const { ancho, alto } = x;
  if (!Number.isInteger(ancho) || !Number.isInteger(alto) || ancho < 1 || alto < 1) {
    throw imagenInvalida(`${nombre}: medidas inválidas: ${ancho} x ${alto}`, { nombre, ancho, alto });
  }
  return ancho * alto;
}

/**
 * Uso interno (no se exporta en `.`): medidas, tipo y largo de `datos` de una imagen, Mapa o Mascara (tipos de 5.1).
 * Se llama antes de reservar memoria.
 * @param {*} plano
 * @param {string} nombre para el mensaje y el detalle
 * @param {Function[]} tipos clases de arreglo tipado admitidas para `datos`
 * @param {number} [canales] valores por píxel
 * @throws {import('./errores.js').ErrorProfundidad} IMAGEN_INVALIDA
 */
export function validarPlano(plano, nombre, tipos, canales = 1) {
  const pixeles = contarPixeles(plano, nombre);
  const { datos } = plano;
  if (!tipos.some(Tipo => datos instanceof Tipo) || datos.length !== canales * pixeles) {
    throw imagenInvalida(
      `${nombre}: datos debe ser ${tipos.map(Tipo => Tipo.name).join(' o ')} con ${canales} valor(es) por píxel`,
      { nombre, ancho: plano.ancho, alto: plano.alto, largo: datos?.length },
    );
  }
}

// Valida una ImagenRGBA o ImagenGris y devuelve sus canales (4 o 1).
function canalesDe(imagen, nombre) {
  const pixeles = contarPixeles(imagen, nombre);
  const { datos } = imagen;
  if (datos instanceof Uint8ClampedArray && datos.length === 4 * pixeles) return 4;
  if (datos instanceof Uint8Array && datos.length === pixeles) return 1;
  throw imagenInvalida(
    `${nombre}: datos debe ser Uint8ClampedArray de 4 valores por píxel (RGBA) o Uint8Array de 1 (gris)`,
    { nombre, ancho: imagen.ancho, alto: imagen.alto, largo: datos?.length },
  );
}

/**
 * @param {*} imagen ImagenRGBA o ImagenGris
 * @param {string} nombre para el mensaje
 * @throws {import('./errores.js').ErrorProfundidad} IMAGEN_INVALIDA
 */
export function validarImagen(imagen, nombre) {
  canalesDe(imagen, nombre);
}

/**
 * 0,299 R + 0,587 G + 0,114 B, redondeado. El alfa se ignora.
 * @param {import('./mapas.js').ImagenRGBA} imagenRGBA
 * @returns {import('./mapas.js').ImagenGris}
 * @throws {import('./errores.js').ErrorProfundidad} IMAGEN_INVALIDA
 */
export function aGris(imagenRGBA) {
  if (canalesDe(imagenRGBA, 'imagenRGBA') !== 4) throw imagenInvalida('aGris necesita una imagen RGBA');
  const { ancho, alto, datos } = imagenRGBA;
  const salida = new Uint8Array(ancho * alto);
  for (let i = 0, j = 0; i < salida.length; i++, j += 4) {
    // En enteros (milésimos): el redondeo es exacto.
    salida[i] = ((299 * datos[j] + 587 * datos[j + 1] + 114 * datos[j + 2] + 500) / 1000) | 0;
  }
  return { ancho, alto, datos: salida };
}

// Pesos de un eje: la salida i suma origen[desde[i] + k] * pesos[inicio[i] + k], con k < inicio[i+1] - inicio[i].
function pesosDeEje(origen, destino) {
  const paso = origen / destino;
  const desde = new Int32Array(destino), inicio = new Int32Array(destino + 1);
  const pesos = new Float64Array(destino * (Math.ceil(Math.max(paso, 1)) + 2));
  let n = 0;
  for (let i = 0; i < destino; i++) {
    inicio[i] = n;
    if (paso > 1) {
      // Reducción: promedio de área, con pesos fraccionarios en los bordes del intervalo.
      const a = i * paso, b = Math.min(origen, (i + 1) * paso);
      const primero = Math.floor(a), fin = Math.min(origen, Math.ceil(b));
      desde[i] = primero;
      for (let j = primero; j < fin; j++) pesos[n++] = (Math.min(b, j + 1) - Math.max(a, j)) / paso;
    } else {
      // Ampliación (o igual medida): bilineal entre centros de píxel, con borde replicado.
      const c = Math.min(origen - 1, Math.max(0, (i + 0.5) * paso - 0.5));
      const primero = Math.floor(c), f = c - primero;
      desde[i] = primero;
      pesos[n++] = 1 - f;
      if (f > 0) pesos[n++] = f;
    }
  }
  inicio[destino] = n;
  return { desde, inicio, pesos };
}

/**
 * Promedio de área al reducir, bilineal al ampliar; cada eje se resuelve por separado. Cada canal se trata
 * de forma independiente (el alfa no pondera el color).
 * @param {import('./mapas.js').ImagenRGBA|import('./mapas.js').ImagenGris} imagen
 * @param {number} ancho
 * @param {number} alto
 * @returns misma clase que la entrada, en datos nuevos
 * @throws {import('./errores.js').ErrorProfundidad} IMAGEN_INVALIDA
 */
export function redimensionar(imagen, ancho, alto) {
  const canales = canalesDe(imagen, 'imagen');
  contarPixeles({ ancho, alto }, 'destino');
  const origen = imagen.datos, anchoO = imagen.ancho, altoO = imagen.alto;
  const Clase = canales === 4 ? Uint8ClampedArray : Uint8Array;
  if (ancho === anchoO && alto === altoO) return { ancho, alto, datos: new Clase(origen) };

  const h = pesosDeEje(anchoO, ancho), v = pesosDeEje(altoO, alto);
  const fila = ancho * canales;
  const intermedio = new Float32Array(fila * altoO);
  for (let y = 0; y < altoO; y++) {
    const base = y * anchoO * canales;
    let o = y * fila;
    for (let x = 0; x < ancho; x++) {
      const ini = h.inicio[x], fin = h.inicio[x + 1], p0 = base + h.desde[x] * canales;
      for (let c = 0; c < canales; c++) {
        let suma = 0;
        for (let k = ini, p = p0 + c; k < fin; k++, p += canales) suma += origen[p] * h.pesos[k];
        intermedio[o++] = suma;
      }
    }
  }

  const salida = new Clase(fila * alto);
  const acumulado = new Float64Array(fila);
  for (let y = 0; y < alto; y++) {
    acumulado.fill(0);
    for (let k = v.inicio[y], yo = v.desde[y]; k < v.inicio[y + 1]; k++, yo++) {
      const peso = v.pesos[k], base = yo * fila;
      for (let i = 0; i < fila; i++) acumulado[i] += intermedio[base + i] * peso;
    }
    const destino = y * fila;
    for (let i = 0; i < fila; i++) salida[destino + i] = (acumulado[i] + 0.5) | 0;
  }
  return { ancho, alto, datos: salida };
}

/**
 * Medidas para que el lado mayor no supere ladoMaximo. Nunca amplía.
 * @param {number} ancho
 * @param {number} alto
 * @param {number} ladoMaximo
 * @returns {{ancho:number, alto:number, escala:number}}
 * @throws {import('./errores.js').ErrorProfundidad} IMAGEN_INVALIDA u OPCION_INVALIDA
 */
export function medidasParaLado(ancho, alto, ladoMaximo) {
  contarPixeles({ ancho, alto }, 'imagen');
  if (!Number.isInteger(ladoMaximo) || ladoMaximo < 1) throw opcionInvalida('ladoMaximo debe ser un entero mayor que 0', 'ladoMaximo');
  const escala = Math.min(1, ladoMaximo / Math.max(ancho, alto));
  return { ancho: Math.max(1, Math.round(ancho * escala)), alto: Math.max(1, Math.round(alto * escala)), escala };
}

/**
 * Intercambia filas y columnas.
 * @param x RGBA, gris, Mapa o Mascara
 * @returns misma clase, transpuesta, en datos nuevos
 * @throws {import('./errores.js').ErrorProfundidad} IMAGEN_INVALIDA
 */
export function transponer(x) {
  const pixeles = contarPixeles(x, 'entrada');
  const esMapa = x.datos instanceof Float32Array && x.datos.length === pixeles;
  const canales = esMapa ? 1 : canalesDe(x, 'entrada');
  const { ancho, alto, datos } = x;
  const salida = new datos.constructor(datos.length);
  for (let y = 0, o = 0; y < alto; y++) {
    for (let xo = 0; xo < ancho; xo++) {
      let d = (xo * alto + y) * canales;
      for (let c = 0; c < canales; c++) salida[d++] = datos[o++];
    }
  }
  return { ancho: alto, alto: ancho, datos: salida };
}

// Aproximación polinómica de la paleta turbo (Google, A. Mikhailov), tabulada en 256 colores RGB.
function tablaTurbo() {
  const tabla = new Uint8ClampedArray(768);
  const poli = (t, a, b, c, d, e, f) => 255 * (a + t * (b + t * (c + t * (d + t * (e + t * f)))));
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    tabla[3 * i] = poli(t, 0.13572138, 4.6153926, -42.66032258, 132.13108234, -152.94239396, 59.28637943);
    tabla[3 * i + 1] = poli(t, 0.09140261, 2.19418839, 4.84296658, -14.18503333, 4.27729857, 2.82956604);
    tabla[3 * i + 2] = poli(t, 0.1066733, 12.64194608, -60.58204836, 110.36276771, -89.90310912, 27.34824973);
  }
  return tabla;
}

function tablaGris() {
  const tabla = new Uint8ClampedArray(768);
  for (let i = 0; i < 768; i++) tabla[i] = (i / 3) | 0;
  return tabla;
}

const PALETAS = /* @__PURE__ */ Object.freeze({ turbo: /* @__PURE__ */ tablaTurbo(), gris: /* @__PURE__ */ tablaGris() });

// Percentil (fracción 0 a 1) de un arreglo ya ordenado, con interpolación lineal.
function percentil(ordenados, fraccion) {
  const pos = fraccion * (ordenados.length - 1), i = Math.floor(pos);
  const j = Math.min(i + 1, ordenados.length - 1);
  return ordenados[i] + (ordenados[j] - ordenados[i]) * (pos - i);
}

/**
 * Colorea un mapa. minimo y maximo null: percentiles 2 y 98. Los valores no finitos salen con alfa 0; si el
 * rango es nulo, el valor único toma el color central de la paleta.
 * @param {import('./mapas.js').Mapa} mapa
 * @param {{minimo?:number|null, maximo?:number|null, paleta?:'turbo'|'gris', invertir?:boolean}} [opciones]
 * @returns {import('./mapas.js').ImagenRGBA}
 * @throws {import('./errores.js').ErrorProfundidad} IMAGEN_INVALIDA u OPCION_INVALIDA
 */
export function mapaAImagen(mapa, { minimo = null, maximo = null, paleta = 'turbo', invertir = false } = {}) {
  const pixeles = contarPixeles(mapa, 'mapa');
  const { ancho, alto, datos } = mapa;
  if (!(datos instanceof Float32Array) || datos.length !== pixeles) throw imagenInvalida('mapa: datos debe ser Float32Array de un valor por píxel');
  if (minimo !== null && !Number.isFinite(minimo)) throw opcionInvalida('minimo debe ser null o un número', 'minimo');
  if (maximo !== null && !Number.isFinite(maximo)) throw opcionInvalida('maximo debe ser null o un número', 'maximo');
  if (minimo !== null && maximo !== null && minimo > maximo) throw opcionInvalida('minimo no puede superar a maximo', 'minimo');
  if (!Object.hasOwn(PALETAS, paleta)) throw opcionInvalida('paleta debe ser uno de: turbo, gris', 'paleta');
  if (typeof invertir !== 'boolean') throw opcionInvalida('invertir debe ser true o false', 'invertir');

  let bajo = minimo, tope = maximo;
  if (bajo === null || tope === null) {
    const finitos = new Float32Array(pixeles);
    let n = 0;
    for (let i = 0; i < pixeles; i++) if (Number.isFinite(datos[i])) finitos[n++] = datos[i];
    if (n > 0) {
      const ordenados = finitos.subarray(0, n).sort();
      if (bajo === null) bajo = percentil(ordenados, 0.02);
      if (tope === null) tope = percentil(ordenados, 0.98);
    }
  }

  const tabla = PALETAS[paleta];
  const salida = new Uint8ClampedArray(4 * pixeles);
  const rango = tope - bajo;
  for (let i = 0, o = 0; i < pixeles; i++, o += 4) {
    const v = datos[i];
    if (!Number.isFinite(v)) continue;
    let t = rango > 0 ? (v - bajo) / rango : v < bajo ? 0 : v > tope ? 1 : 0.5;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    if (invertir) t = 1 - t;
    const c = 3 * ((t * 255 + 0.5) | 0);
    salida[o] = tabla[c];
    salida[o + 1] = tabla[c + 1];
    salida[o + 2] = tabla[c + 2];
    salida[o + 3] = 255;
  }
  return { ancho, alto, datos: salida };
}

const esColor = v => Number.isInteger(v) && v >= 0 && v <= 0xffffff;

/**
 * color y fondo son 0xRRGGBB; fondo null deja transparente.
 * @param {import('./mapas.js').Mascara} mascara
 * @param {{color?:number, fondo?:number|null}} [opciones]
 * @returns {import('./mapas.js').ImagenRGBA}
 * @throws {import('./errores.js').ErrorProfundidad} IMAGEN_INVALIDA u OPCION_INVALIDA
 */
export function mascaraAImagen(mascara, { color = 0xffffff, fondo = null } = {}) {
  const pixeles = contarPixeles(mascara, 'mascara');
  const { ancho, alto, datos } = mascara;
  if (!(datos instanceof Uint8Array) || datos.length !== pixeles) throw imagenInvalida('mascara: datos debe ser Uint8Array de un valor por píxel');
  if (!esColor(color)) throw opcionInvalida('color debe ser un entero entre 0 y 0xffffff', 'color');
  if (fondo !== null && !esColor(fondo)) throw opcionInvalida('fondo debe ser null o un entero entre 0 y 0xffffff', 'fondo');
  const salida = new Uint8ClampedArray(4 * pixeles);
  for (let i = 0, o = 0; i < pixeles; i++, o += 4) {
    const c = datos[i] !== 0 ? color : fondo;
    if (c === null) continue;
    salida[o] = c >> 16;
    salida[o + 1] = (c >> 8) & 255;
    salida[o + 2] = c & 255;
    salida[o + 3] = 255;
  }
  return { ancho, alto, datos: salida };
}
