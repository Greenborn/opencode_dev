// Datos de prueba con verdad exacta, para que las tareas de la oleada 1 no dependan de T03 (PLAN_PROFUNDIDAD_3D.md, T00).

/** Generador determinista (mulberry32). Devuelve una función que da números en [0, 1). */
export function crearAzar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Número con distribución normal estándar (Box-Muller). */
export function gaussiano(azar) {
  return Math.sqrt(-2 * Math.log(1 - azar())) * Math.cos(2 * Math.PI * azar());
}

/**
 * Textura gris de ruido suave, con detalle a dos escalas. Valores de 10 a 210 (admite exposición 1,2 sin saturar).
 * @returns {{ancho:number, alto:number, datos:Uint8Array}} ImagenGris
 */
export function texturaSuave(ancho, alto, semilla = 1) {
  const azar = crearAzar(semilla);
  const fino = new Float64Array(ancho * alto);
  for (let i = 0; i < fino.length; i++) fino[i] = azar() * 255;
  const celda = 8, gw = Math.ceil(ancho / celda) + 2, gh = Math.ceil(alto / celda) + 2;
  const grueso = new Float64Array(gw * gh);
  for (let i = 0; i < grueso.length; i++) grueso[i] = azar() * 255;
  const datos = new Uint8Array(ancho * alto);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      let suma = 0;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const xx = Math.min(ancho - 1, Math.max(0, x + i)), yy = Math.min(alto - 1, Math.max(0, y + j));
          suma += fino[yy * ancho + xx] * (2 - Math.abs(i)) * (2 - Math.abs(j));
        }
      }
      const gx = x / celda, gy = y / celda, ix = gx | 0, iy = gy | 0, fx = gx - ix, fy = gy - iy, p = iy * gw + ix;
      const bajo = (grueso[p] * (1 - fx) + grueso[p + 1] * fx) * (1 - fy) + (grueso[p + gw] * (1 - fx) + grueso[p + gw + 1] * fx) * fy;
      const v = 0.65 * (suma / 16) + 0.35 * bajo;
      datos[y * ancho + x] = Math.round(Math.min(210, Math.max(10, 110 + 1.8 * (v - 128))));
    }
  }
  return { ancho, alto, datos };
}

/**
 * Par ya rectificado con disparidad entera por zona y verdad exacta. El píxel (x, y) de la izquierda aparece en
 * (x - d, y) de la derecha; si varios caen en el mismo lugar gana el más cercano (mayor d). Lo que la izquierda
 * no ve se llena en la derecha con otra textura.
 * @param {{ancho:number, alto:number, disparidadDe:(x:number, y:number)=>number, semilla?:number}} opciones
 *   disparidadDe recibe coordenadas de la izquierda y devuelve un entero (puede ser negativo)
 * @returns {{izquierda, derecha, disparidad, visible}} dos ImagenGris, un Mapa con d en todos los píxeles de la
 *   izquierda y una Mascara con 1 donde el píxel también se ve en la derecha
 */
export function parDesplazado({ ancho, alto, disparidadDe, semilla = 1 }) {
  const izquierda = texturaSuave(ancho, alto, semilla);
  const derecha = texturaSuave(ancho, alto, semilla + 7919);
  const disparidad = { ancho, alto, datos: new Float32Array(ancho * alto) };
  const visible = { ancho, alto, datos: new Uint8Array(ancho * alto) };
  const ganador = new Int32Array(ancho);
  for (let y = 0; y < alto; y++) {
    const fila = y * ancho;
    ganador.fill(-1);
    for (let x = 0; x < ancho; x++) {
      const d = disparidadDe(x, y);
      if (!Number.isInteger(d)) throw new TypeError(`parDesplazado: disparidad no entera en (${x}, ${y}): ${d}`);
      disparidad.datos[fila + x] = d;
      const xd = x - d;
      if (xd >= 0 && xd < ancho && (ganador[xd] < 0 || d > disparidad.datos[fila + ganador[xd]])) ganador[xd] = x;
    }
    for (let xd = 0; xd < ancho; xd++) {
      if (ganador[xd] < 0) continue;
      derecha.datos[fila + xd] = izquierda.datos[fila + ganador[xd]];
      visible.datos[fila + ganador[xd]] = 1;
    }
  }
  return { izquierda, derecha, disparidad, visible };
}

