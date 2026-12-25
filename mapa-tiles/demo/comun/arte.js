// Arte procedural de la demo: todo se dibuja por código en lienzos, sin archivos ni licencias.
// Cada función devuelve lienzos nuevos y lo que necesita `cargarAtlas` para usarlos.
import { BLOB_47 } from '@greenborn/mapa-tiles/autotile';

/** Paleta única de la demo. */
export const PALETA = Object.freeze({
  pasto: '#5a9e4b', pastoClaro: '#72b85a', pastoOscuro: '#467f3e',
  tierra: '#9a6b42', tierraClara: '#b58456', tierraOscura: '#77502f',
  arena: '#dcc27c', arenaOscura: '#c2a660',
  piedra: '#8b929c', piedraClara: '#a9b0b9', piedraOscura: '#666d77',
  agua: '#3f7fc4', aguaClara: '#7fb6e8', aguaOscura: '#2f639e',
  ladrillo: '#b4533f', junta: '#d8b9a0',
  hoja: '#2f6b3a', hojaClara: '#4a8a4c', tronco: '#6b4a2b',
  techo: '#c4553f', techoClaro: '#d9775a', pared: '#d9c9a8', paredSombra: '#b3a283',
  oscuro: '#232a36', blanco: '#f2f4f7', amarillo: '#ffd45c', naranja: '#ff8a3d', rojo: '#d94b4b', piel: '#e8b98f',
});

const RGB = new Map();
function rgb(color) {
  let v = RGB.get(color);
  if (v === undefined) {
    const n = parseInt(color.slice(1), 16);
    v = [n >> 16, (n >> 8) & 255, n & 255];
    RGB.set(color, v);
  }
  return v;
}

/** Azar determinista: el mismo dibujo en cada carga. Devuelve de 0 a 1. */
function azar(x, y, semilla) {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 461845907) ^ Math.imul(semilla + 1, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const moteado = (base, claro, oscuro, semilla) => (x, y) => {
  const r = azar(x, y, semilla);
  return r > 0.9 ? claro : r < 0.1 ? oscuro : base;
};

function lienzo(ancho, alto) {
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  return c;
}

/**
 * Pinta un rectángulo píxel a píxel: `color(x, y)` en coordenadas locales devuelve un color o null (transparente).
 * Así los bordes son exactos (sin suavizado) y los rombos y hexágonos encajan sin rendijas.
 */
function pintar(ctx, ox, oy, ancho, alto, color) {
  const imagen = ctx.getImageData(ox, oy, ancho, alto), d = imagen.data;
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const c = color(x, y);
      if (c === null) continue;
      const k = (y * ancho + x) * 4, v = rgb(c);
      d[k] = v[0];
      d[k + 1] = v[1];
      d[k + 2] = v[2];
      d[k + 3] = 255;
    }
  }
  ctx.putImageData(imagen, ox, oy);
}

/** Hoja de tiles: `dibujos[i]` es la lista de capas de color del tile `i + 1`. */
function hoja(anchoTile, altoTile, columnas, dibujos) {
  const c = lienzo(columnas * anchoTile, Math.ceil(dibujos.length / columnas) * altoTile);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  dibujos.forEach((capas, i) => {
    for (const capa of capas) pintar(ctx, (i % columnas) * anchoTile, Math.floor(i / columnas) * altoTile, anchoTile, altoTile, capa);
  });
  return { origen: c, anchoTile, altoTile, cantidad: dibujos.length };
}

const animacion = (primero, cuadros, ms) => ({ id: primero, cuadros: Array.from({ length: cuadros }, (_, i) => ({ id: primero + i, ms })) });

// ---------- Ortogonal: 16 x 16 ----------

const agua = cuadro => (x, y) => {
  const onda = (x + cuadro * 4 + ((y >> 2) & 1) * 8) & 15;
  if ((y & 3) === 1 && onda < 5) return PALETA.aguaClara;
  if ((y & 3) === 2 && onda > 5 && onda < 9) return PALETA.aguaOscura;
  return PALETA.agua;
};

