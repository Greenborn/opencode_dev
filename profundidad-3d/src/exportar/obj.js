// Exportación OBJ. Tarea T10 de PLAN_PROFUNDIDAD_3D.md.
import { validarGeometria, validarNombre, validarTextura } from './ply.js';

const LINEAS_POR_BLOQUE = 4096;
// 9 cifras significativas recuperan exactamente un float32.
const num = v => +v.toPrecision(9);

/** Junta `cantidad` líneas en bloques para no concatenar cadenas por vértice. */
function agregar(bloques, cantidad, linea) {
  const lineas = [];
  for (let i = 0; i < cantidad; i++) {
    lineas.push(linea(i));
    if (lineas.length === LINEAS_POR_BLOQUE || i === cantidad - 1) {
      bloques.push(lineas.join('\n') + '\n');
      lineas.length = 0;
    }
  }
}

/**
 * OBJ con color por vértice (`v x y z r g b`, de 0 a 1). Con textura devuelve además el MTL, que espera
 * llamarse `<nombre>.mtl` y tener la imagen `textura.nombre` al lado.
 * @param {{nombre?:string, textura?:{bytes:Uint8Array, tipo:'image/jpeg'|'image/png', nombre:string}|null}} [opciones]
 * @returns {{obj:string, mtl:string|null}}
 */
export function exportarOBJ(malla, { nombre = 'modelo', textura = null } = {}) {
  const n = validarGeometria(malla, true);
  validarNombre(nombre);
  if (textura !== null) validarTextura(textura);
  const { posiciones: p, colores: c, normales: nn, uvs, indices } = malla;
  const bloques = [textura === null ? `o ${nombre}\n` : `mtllib ${nombre}.mtl\no ${nombre}\nusemtl ${nombre}\n`];
  agregar(bloques, n, i => `v ${num(p[3 * i])} ${num(p[3 * i + 1])} ${num(p[3 * i + 2])} ${num(c[3 * i] / 255)} ${num(c[3 * i + 1] / 255)} ${num(c[3 * i + 2] / 255)}`);
  // OBJ tiene el origen de textura abajo a la izquierda.
  agregar(bloques, n, i => `vt ${num(uvs[2 * i])} ${num(1 - uvs[2 * i + 1])}`);
  agregar(bloques, n, i => `vn ${num(nn[3 * i])} ${num(nn[3 * i + 1])} ${num(nn[3 * i + 2])}`);
  agregar(bloques, indices.length / 3, t => {
    const a = indices[3 * t] + 1, b = indices[3 * t + 1] + 1, d = indices[3 * t + 2] + 1;
    return `f ${a}/${a}/${a} ${b}/${b}/${b} ${d}/${d}/${d}`;
  });
  const mtl = textura === null ? null : `newmtl ${nombre}\nKa 1 1 1\nKd 1 1 1\nKs 0 0 0\nillum 0\nmap_Kd ${textura.nombre}\n`;
  return { obj: bloques.join(''), mtl };
}
