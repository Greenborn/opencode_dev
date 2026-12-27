// Malla y nube de puntos. Tarea T09 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';
import { validarPlano } from '../nucleo/imagen.js';

// Por encima de este Z las coordenadas dejan de ser representables con holgura en Float32.
const Z_MAXIMO = 1e30;

// Triángulos posibles de una celda. Esquinas: 0 = arriba izquierda, 1 = arriba derecha, 2 = abajo izquierda,
// 3 = abajo derecha. En el orden dado son antihorarios vistos desde la cámara.
const TRIANGULOS = [0, 2, 3, /* */ 0, 3, 1, /* */ 0, 2, 1, /* */ 1, 2, 3];

function validarCapa(capa, nombre, ancho, alto, Tipo, canales = 1) {
  validarPlano(capa, nombre, [Tipo], canales);
  if (capa.ancho !== ancho || capa.alto !== alto) {
    throw new ErrorProfundidad('MEDIDAS_DISTINTAS', `${nombre} mide ${capa.ancho} x ${capa.alto} y se esperaba ${ancho} x ${alto}`, { nombre });
  }
}

const opcionInvalida = (mensaje, clave) => new ErrorProfundidad('OPCION_INVALIDA', mensaje, { clave });

// `datos` ausente equivale a no dar ninguna capa (IMAGEN_INVALIDA); `opciones` ausentes, a los valores por defecto.
function leerArgumentos(datos, opciones) {
  if (opciones === null || typeof opciones !== 'object') throw opcionInvalida('las opciones deben ser un objeto', 'opciones');
  const { profundidad, disparidad, imagen, focalPx, cx, cy, bordes = null } = Object(datos);
  return { profundidad, disparidad, imagen, focalPx, cx, cy, bordes };
}

function validarDatos({ profundidad, disparidad, imagen, focalPx, cx, cy, bordes }, paso) {
  validarPlano(profundidad, 'profundidad', [Float32Array]);
  const { ancho, alto } = profundidad;
  validarCapa(disparidad, 'disparidad', ancho, alto, Float32Array);
  validarCapa(imagen, 'imagen', ancho, alto, Uint8ClampedArray, 4);
  if (bordes !== null) validarCapa(bordes, 'bordes', ancho, alto, Uint8Array);
  if (!Number.isFinite(focalPx) || focalPx <= 0) throw opcionInvalida(`focalPx inválida: ${focalPx}`, 'focalPx');
  if (!Number.isFinite(cx)) throw opcionInvalida(`punto principal inválido: cx = ${cx}`, 'cx');
  if (!Number.isFinite(cy)) throw opcionInvalida(`punto principal inválido: cy = ${cy}`, 'cy');
  if (!Number.isInteger(paso) || paso < 1) throw opcionInvalida(`paso inválido: ${paso}`, 'paso');
}

/** Vértices de la grilla (uno cada `paso` píxeles) con disparidad finita y profundidad positiva. */
function crearGrilla(profundidad, disparidad, paso) {
  const { ancho, alto } = profundidad;
  const columnas = Math.floor((ancho - 1) / paso) + 1;
  const filas = Math.floor((alto - 1) / paso) + 1;
  const validos = new Uint8Array(columnas * filas);
  const z = profundidad.datos;
  const d = disparidad.datos;
  for (let j = 0, v = 0; j < filas; j++) {
    for (let i = 0; i < columnas; i++, v++) {
      const p = j * paso * ancho + i * paso;
      if (z[p] > 0 && z[p] < Z_MAXIMO && Number.isFinite(d[p])) validos[v] = 1;
    }
  }
  return { columnas, filas, validos };
}

/** Posiciones, colores y caja de los `cantidad` vértices de la grilla marcados en `usados`. */
function crearVertices({ profundidad, imagen, focalPx, cx, cy }, paso, columnas, filas, usados, cantidad, uvs) {
  const { ancho, alto } = profundidad;
  const z = profundidad.datos;
  const rgba = imagen.datos;
  const posiciones = new Float32Array(3 * cantidad);
  const colores = new Uint8Array(3 * cantidad);
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let j = 0, v = 0, n = 0; j < filas; j++) {
    for (let i = 0; i < columnas; i++, v++) {
      if (usados[v] === 0) continue;
      const x = i * paso;
      const y = j * paso;
      const p = y * ancho + x;
      const zp = z[p];
      const k = 3 * n;
      posiciones[k] = (x - cx) * zp / focalPx;
      posiciones[k + 1] = -(y - cy) * zp / focalPx;
      posiciones[k + 2] = -zp;
      colores[k] = rgba[4 * p];
      colores[k + 1] = rgba[4 * p + 1];
      colores[k + 2] = rgba[4 * p + 2];
      if (uvs !== null) {
        uvs[2 * n] = (x + 0.5) / ancho;
        uvs[2 * n + 1] = (y + 0.5) / alto;
      }
      const px = posiciones[k], py = posiciones[k + 1], pz = posiciones[k + 2];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
      n++;
    }
  }
  const caja = cantidad === 0
    ? { min: [0, 0, 0], max: [0, 0, 0] }
    : { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
  return { posiciones, colores, caja };
}

