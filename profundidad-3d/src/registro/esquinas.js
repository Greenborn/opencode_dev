// Esquinas de Shi-Tomasi. Tarea T04 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';
import { validarPlano } from '../nucleo/imagen.js';

// Menor autovalor mínimo (Sobel sin normalizar, al cuadrado): descarta zonas lisas y restos de redondeo.
const RESPUESTA_MINIMA = 1;

/**
 * Uso interno de registro/: suavizado separable con el núcleo 1-4-6-4-1, borde replicado.
 * @param {Uint8Array|Float32Array} datos
 * @returns {Float32Array}
 */
export function suavizarBinomial(datos, ancho, alto) {
  const filas = new Float32Array(ancho * alto), salida = new Float32Array(ancho * alto);
  const ux = ancho - 1, uy = alto - 1;
  for (let y = 0; y < alto; y++) {
    const f = y * ancho;
    for (let x = 0; x < ancho; x++) {
      const a = x > 1 ? x - 2 : 0, b = x > 0 ? x - 1 : 0, c = x < ux ? x + 1 : ux, d = x < ux - 1 ? x + 2 : ux;
      filas[f + x] = (datos[f + a] + datos[f + d] + 4 * (datos[f + b] + datos[f + c]) + 6 * datos[f + x]) * 0.0625;
    }
  }
  for (let y = 0; y < alto; y++) {
    const f = y * ancho;
    const a = (y > 1 ? y - 2 : 0) * ancho, b = (y > 0 ? y - 1 : 0) * ancho;
    const c = (y < uy ? y + 1 : uy) * ancho, d = (y < uy - 1 ? y + 2 : uy) * ancho;
    for (let x = 0; x < ancho; x++) {
      salida[f + x] = (filas[a + x] + filas[d + x] + 4 * (filas[b + x] + filas[c + x]) + 6 * filas[f + x]) * 0.0625;
    }
  }
  return salida;
}

// Menor autovalor del tensor de estructura suavizado, por píxel.
function respuestas(gris) {
  const { ancho, alto } = gris;
  const s = suavizarBinomial(gris.datos, ancho, alto);
  let xx = new Float32Array(ancho * alto), yy = new Float32Array(ancho * alto), xy = new Float32Array(ancho * alto);
  for (let y = 1; y < alto - 1; y++) {
    for (let x = 1; x < ancho - 1; x++) {
      const i = y * ancho + x, n = i - ancho, m = i + ancho;
      const gx = s[n + 1] - s[n - 1] + 2 * (s[i + 1] - s[i - 1]) + s[m + 1] - s[m - 1];
      const gy = s[m - 1] - s[n - 1] + 2 * (s[m] - s[n]) + s[m + 1] - s[n + 1];
      xx[i] = gx * gx;
      yy[i] = gy * gy;
      xy[i] = gx * gy;
    }
  }
  xx = suavizarBinomial(xx, ancho, alto);
  yy = suavizarBinomial(yy, ancho, alto);
  xy = suavizarBinomial(xy, ancho, alto);
  const r = new Float32Array(ancho * alto);
  for (let i = 0; i < r.length; i++) {
    const media = 0.5 * (xx[i] + yy[i]), dif = 0.5 * (xx[i] - yy[i]);
    r[i] = media - Math.sqrt(dif * dif + xy[i] * xy[i]);
  }
  return r;
}

// Vértice de la parábola por (-1, a), (0, m), (1, b), acotado a ±0,5.
function vertice(a, m, b) {
  const den = a - 2 * m + b;
  if (den >= 0) return 0;
  const v = 0.5 * (a - b) / den;
  return v < -0.5 ? -0.5 : v > 0.5 ? 0.5 : v;
}

// Máximo local en 5 x 5; ante un empate gana el primero en orden de lectura.
function esMaximo(r, i, ancho) {
  const v = r[i];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const desplazamiento = dy * ancho + dx;
      if (desplazamiento < 0 ? r[i + desplazamiento] >= v : desplazamiento > 0 && r[i + desplazamiento] > v) return false;
    }
  }
  return true;
}

/**
 * Esquinas repartidas por celdas, ordenadas de mayor a menor respuesta, con posición subpíxel.
 * @param {import('../nucleo/mapas.js').ImagenGris} gris
 * @param {Object} [opciones]
 * @param {number} [opciones.maximo] cantidad máxima de esquinas
 * @param {number} [opciones.celda] lado en px de las celdas del cupo
 * @param {number} [opciones.margen] distancia mínima al borde (nunca menor que 3)
 * @returns {{cantidad:number, x:Float32Array, y:Float32Array}}
 */
export function detectarEsquinas(gris, { maximo = 1500, celda = 16, margen = 20 } = {}) {
  validarPlano(gris, 'gris', [Uint8Array]);
  for (const [clave, valor, minimo] of [['maximo', maximo, 1], ['celda', celda, 1], ['margen', margen, 0]]) {
    if (!Number.isInteger(valor) || valor < minimo) {
      throw new ErrorProfundidad('OPCION_INVALIDA', `${clave} debe ser un entero mayor o igual que ${minimo}`, { clave });
    }
  }
  const { ancho, alto } = gris;
  const borde = Math.max(3, margen);
  const x1 = ancho - 1 - borde, y1 = alto - 1 - borde;
  if (x1 < borde || y1 < borde) return { cantidad: 0, x: new Float32Array(0), y: new Float32Array(0) };

  const r = respuestas(gris);
  const candidatos = [];
  for (let y = borde; y <= y1; y++) {
    for (let x = borde; x <= x1; x++) {
      const i = y * ancho + x;
      if (r[i] > RESPUESTA_MINIMA && esMaximo(r, i, ancho)) candidatos.push(i);
    }
  }
  candidatos.sort((a, b) => r[b] - r[a] || a - b);

  const columnas = Math.floor((x1 - borde) / celda) + 1, renglones = Math.floor((y1 - borde) / celda) + 1;
  // Cupo del doble del reparto parejo: deja que las celdas con textura compensen a las lisas.
  const cupo = Math.max(1, Math.ceil(2 * maximo / (columnas * renglones)));
  const usados = new Int32Array(columnas * renglones);
  // Reparto por turnos: primero la mejor de cada celda, luego la segunda, etc. Así las zonas oscuras o de poco
  // contraste no quedan sin esquinas frente a las de respuesta alta.
  const turnos = [];
  for (const i of candidatos) {
    const x = i % ancho, y = (i - x) / ancho;
    const c = Math.floor((y - borde) / celda) * columnas + Math.floor((x - borde) / celda);
    const t = usados[c];
    if (t >= cupo) continue;
    usados[c]++;
    if (t === turnos.length) turnos.push([]);
    turnos[t].push(i);
  }
  const elegidas = turnos.flat().slice(0, maximo).sort((a, b) => r[b] - r[a] || a - b);
  const cantidad = elegidas.length;
  const xs = new Float32Array(cantidad), ys = new Float32Array(cantidad);
  for (let k = 0; k < cantidad; k++) {
    const i = elegidas[k], x = i % ancho, y = (i - x) / ancho;
    xs[k] = x + vertice(r[i - 1], r[i], r[i + 1]);
    ys[k] = y + vertice(r[i - ancho], r[i], r[i + ancho]);
  }
  return { cantidad, x: xs, y: ys };
}
