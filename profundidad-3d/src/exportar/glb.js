// Exportación GLB (glTF 2.0). Tarea T10 de PLAN_PROFUNDIDAD_3D.md.
import { validarGeometria, validarTextura } from './ply.js';

const FLOAT = 5126, UINT = 5125, UBYTE = 5121, ARRAY_BUFFER = 34962, ELEMENT_ARRAY_BUFFER = 34963;
const alinear = n => (n + 3) & ~3;

/** glTF define COLOR_0 en espacio lineal y los colores de la foto son sRGB. */
function tablaLineal() {
  const tabla = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const s = i / 255;
    tabla[i] = Math.round(255 * (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4));
  }
  return tabla;
}

/**
 * glTF 2.0 con la textura incrustada. Sin textura lleva color por vértice (COLOR_0, convertido a lineal).
 * Copia los arreglos tal como están en memoria: supone un equipo little endian.
 * @param {{textura?:{bytes:Uint8Array, tipo:'image/jpeg'|'image/png', nombre:string}|null}} [opciones]
 * @returns {Uint8Array}
 */
export function exportarGLB(malla, { textura = null } = {}) {
  const n = validarGeometria(malla, true);
  if (textura !== null) validarTextura(textura);
  const { posiciones, normales, uvs, colores, indices } = malla;

  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < posiciones.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = posiciones[i + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }

  const vistas = [], accesores = [], partes = [];
  let largoBin = 0;
  const vista = (datos, target) => {
    const v = { buffer: 0, byteOffset: largoBin, byteLength: datos.byteLength };
    if (target !== null) v.target = target;
    vistas.push(v);
    partes.push(new Uint8Array(datos.buffer, datos.byteOffset, datos.byteLength));
    largoBin += alinear(datos.byteLength);
    return vistas.length - 1;
  };
  const accesor = (datos, target, componentType, type, count, extra = {}) => {
    accesores.push({ bufferView: vista(datos, target), componentType, count, type, ...extra });
    return accesores.length - 1;
  };

  const atributos = {
    POSITION: accesor(posiciones, ARRAY_BUFFER, FLOAT, 'VEC3', n, { min, max }),
    NORMAL: accesor(normales, ARRAY_BUFFER, FLOAT, 'VEC3', n),
  };
  if (textura === null) {
    const lineal = tablaLineal();
    const rgba = new Uint8Array(4 * n);
    for (let i = 0; i < n; i++) {
      rgba[4 * i] = lineal[colores[3 * i]];
      rgba[4 * i + 1] = lineal[colores[3 * i + 1]];
      rgba[4 * i + 2] = lineal[colores[3 * i + 2]];
      rgba[4 * i + 3] = 255;
    }
    atributos.COLOR_0 = accesor(rgba, ARRAY_BUFFER, UBYTE, 'VEC4', n, { normalized: true });
  } else {
    atributos.TEXCOORD_0 = accesor(uvs, ARRAY_BUFFER, FLOAT, 'VEC2', n);
  }
  const indice = accesor(indices, ELEMENT_ARRAY_BUFFER, UINT, 'SCALAR', indices.length);

  const material = {
    doubleSided: true,
    pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 1 },
    extensions: { KHR_materials_unlit: {} },
  };
  const json = {
    asset: { version: '2.0', generator: '@greenborn/profundidad-3d' },
    extensionsUsed: ['KHR_materials_unlit'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: atributos, indices: indice, material: 0, mode: 4 }] }],
    materials: [material],
    accessors: accesores,
    bufferViews: vistas,
  };
  if (textura !== null) {
    material.pbrMetallicRoughness.baseColorTexture = { index: 0 };
    json.images = [{ bufferView: vista(textura.bytes, null), mimeType: textura.tipo, name: textura.nombre }];
    // LINEAR, LINEAR_MIPMAP_LINEAR y CLAMP_TO_EDGE.
    json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }];
    json.textures = [{ source: 0, sampler: 0 }];
  }
  json.buffers = [{ byteLength: largoBin }];

  const texto = new TextEncoder().encode(JSON.stringify(json));
  const largoJson = alinear(texto.length);
  const total = 12 + 8 + largoJson + 8 + largoBin;
  const salida = new Uint8Array(total);   // en cero: ya es el relleno del bloque BIN
  const cabecera = new DataView(salida.buffer);
  cabecera.setUint32(0, 0x46546c67, true);          // 'glTF'
  cabecera.setUint32(4, 2, true);
  cabecera.setUint32(8, total, true);
  cabecera.setUint32(12, largoJson, true);
  cabecera.setUint32(16, 0x4e4f534a, true);         // 'JSON'
  salida.fill(0x20, 20, 20 + largoJson);
  salida.set(texto, 20);
  const inicioBin = 20 + largoJson;
  cabecera.setUint32(inicioBin, largoBin, true);
  cabecera.setUint32(inicioBin + 4, 0x004e4942, true);   // 'BIN\0'
  for (let i = 0; i < partes.length; i++) salida.set(partes[i], inicioBin + 8 + vistas[i].byteOffset);
  return salida;
}