function hayBorde(bordes, x0, y0, paso) {
  const { ancho, datos } = bordes;
  for (let y = y0; y <= y0 + paso; y++) {
    for (let p = y * ancho + x0, fin = p + paso; p <= fin; p++) {
      if (datos[p] !== 0) return true;
    }
  }
  return false;
}

/** Máscara de bits (índices de TRIANGULOS) de los triángulos que quedan en cada celda. */
function elegirTriangulos({ disparidad, bordes }, paso, { columnas, filas, validos }, corte, corteEnBorde) {
  const ancho = disparidad.ancho;
  const d = disparidad.datos;
  const celdas = new Uint8Array((columnas - 1) * (filas - 1));
  const diagonal = paso * Math.SQRT2;
  let cantidad = 0;
  for (let j = 0, c = 0; j < filas - 1; j++) {
    for (let i = 0; i < columnas - 1; i++, c++) {
      const v = j * columnas + i;
      const va = validos[v], vb = validos[v + 1], vc = validos[v + columnas], vd = validos[v + columnas + 1];
      const total = va + vb + vc + vd;
      if (total < 3) continue;
      const p = j * paso * ancho + i * paso;
      const a = d[p], b = d[p + paso], cc = d[p + paso * ancho], dd = d[p + paso * ancho + paso];
      let candidatos;
      if (total === 4) candidatos = Math.abs(a - dd) <= Math.abs(b - cc) ? 1 | 2 : 4 | 8;
      else if (va === 0) candidatos = 8;
      else if (vb === 0) candidatos = 1;
      else if (vc === 0) candidatos = 2;
      else candidatos = 4;
      const limite = bordes !== null && hayBorde(bordes, i * paso, j * paso, paso) ? corteEnBorde : corte;
      const lado = limite * paso;
      const sesgo = limite * diagonal;
      // Las comparaciones con esquinas inválidas (NaN) solo afectan a triángulos que no son candidatos.
      const arriba = Math.abs(a - b) <= lado, abajo = Math.abs(cc - dd) <= lado;
      const izquierda = Math.abs(a - cc) <= lado, derecha = Math.abs(b - dd) <= lado;
      let quedan = 0;
      if (candidatos & 1 && izquierda && abajo && Math.abs(a - dd) <= sesgo) { quedan |= 1; cantidad++; }
      if (candidatos & 2 && arriba && derecha && Math.abs(a - dd) <= sesgo) { quedan |= 2; cantidad++; }
      if (candidatos & 4 && arriba && izquierda && Math.abs(b - cc) <= sesgo) { quedan |= 4; cantidad++; }
      if (candidatos & 8 && abajo && derecha && Math.abs(b - cc) <= sesgo) { quedan |= 8; cantidad++; }
      celdas[c] = quedan;
    }
  }
  return { celdas, cantidad };
}