const GRADOS = Math.PI / 180;

/** Giro (grados) y desplazamiento extra (y, z) de la cámara derecha en cada variante de la tabla de 5.7. */
export const VARIANTES_PRUEBA = Object.freeze({
  alineado: { giro: [0, 0, 0], desplazamiento: [0, 0] },
  vertical: { giro: [0, 0, 0], desplazamiento: [0.05, 0] },
  giro: { giro: [0, 0, 2], desplazamiento: [0, 0] },
  mano: { giro: [1, -2, 1.5], desplazamiento: [0.03, 0.03] },
  fuerte: { giro: [-2, 3, 5], desplazamiento: [-0.06, 0.05] },
});

/**
 * Puntos 3D proyectados en dos cámaras, sin imágenes. Cámara: x a la derecha, y hacia abajo, z hacia adelante.
 * La izquierda está en el origen; la derecha en (lineaBase, ty, tz) y ve Xd = Rz·Ry·Rx·(X - C).
 * @param {Object} opciones
 * @param {number} [opciones.cantidad]
 * @param {number[]} [opciones.giro] [rx, ry, rz] en grados
 * @param {number[]} [opciones.desplazamiento] [ty, tz]
 * @param {number} [opciones.ruido] sigma en px, sobre las cuatro coordenadas
 * @param {number} [opciones.falsos] fracción de pares con (xd, yd) al azar
 * @param {boolean} [opciones.plano] todos los puntos en un plano inclinado
 * @returns {{pares:Float64Array, limpios:Float64Array, esFalso:Uint8Array, profundidad:Float64Array,
 *   ancho:number, alto:number, focalPx:number, cx:number, cy:number, lineaBase:number}}
 *   `limpios` tiene la correspondencia verdadera (sin ruido) de cada par, incluso de los falsos
 */
export function puntosProyectados({ cantidad = 800, giro = [0, 0, 0], desplazamiento = [0, 0], ruido = 0, falsos = 0,
  plano = false, ancho = 640, alto = 480, focalPx = ancho, lineaBase = 0.35, semilla = 1 } = {}) {
  const azar = crearAzar(semilla);
  const [rx, ry, rz] = giro.map(g => g * GRADOS), [ty, tz] = desplazamiento;
  const ca = Math.cos(rx), sa = Math.sin(rx), cb = Math.cos(ry), sb = Math.sin(ry), cc = Math.cos(rz), sc = Math.sin(rz);
  const R = [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, -sb, cb * sa, cb * ca];
  const cx = (ancho - 1) / 2, cy = (alto - 1) / 2;
  const limpios = new Float64Array(4 * cantidad), pares = new Float64Array(4 * cantidad);
  const esFalso = new Uint8Array(cantidad), profundidad = new Float64Array(cantidad);
  let n = 0;
  for (let intento = 0; n < cantidad; intento++) {
    if (intento > 100 * cantidad) throw new Error('puntosProyectados: las cámaras casi no comparten campo visual');
    const xi = azar() * (ancho - 1), yi = azar() * (alto - 1);
    const u = (xi - cx) / focalPx, v = (yi - cy) / focalPx;
    const z = plano ? 5 / (1 - 0.3 * u + 0.2 * v) : 3 + 5 * azar();
    const X = u * z - lineaBase, Y = v * z - ty, Z = z - tz;
    const Zd = R[6] * X + R[7] * Y + R[8] * Z;
    const xd = focalPx * (R[0] * X + R[1] * Y + R[2] * Z) / Zd + cx;
    const yd = focalPx * (R[3] * X + R[4] * Y + R[5] * Z) / Zd + cy;
    if (Zd <= 0 || xd < 0 || xd > ancho - 1 || yd < 0 || yd > alto - 1) continue;
    limpios.set([xi, yi, xd, yd], 4 * n);
    profundidad[n] = z;
    n++;
  }
  for (let i = 0; i < cantidad; i++) {
    for (let k = 0; k < 4; k++) pares[4 * i + k] = limpios[4 * i + k] + ruido * gaussiano(azar);
    if (azar() < falsos) {
      esFalso[i] = 1;
      pares[4 * i + 2] = azar() * (ancho - 1);
      pares[4 * i + 3] = azar() * (alto - 1);
    }
  }
  return { pares, limpios, esFalso, profundidad, ancho, alto, focalPx, cx, cy, lineaBase };
}