const dentro = (x, y, cx, cy, radio) => (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= radio * radio;

const llama = cuadro => (x, y) => {
  if (x >= 7 && x <= 8 && y >= 8) return PALETA.tronco;
  if (!dentro(x, y, 8, 6 - cuadro * 0.5, 3 + cuadro * 0.5)) return null;
  return dentro(x, y, 8, 7, 1.6) ? PALETA.amarillo : PALETA.naranja;
};

/** Zona de un blob: centro, brazos hacia los lados presentes y esquinas completas. Bits de `BLOB_47`. */
function zonaBlob(mascara, x, y) {
  const columna = x < 4 ? -1 : x > 11 ? 1 : 0, fila = y < 4 ? -1 : y > 11 ? 1 : 0;
  if (columna === 0 && fila === 0) return true;
  if (columna === 0) return (mascara & (fila < 0 ? 1 : 16)) !== 0;
  if (fila === 0) return (mascara & (columna < 0 ? 64 : 4)) !== 0;
  const bit = fila < 0 ? (columna < 0 ? 128 : 2) : (columna < 0 ? 32 : 8);
  return (mascara & bit) !== 0;
}

/** Pinta una zona con borde: oscuro donde la zona termina dentro del tile. */
const conBorde = (zona, relleno, borde) => (x, y) => {
  if (!zona(x, y)) return null;
  const orilla = (x > 0 && !zona(x - 1, y)) || (x < 15 && !zona(x + 1, y)) || (y > 0 && !zona(x, y - 1)) || (y < 15 && !zona(x, y + 1));
  return orilla ? borde : relleno(x, y);
};

/** Camino de 6 px desde el centro hacia cada lado presente (N 1, E 2, S 4, O 8). */
const zonaAristas = mascara => (x, y) => {
  const mx = x >= 5 && x <= 10, my = y >= 5 && y <= 10;
  if (mx && my) return true;
  if (mx) return (y < 5 && (mascara & 1) !== 0) || (y > 10 && (mascara & 4) !== 0);
  if (my) return (x > 10 && (mascara & 2) !== 0) || (x < 5 && (mascara & 8) !== 0);
  return false;
};

/** Dual-grid: cada cuadrante se llena si la celda de su esquina es del terreno (1 NO, 2 NE, 4 SE, 8 SO). */
const zonaEsquinas = mascara => (x, y) => {
  const bit = y < 8 ? (x < 8 ? 1 : 2) : (x < 8 ? 8 : 4);
  return (mascara & bit) !== 0 || dentro(x, y, 8, 8, 0);
};

/** Ids del juego de tiles ortogonal. Los rangos de autotiling empiezan en `blob47`, `aristas16` y `esquinas16`. */
export const TILES = Object.freeze({
  pasto: 1, pastoFlores: 2, pastoAlto: 3, tierra: 4, arena: 5, piedra: 6, adoquin: 7, ladrillo: 8,
  agua: 9, flor: 13, roca: 14, arbusto: 15, copa: 16, tronco: 17, cartel: 18, antorcha: 19,
  bloque: 21, unSentido: 22, subida45: 23, bajada45: 24, subidaBaja: 25, subidaAlta: 26, flecha: 27, escalera: 28,
  blob47: 29, aristas16: 76, esquinas16: 92,
});

/** Alturas izquierda y derecha (0 a 255) de las pendientes, para `formas.fijar(id, FORMA.PENDIENTE, ...)`. */
export const PENDIENTES = Object.freeze({
  [TILES.subida45]: [0, 255], [TILES.bajada45]: [255, 0], [TILES.subidaBaja]: [0, 128], [TILES.subidaAlta]: [128, 255],
});

const pendiente = (izquierda, derecha) => (x, y) => {
  const piso = 16 - (izquierda + (derecha - izquierda) * (x + 0.5) / 16);
  if (y + 0.5 < piso) return null;
  if (y + 0.5 < piso + 3) return PALETA.pasto;
  return azar(x, y, 4) < 0.15 ? PALETA.tierraOscura : PALETA.tierra;
};

/**
 * Terreno, agua animada, decoración transparente, piezas de plataformas y juegos de autotiling.
 * @returns {{fuente:Object, animaciones:Array}} `fuente` va en `fuentes` de `cargarAtlas`
 */
export function arteOrtogonal() {
  const P = PALETA;
  const pasto = moteado(P.pasto, P.pastoClaro, P.pastoOscuro, 1);
  const camino = moteado(P.tierraClara, P.arena, P.tierra, 7);
  const piedra = moteado(P.piedra, P.piedraClara, P.piedraOscura, 3);
  const flores = color => (x, y) => (azar(x >> 1, y >> 1, 9) > 0.88 ? color : null);
  const copa = (x, y) => (dentro(x, y, 8, 8, 7.5) ? (dentro(x, y, 6, 6, 3) ? P.hojaClara : P.hoja) : null);
  const dibujos = [
    [pasto],
    [pasto, flores(P.blanco)],
    [pasto, (x, y) => ((x & 3) === 1 && (y & 7) > 4 && azar(x, y >> 3, 2) > 0.4 ? P.pastoOscuro : null)],
    [moteado(P.tierra, P.tierraClara, P.tierraOscura, 4)],
    [moteado(P.arena, P.junta, P.arenaOscura, 5)],
    [piedra],
    [(x, y) => ((y & 7) === 0 || ((x + ((y >> 3) & 1) * 4) & 7) === 0 ? P.piedraOscura : P.piedraClara)],
    [(x, y) => ((y & 3) === 0 || ((x + ((y >> 2) & 1) * 4) & 7) === 0 ? P.junta : P.ladrillo)],
    ...[0, 1, 2, 3].map(c => [agua(c)]),
    [(x, y) => (dentro(x, y, 8, 8, 1.6) ? P.amarillo : dentro(x, y, 8, 5, 2) || dentro(x, y, 8, 11, 2) || dentro(x, y, 5, 8, 2) || dentro(x, y, 11, 8, 2) ? P.blanco : null)],
    [(x, y) => (dentro(x, y, 8, 10, 6) && y < 14 ? (x + y < 15 ? P.piedraClara : P.piedraOscura) : null)],
    [(x, y) => (dentro(x, y, 5, 10, 4) || dentro(x, y, 11, 10, 4) || dentro(x, y, 8, 7, 4.5) ? (azar(x, y, 6) > 0.75 ? P.hojaClara : P.hoja) : null)],
    [copa],
    [x => (x >= 6 && x <= 9 ? (x === 6 ? P.tierraOscura : P.tronco) : null)],
    [(x, y) => (x >= 2 && x <= 13 && y >= 3 && y <= 9 ? (y === 5 || y === 7 ? P.tierraOscura : P.tierraClara) : x >= 7 && x <= 8 && y > 9 ? P.tronco : null)],
    [llama(0)],
    [llama(1)],
    [(x, y) => (x === 0 || y === 0 ? P.piedraClara : x === 15 || y === 15 ? P.oscuro : piedra(x, y))],
    [(x, y) => (y < 3 ? P.tierraClara : y < 5 ? P.tierraOscura : y < 8 && (x === 2 || x === 13) ? P.tronco : null)],
    [pendiente(0, 16)],
    [pendiente(16, 0)],
    [pendiente(0, 8)],
    [pendiente(8, 16)],
    // Asimétrica a propósito: muestra los volteos y las rotaciones.
    [pasto, (x, y) => ((x >= 3 && x <= 5 && y >= 3 && y <= 13) || (y >= 3 && y <= 5 && x >= 3 && x <= 12) || (y >= 7 && y <= 9 && x >= 3 && x <= 9) ? P.amarillo : null)],
    [(x, y) => (x === 3 || x === 12 || ((y & 3) === 1 && x > 3 && x < 12) ? P.tronco : null)],
    ...Array.from(BLOB_47, m => [conBorde((x, y) => zonaBlob(m, x, y), camino, P.tierraOscura)]),
    ...Array.from({ length: 16 }, (_, m) => [conBorde(zonaAristas(m), piedra, P.oscuro)]),
    ...Array.from({ length: 15 }, (_, k) => [conBorde(zonaEsquinas(k + 1), moteado(P.arena, P.junta, P.arenaOscura, 5), P.arenaOscura)]),
  ];
  return {
    fuente: hoja(16, 16, 8, dibujos),
    animaciones: [animacion(TILES.agua, 4, 220), animacion(TILES.antorcha, 2, 160)],
  };
}

// ---------- Fondos para plataformas ----------

/**
 * Tres imágenes que se repiten sin costura en horizontal, para `pasadaImagen`.
 * @returns {{cielo:HTMLCanvasElement, montanas:HTMLCanvasElement, bosque:HTMLCanvasElement}}
 */
export function fondosPlataformas() {
  const cielo = lienzo(64, 256);
  const c = cielo.getContext('2d');
  const degradado = c.createLinearGradient(0, 0, 0, 256);
  degradado.addColorStop(0, '#5d8fd0');
  degradado.addColorStop(1, '#cfe4f5');
  c.fillStyle = degradado;
  c.fillRect(0, 0, 64, 256);

  // Ondas con períodos enteros en el ancho: el borde derecho continúa en el izquierdo.
  const silueta = (ancho, alto, altura, color) => {
    const l = lienzo(ancho, alto), ctx = l.getContext('2d');
    ctx.fillStyle = color;
    for (let x = 0; x < ancho; x++) {
      const y = Math.round(altura(x / ancho * Math.PI * 2));
      ctx.fillRect(x, y, 1, alto - y);
    }
    return l;
  };
  return {
    cielo,
    montanas: silueta(512, 160, a => 60 + 30 * Math.sin(2 * a) + 18 * Math.sin(5 * a + 1) + 8 * Math.sin(11 * a), '#7d93ad'),
    bosque: silueta(512, 96, a => 34 + 12 * Math.sin(3 * a) + 10 * Math.abs(Math.sin(24 * a)), '#3d6b52'),
  };
}

// ---------- Isométrico: rombo de 64 x 32 en imágenes de 64 x 96 ----------

/** Alto de la imagen de los tiles isométricos; el piso ocupa los 32 px de abajo. */
export const ALTO_ISOMETRICO = 96;

export const TILES_ISOMETRICOS = Object.freeze({
  pasto: 1, tierra: 2, agua: 3, piedra: 7, resalte: 8, casa: 9, edificio: 10, torre: 11, arbol: 12,
});

/** Posición dentro del rombo del piso: distancia al centro, 1 en el borde. */
const rombo = (x, y) => Math.abs(x + 0.5 - 32) / 32 + Math.abs(y + 0.5 - 80) / 16;

const piso = relleno => (x, y) => (rombo(x, y) <= 1 ? relleno(x, y) : null);

/** Prisma sobre una base de `ancho` x `ancho / 2` centrada en el piso, con techo y dos caras con ventanas. */
function prisma(ancho, altura) {
  const medio = ancho / 2, cuarto = ancho / 4;
  return (x, y) => {
    const dx = x + 0.5 - 32, borde = cuarto * (1 - Math.abs(dx) / medio);
    if (borde < 0) return null;
    const techo = 80 - altura, v = y + 0.5;
    if (v < techo - borde || v > 80 + borde) return null;
    if (v <= techo + borde) return dx + (v - techo) < 0 ? PALETA.techoClaro : PALETA.techo;
    const alturaEnCara = v - (techo + borde), columna = Math.abs(dx) | 0;
    if ((columna % 9) > 2 && (columna % 9) < 7 && columna < medio - 3 && (alturaEnCara % 14) > 4 && (alturaEnCara % 14) < 11 && alturaEnCara < altura - 5) {
      return PALETA.aguaClara;
    }
    return dx < 0 ? PALETA.pared : PALETA.paredSombra;
  };
}

/** @returns {{fuente:Object, animaciones:Array}} con `anclaY` por defecto, el piso queda sobre la celda */
export function arteIsometrico() {
  const P = PALETA;
  const pasto = moteado(P.pasto, P.pastoClaro, P.pastoOscuro, 1);
  const olas = cuadro => (x, y) => agua(cuadro)(x >> 1, y >> 1);
  const dibujos = [
    [piso(pasto)],
    [piso(moteado(P.tierra, P.tierraClara, P.tierraOscura, 4))],
    ...[0, 1, 2, 3].map(c => [piso(olas(c))]),
    [piso(moteado(P.piedra, P.piedraClara, P.piedraOscura, 3))],
    [(x, y) => (rombo(x, y) <= 1 && rombo(x, y) > 0.82 ? P.amarillo : null)],
    [piso(pasto), prisma(44, 22)],
    [piso(pasto), prisma(48, 44)],
    [piso(pasto), prisma(32, 62)],
    [piso(pasto), (x, y) => (x >= 30 && x <= 33 && y >= 60 && y <= 82 ? P.tronco : null),
      (x, y) => (dentro(x, y, 32, 52, 15) ? (dentro(x, y, 27, 47, 6) ? P.hojaClara : P.hoja) : null)],
  ];
  return { fuente: hoja(64, ALTO_ISOMETRICO, 4, dibujos), animaciones: [animacion(TILES_ISOMETRICOS.agua, 4, 220)] };
}

// ---------- Hexagonal ----------

/** `hex64 + mascara` es el tile de autotiling; los bits siguen el orden de `proyeccion.vecinos`. */
export const TILES_HEXAGONALES = Object.freeze({ pasto: 1, arena: 2, agua: 3, bosque: 4, montana: 5, resalte: 6, marca: 7, hex64: 8 });

// Dirección de cada vecino en grados de pantalla (0 = este, positivo hacia abajo).
const DIRECCIONES = { y: [-60, 0, 60, 120, 180, 240], x: [-90, -30, 30, 90, 150, 210] };

/** Medidas para `hexagonal({ ...medidasHexagonales(eje), eje, indice })`. `y`: punta arriba; `x`: lado plano arriba. */
export function medidasHexagonales(eje) {
  if (eje !== 'x' && eje !== 'y') throw new Error(`medidasHexagonales: eje debe ser "x" o "y" (${eje})`);
  return eje === 'y' ? { anchoTile: 32, altoTile: 36, lado: 18 } : { anchoTile: 36, altoTile: 32, lado: 18 };
}

/** @returns {{fuente:Object, animaciones:Array}} */
export function arteHexagonal(eje) {
  const P = PALETA;
  const { anchoTile: ancho, altoTile: alto, lado } = medidasHexagonales(eje);
  // `e`: 1 es el borde del hexágono.
  const borde = (x, y) => {
    const dx = Math.abs(x + 0.5 - ancho / 2), dy = Math.abs(y + 0.5 - alto / 2);
    const u = eje === 'y' ? dy : dx, v = eje === 'y' ? dx : dy;
    const largo = (eje === 'y' ? alto : ancho) / 2, corto = (eje === 'y' ? ancho : alto) / 2, punta = largo - lado / 2;
    return Math.max(v / corto, (u + punta * v / corto) / largo);
  };
  const hex = relleno => (x, y) => (borde(x, y) <= 1 ? relleno(x, y) : null);
  const contorno = color => (x, y) => (borde(x, y) <= 1 && borde(x, y) > 0.86 ? color : null);
  const pasto = moteado(P.pasto, P.pastoClaro, P.pastoOscuro, 1);
  const camino = mascara => (x, y) => {
    if (borde(x, y) > 1) return null;
    const px = x + 0.5 - ancho / 2, py = y + 0.5 - alto / 2;
    if (px * px + py * py <= 36) return P.tierraClara;
    for (let k = 0; k < 6; k++) {
      if ((mascara & (1 << k)) === 0) continue;
      const a = DIRECCIONES[eje][k] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      if (px * c + py * s >= 0 && Math.abs(py * c - px * s) <= 4) return P.tierraClara;
    }
    return null;
  };
  const cx = ancho / 2, cy = alto / 2;
  const dibujos = [
    [hex(pasto), contorno(P.pastoOscuro)],
    [hex(moteado(P.arena, P.junta, P.arenaOscura, 5)), contorno(P.arenaOscura)],
    ...[0].map(() => [hex(agua(0)), contorno(P.aguaOscura)]),
    [hex(pasto), contorno(P.pastoOscuro), (x, y) => (dentro(x, y, cx - 5, cy + 2, 6) || dentro(x, y, cx + 6, cy + 1, 5) || dentro(x, y, cx, cy - 5, 6) ? (azar(x, y, 6) > 0.75 ? P.hojaClara : P.hoja) : null)],
    [hex(pasto), contorno(P.pastoOscuro), (x, y) => {
      const h = y - (cy - 10), semi = h * 0.75;
      if (h < 0 || h > 19 || Math.abs(x + 0.5 - cx) > semi) return null;
      return h < 6 ? P.blanco : x < cx ? P.piedraClara : P.piedraOscura;
    }],
    [contorno(P.amarillo)],
    [(x, y) => (dentro(x, y, cx, cy, 5) ? P.blanco : null)],
    ...Array.from({ length: 64 }, (_, m) => [hex(pasto), contorno(P.pastoOscuro), camino(m)]),
  ];
  return { fuente: hoja(ancho, alto, 8, dibujos), animaciones: [] };
}

// ---------- Personaje ----------

const ANCHO_PERSONAJE = 16, ALTO_PERSONAJE = 24;
export const DIRECCION = Object.freeze({ abajo: 0, izquierda: 1, derecha: 2, arriba: 3 });
const CAMISAS = [PALETA.rojo, PALETA.agua, PALETA.amarillo];

/** Índice del marco de sprite (para `atlas.marcoDeSprite`): 3 colores, 4 direcciones, 4 cuadros. */
export function marcoPersonaje(direccion, cuadro, color = 0) {
  return (color * 4 + direccion) * 4 + cuadro;
}

function cuerpo(direccion, cuadro, camisa) {
  const P = PALETA;
  // Cuadros 1 y 3: una pierna adelante y el cuerpo un píxel arriba.
  const paso = cuadro === 1 ? 1 : cuadro === 3 ? -1 : 0, sube = paso === 0 ? 0 : 1;
  return (x, y) => {
    const v = y + sube;
    if (y >= 17 && y < 23) {
      const izquierda = x >= 4 && x <= 6 && y < 23 - (paso > 0 ? 2 : 0), derecha = x >= 9 && x <= 11 && y < 23 - (paso < 0 ? 2 : 0);
      if (izquierda || derecha) return P.oscuro;
    }
    if (v >= 2 && v <= 10 && x >= 4 && x <= 11) {
      if (v <= 4 || direccion === DIRECCION.arriba) return P.tronco;
      if (v === 7 && ((direccion === DIRECCION.abajo && (x === 6 || x === 9)) || (direccion === DIRECCION.izquierda && x === 5) || (direccion === DIRECCION.derecha && x === 10))) return P.oscuro;
      if ((direccion === DIRECCION.izquierda && x >= 9) || (direccion === DIRECCION.derecha && x <= 6)) return P.tronco;
      return P.piel;
    }
    if (v >= 11 && v <= 17 && x >= 3 && x <= 12) {
      if (x === 3 || x === 12) return v <= 14 ? camisa : P.piel;
      return camisa;
    }
    return null;
  };
}

/** @returns {{origen:HTMLCanvasElement, marcos:Array}} va en `sprites` de `cargarAtlas`; el apoyo son los pies */
export function artePersonaje() {
  const c = lienzo(ANCHO_PERSONAJE * 16, ALTO_PERSONAJE * CAMISAS.length);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const marcos = [];
  CAMISAS.forEach((camisa, color) => {
    for (let direccion = 0; direccion < 4; direccion++) {
      for (let cuadro = 0; cuadro < 4; cuadro++) {
        const x = (direccion * 4 + cuadro) * ANCHO_PERSONAJE, y = color * ALTO_PERSONAJE;
        pintar(ctx, x, y, ANCHO_PERSONAJE, ALTO_PERSONAJE, cuerpo(direccion, cuadro, camisa));
        marcos.push({ x, y, ancho: ANCHO_PERSONAJE, alto: ALTO_PERSONAJE });
      }
    }
  });
  return { origen: c, marcos };
}