/** Normales por vértice, ponderadas por el área de sus triángulos. */
function calcularNormales(posiciones, indices) {
  // En doble precisión: con Z grandes los productos no entran en Float32.
  const suma = new Float64Array(posiciones.length);
  for (let t = 0; t < indices.length; t += 3) {
    const a = 3 * indices[t], b = 3 * indices[t + 1], c = 3 * indices[t + 2];
    const ux = posiciones[b] - posiciones[a], uy = posiciones[b + 1] - posiciones[a + 1], uz = posiciones[b + 2] - posiciones[a + 2];
    const vx = posiciones[c] - posiciones[a], vy = posiciones[c + 1] - posiciones[a + 1], vz = posiciones[c + 2] - posiciones[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    suma[a] += nx; suma[a + 1] += ny; suma[a + 2] += nz;
    suma[b] += nx; suma[b + 1] += ny; suma[b + 2] += nz;
    suma[c] += nx; suma[c + 1] += ny; suma[c + 2] += nz;
  }
  const normales = new Float32Array(posiciones.length);
  for (let k = 0; k < suma.length; k += 3) {
    const x = suma[k], y = suma[k + 1], z = suma[k + 2];
    const largo = Math.sqrt(x * x + y * y + z * z);
    if (largo > 0) {
      normales[k] = x / largo;
      normales[k + 1] = y / largo;
      normales[k + 2] = z / largo;
    } else {
      // Triángulos degenerados por redondeo: la normal mira a la cámara.
      normales[k + 2] = 1;
    }
  }
  return normales;
}

/**
 * X = (x - cx)·Z/f, Y = -(y - cy)·Z/f, z = -Z. uvs con origen arriba a la izquierda. Antihorario visto desde la cámara.
 * `corte` y `corteEnBorde`: px de disparidad por píxel de separación entre vértices; mayores que 0 y finitos.
 * Sobre un borde rige el menor de los dos.
 * @param {{profundidad:import('../nucleo/mapas.js').Mapa, disparidad:import('../nucleo/mapas.js').Mapa, imagen:import('../nucleo/mapas.js').ImagenRGBA, focalPx:number, cx:number, cy:number, bordes?:import('../nucleo/mapas.js').Mascara|null}} datos
 * @returns {{posiciones:Float32Array, normales:Float32Array, uvs:Float32Array, colores:Uint8Array, indices:Uint32Array,
 * caja:{min:number[], max:number[]}}} Malla (colores: 3 por vértice)
 */
export function crearMalla(entrada, opciones = {}) {
  const datos = leerArgumentos(entrada, opciones);
  const { paso = 2, corte = 1.5, corteEnBorde = 0.75 } = opciones;
  const { profundidad, disparidad } = datos;
  validarDatos(datos, paso);
  for (const [nombre, valor] of [['corte', corte], ['corteEnBorde', corteEnBorde]]) {
    if (!Number.isFinite(valor) || valor <= 0) throw opcionInvalida(`${nombre} debe ser un número mayor que 0: ${valor}`, nombre);
  }

  const grilla = crearGrilla(profundidad, disparidad, paso);
  const { columnas, filas } = grilla;
  const { celdas, cantidad: triangulos } = elegirTriangulos(datos, paso, grilla, corte, Math.min(corte, corteEnBorde));

  // Primera pasada: vértices usados. numero[v] queda en 1 + índice final, o 0 si el vértice está suelto.
  const usados = new Uint8Array(columnas * filas);
  const desplazamientos = [0, 1, columnas, columnas + 1];
  for (let j = 0, c = 0; j < filas - 1; j++) {
    for (let i = 0; i < columnas - 1; i++, c++) {
      const quedan = celdas[c];
      if (quedan === 0) continue;
      const v = j * columnas + i;
      for (let t = 0; t < 4; t++) {
        if ((quedan & (1 << t)) === 0) continue;
        for (let e = 3 * t; e < 3 * t + 3; e++) usados[v + desplazamientos[TRIANGULOS[e]]] = 1;
      }
    }
  }
  const numero = new Uint32Array(columnas * filas);
  let vertices = 0;
  for (let v = 0; v < usados.length; v++) {
    if (usados[v] !== 0) numero[v] = vertices++;
  }

  const uvs = new Float32Array(2 * vertices);
  const { posiciones, colores, caja } = crearVertices(datos, paso, columnas, filas, usados, vertices, uvs);

  const indices = new Uint32Array(3 * triangulos);
  for (let j = 0, c = 0, n = 0; j < filas - 1; j++) {
    for (let i = 0; i < columnas - 1; i++, c++) {
      const quedan = celdas[c];
      if (quedan === 0) continue;
      const v = j * columnas + i;
      for (let t = 0; t < 4; t++) {
        if ((quedan & (1 << t)) === 0) continue;
        for (let e = 3 * t; e < 3 * t + 3; e++) indices[n++] = numero[v + desplazamientos[TRIANGULOS[e]]];
      }
    }
  }

  return { posiciones, normales: calcularNormales(posiciones, indices), uvs, colores, indices, caja };
}

/**
 * Mismos datos que crearMalla (`bordes` no interviene). Incluye todos los vértices válidos de la grilla.
 * @returns {{posiciones:Float32Array, colores:Uint8Array, caja:{min:number[], max:number[]}}} Nube
 */
export function crearNube(entrada, opciones = {}) {
  const datos = leerArgumentos(entrada, opciones);
  const { paso = 1 } = opciones;
  const { profundidad, disparidad } = datos;
  validarDatos(datos, paso);
  const { columnas, filas, validos } = crearGrilla(profundidad, disparidad, paso);
  let cantidad = 0;
  for (let v = 0; v < validos.length; v++) cantidad += validos[v];
  return crearVertices(datos, paso, columnas, filas, validos, cantidad, null);
}
