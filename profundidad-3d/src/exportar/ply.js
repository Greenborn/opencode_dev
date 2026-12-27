// Exportación PLY y validaciones comunes a los tres formatos. Tarea T10 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';
import { esNombreDeArchivo, REGLA_DE_NOMBRE } from '../nucleo/nombres.js';

const invalida = (mensaje, clave) => { throw new ErrorProfundidad('OPCION_INVALIDA', mensaje, { clave }); };

/**
 * Valida los arreglos antes de reservar memoria.
 * @param {boolean} comoMalla exige índices, normales y uvs
 * @returns {number} cantidad de vértices
 */
export function validarGeometria(geometria, comoMalla) {
  if (!geometria || !(geometria.posiciones instanceof Float32Array)) invalida('falta la geometría a exportar (posiciones Float32Array)', 'posiciones');
  const { posiciones, colores, normales, uvs, indices } = geometria;
  const n = posiciones.length / 3;
  if (n === 0) invalida('no se puede exportar una geometría vacía', 'posiciones');
  if (!Number.isInteger(n)) invalida('el largo de posiciones no es múltiplo de 3', 'posiciones');
  if (!(colores instanceof Uint8Array) || colores.length !== 3 * n) invalida('colores debe ser un Uint8Array de 3 por vértice', 'colores');
  if (comoMalla) {
    if (!(indices instanceof Uint32Array) || indices.length === 0 || indices.length % 3 !== 0) invalida('la malla no tiene triángulos válidos (indices Uint32Array)', 'indices');
    if (!(normales instanceof Float32Array) || normales.length !== 3 * n) invalida('normales debe ser un Float32Array de 3 por vértice', 'normales');
    if (!(uvs instanceof Float32Array) || uvs.length !== 2 * n) invalida('uvs debe ser un Float32Array de 2 por vértice', 'uvs');
  }
  return n;
}

/** Nombre usado en archivos y dentro de texto: solo letras, números, `.`, `_` y `-`. `clave` va en el detalle del error. */
export function validarNombre(nombre, clave = 'nombre') {
  if (!esNombreDeArchivo(nombre)) invalida(`el nombre ${REGLA_DE_NOMBRE}`, clave);
}

/** Valida una Textura `{ bytes, tipo, nombre }`. */
export function validarTextura(textura) {
  if (!(textura.bytes instanceof Uint8Array) || textura.bytes.length === 0) invalida('la textura no tiene bytes', 'textura');
  if (textura.tipo !== 'image/jpeg' && textura.tipo !== 'image/png') invalida('la textura debe ser image/jpeg o image/png', 'textura');
  validarNombre(textura.nombre, 'textura');
}

/**
 * Binario little endian, con color por vértice. Una Nube es lo que no tiene `indices`.
 * @returns {Uint8Array}
 */
export function exportarPLY(mallaONube) {
  const esMalla = mallaONube?.indices !== undefined;
  const n = validarGeometria(mallaONube, esMalla);
  const { posiciones, colores, normales, indices } = mallaONube;
  const triangulos = esMalla ? indices.length / 3 : 0;
  const texto = ['ply', 'format binary_little_endian 1.0', `element vertex ${n}`,
    'property float x', 'property float y', 'property float z',
    ...(esMalla ? ['property float nx', 'property float ny', 'property float nz'] : []),
    'property uchar red', 'property uchar green', 'property uchar blue',
    ...(esMalla ? [`element face ${triangulos}`, 'property list uchar uint vertex_indices'] : []),
    'end_header', ''].join('\n');
  const encabezado = new TextEncoder().encode(texto);
  const porVertice = esMalla ? 27 : 15;
  const salida = new Uint8Array(encabezado.length + n * porVertice + triangulos * 13);
  salida.set(encabezado);
  const vista = new DataView(salida.buffer);
  let o = encabezado.length;
  for (let i = 0; i < n; i++) {
    const k = 3 * i;
    vista.setFloat32(o, posiciones[k], true);
    vista.setFloat32(o + 4, posiciones[k + 1], true);
    vista.setFloat32(o + 8, posiciones[k + 2], true);
    o += 12;
    if (esMalla) {
      vista.setFloat32(o, normales[k], true);
      vista.setFloat32(o + 4, normales[k + 1], true);
      vista.setFloat32(o + 8, normales[k + 2], true);
      o += 12;
    }
    salida[o++] = colores[k];
    salida[o++] = colores[k + 1];
    salida[o++] = colores[k + 2];
  }
  for (let t = 0; t < triangulos; t++) {
    salida[o] = 3;
    vista.setUint32(o + 1, indices[3 * t], true);
    vista.setUint32(o + 5, indices[3 * t + 1], true);
    vista.setUint32(o + 9, indices[3 * t + 2], true);
    o += 13;
  }
  return salida;
}
