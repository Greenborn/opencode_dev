// Adaptador three.js (recibe THREE; no lo importa). Tarea T12 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';
import { validarPlano } from '../nucleo/imagen.js';

const MODOS = ['malla', 'alambre', 'puntos'];
const CAMPO_VISUAL = 50; // grados

/**
 * Los colores de la foto son sRGB y three toma los atributos `color` como lineales: sin convertirlos se ven lavados.
 * Se convierten en el shader para no copiar el arreglo de colores ni perder precisión en los tonos oscuros.
 */
function coloresEnSRGB(shader) {
  shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
vColor.rgb = mix( pow( vColor.rgb * 0.9478672986 + 0.0521327014, vec3( 2.4 ) ), vColor.rgb * 0.0773993808, vec3( lessThanEqual( vColor.rgb, vec3( 0.04045 ) ) ) );`);
}

/** DataTexture sobre los mismos bytes de una ImagenRGBA, con el origen arriba a la izquierda como los uvs. */
function crearTextura(THREE, imagen) {
  const { ancho, alto, datos } = imagen;
  validarPlano(imagen, 'textura', [Uint8ClampedArray], 4);
  const bytes = new Uint8Array(datos.buffer, datos.byteOffset, datos.length);
  const textura = new THREE.DataTexture(bytes, ancho, alto, THREE.RGBAFormat, THREE.UnsignedByteType);
  textura.flipY = false;
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.magFilter = THREE.LinearFilter;
  textura.minFilter = THREE.LinearMipmapLinearFilter;
  textura.generateMipmaps = true;
  textura.needsUpdate = true;
  return textura;
}

/**
 * Crea el objeto de three para una malla o una nube. Los arreglos se usan sin copiar.
 * @param THREE módulo de three
 * @param mallaONube Malla o Nube
 * @param {{modo?:'malla'|'alambre'|'puntos', textura?:Object|null, tamanoPunto?:number}} [opciones] textura: ImagenRGBA o
 *   THREE.Texture (se usa en 'malla' y 'alambre'; a una THREE.Texture no se le cambia `flipY` ni `colorSpace`: deben
 *   venir como false y SRGBColorSpace). Sin textura se usan los colores por vértice.
 * @returns {Object} Mesh o Points
 */
export function crearObjeto3D(THREE, mallaONube, { modo = 'malla', textura = null, tamanoPunto = 0.01 } = {}) {
  if (!MODOS.includes(modo)) {
    throw new ErrorProfundidad('OPCION_INVALIDA', `modo debe ser ${MODOS.join(', ')}; se recibió ${String(modo)}`, { clave: 'modo' });
  }
  const { posiciones, colores, normales, uvs, indices } = mallaONube;
  const esPuntos = modo === 'puntos';
  if (!esPuntos && indices === undefined) {
    throw new ErrorProfundidad('OPCION_INVALIDA', `una nube de puntos no admite el modo '${modo}'; usar 'puntos'`, { clave: 'modo' });
  }
  if (esPuntos && !(Number.isFinite(tamanoPunto) && tamanoPunto > 0)) {
    throw new ErrorProfundidad('OPCION_INVALIDA', 'tamanoPunto debe ser un número mayor que 0', { clave: 'tamanoPunto' });
  }

  let mapa = null;
  if (!esPuntos && textura !== null) mapa = textura.isTexture === true ? textura : crearTextura(THREE, textura);

  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.BufferAttribute(posiciones, 3));
  if (mapa === null) geometria.setAttribute('color', new THREE.BufferAttribute(colores, 3, true));

  let material;
  if (esPuntos) {
    material = new THREE.PointsMaterial({ size: tamanoPunto, vertexColors: true });
  } else {
    geometria.setAttribute('normal', new THREE.BufferAttribute(normales, 3));
    geometria.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometria.setIndex(new THREE.BufferAttribute(indices, 1));
    material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, wireframe: modo === 'alambre' });
    if (mapa === null) material.vertexColors = true;
    else material.map = mapa;
  }
  if (mapa === null) material.onBeforeCompile = coloresEnSRGB;
  return esPuntos ? new THREE.Points(geometria, material) : new THREE.Mesh(geometria, material);
}

/**
 * Libera geometría, material y textura (también la THREE.Texture recibida en `crearObjeto3D`).
 * No quita el objeto de la escena.
 * @param {Object} objeto devuelto por `crearObjeto3D`
 */
export function liberarObjeto3D(objeto) {
  const { geometry, material } = objeto;
  geometry.dispose();
  // PointsMaterial tiene `map` en null cuando no hay textura.
  if (material.map !== null) material.map.dispose();
  material.dispose();
}

/**
 * Desplazamiento de la cámara sobre un eje de la pantalla que deja la proyección centrada a esa distancia: los dos
 * extremos quedan a igual separación del borde. Búsqueda binaria entre `desde` y `hasta`.
 */
function centrar(coordenadas, profundidades, distancia, desde, hasta) {
  for (let paso = 0; paso < 24; paso++) {
    const medio = (desde + hasta) / 2;
    let mayor = -Infinity, menor = Infinity;
    for (let i = 0; i < coordenadas.length; i++) {
      const p = (coordenadas[i] - medio) / (distancia - profundidades[i]);
      if (p > mayor) mayor = p;
      if (p < menor) menor = p;
    }
    if (mayor + menor > 0) desde = medio;
    else hasta = medio;
  }
  return (desde + hasta) / 2;
}

/**
 * Encuadre ajustado a los vértices vistos desde (giro, elevacion): la menor distancia con la que todos entran en el
 * lienzo, con el objetivo desplazado en el plano de la pantalla para que queden centrados. null si no hay extensión.
 */
function ajustarAVertices(centro, posiciones, { aspecto, giro, elevacion, margen }) {
  const cg = Math.cos(giro), sg = Math.sin(giro), ce = Math.cos(elevacion), se = Math.sin(elevacion);
  const tv = Math.tan((CAMPO_VISUAL / 2) * Math.PI / 180) / margen;
  const th = tv * aspecto;
  const n = posiciones.length / 3;
  const xs = new Float64Array(n), ys = new Float64Array(n), zs = new Float64Array(n);
  let derecha = -Infinity, izquierda = Infinity, arriba = -Infinity, abajo = Infinity;
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    const px = posiciones[j] - centro.x, py = posiciones[j + 1] - centro.y, pz = posiciones[j + 2] - centro.z;
    // Coordenadas de cámara: x a la derecha, y arriba, z hacia la cámara.
    const x = px * cg - pz * sg;
    const y = -px * sg * se + py * ce - pz * cg * se;
    const z = px * sg * ce + py * se + pz * cg * ce;
    xs[i] = x; ys[i] = y; zs[i] = z;
    if (x < xMin) xMin = x;
    if (x > xMax) xMax = x;
    if (y < yMin) yMin = y;
    if (y > yMax) yMax = y;
    if (x + th * z > derecha) derecha = x + th * z;
    if (x - th * z < izquierda) izquierda = x - th * z;
    if (y + tv * z > arriba) arriba = y + tv * z;
    if (y - tv * z < abajo) abajo = y - tv * z;
  }
  const distancia = Math.max((derecha - izquierda) / (2 * th), (arriba - abajo) / (2 * tv));
  if (!(Number.isFinite(distancia) && distancia > 0)) return null;
  const dx = centrar(xs, zs, distancia, xMin, xMax), dy = centrar(ys, zs, distancia, yMin, yMax);
  const objetivo = { x: centro.x + dx * cg - dy * sg * se, y: centro.y + dy * ce, z: centro.z - dx * sg - dy * cg * se };
  return { objetivo, distancia };
}

/**
 * Objetivo y distancia de una cámara con 50° de campo visual vertical.
 * Solo con la caja: objetivo en su centro y distancia para que entre su esfera envolvente (deja margen de sobra).
 * Con `posiciones`: la menor distancia con la que esos vértices llenan el lienzo mirando desde (giro, elevacion).
 * Con una caja sin tamaño (malla vacía) la distancia es 1, para no dejar la cámara sobre el objetivo.
 * @param {{min:number[], max:number[]}} caja
 * @param {{posiciones?:Float32Array|null, aspecto?:number, giro?:number, elevacion?:number, margen?:number}} [opciones]
 *   aspecto: ancho / alto del lienzo; margen: 1.05 deja libre alrededor de un 5 %
 * @returns {{objetivo:{x:number, y:number, z:number}, distancia:number}}
 */
export function encuadre(caja, { posiciones = null, aspecto = 1, giro = 0, elevacion = 0, margen = 1.05 } = {}) {
  const { min, max } = caja;
  const radio = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2;
  const objetivo = { x: (min[0] + max[0]) / 2, y: (min[1] + max[1]) / 2, z: (min[2] + max[2]) / 2 };
  if (posiciones !== null) {
    const ajustado = ajustarAVertices(objetivo, posiciones, { aspecto, giro, elevacion, margen });
    if (ajustado !== null) return ajustado;
  }
  const distancia = radio > 0 ? radio / Math.sin((CAMPO_VISUAL / 2) * Math.PI / 180) : 1;
  return { objetivo, distancia };
}
