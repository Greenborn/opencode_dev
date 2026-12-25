// Ortogonal cenital: mapa de 512 x 512 con cuatro capas, agua animada, volteos y edición con el puntero.
// Contrato de un escenario: PLAN_MAPA_TILES.md, sección 5.12.
import { MASCARA_ID, VOLTEO_D, VOLTEO_H, VOLTEO_V, empaquetarCelda, rotar90 } from '@greenborn/mapa-tiles';
import { ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { arteOrtogonal, TILES } from '../comun/arte.js';
import { crearBase } from '../comun/base.js';

const LADO = 512;
const PX = 16;
const CENTRO = 256;
/** Cada cuántos tiles pasa un camino. */
const CUADRA = 48;

/** Azar determinista de 0 a 1: el mismo mapa en cada carga. */
function azar(x, y, semilla) {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 461845907) ^ Math.imul(semilla + 1, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Ruido suavizado con una grilla de `paso` tiles. */
function ruido(x, y, paso, semilla) {
  const gx = Math.floor(x / paso), gy = Math.floor(y / paso);
  const fx = x / paso - gx, fy = y / paso - gy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = azar(gx, gy, semilla), b = azar(gx + 1, gy, semilla);
  const c = azar(gx, gy + 1, semilla), d = azar(gx + 1, gy + 1, semilla);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Zona de demostración sin decoración al azar, alrededor de la vista inicial. */
const esClaro = (x, y) => x >= CENTRO - 8 && x <= CENTRO + 8 && y >= CENTRO - 7 && y <= CENTRO + 9;
const esEstanque = (x, y) => x >= CENTRO - 5 && x <= CENTRO + 5 && y >= CENTRO + 2 && y <= CENTRO + 5;
const esCamino = (x, y) => x % CUADRA === 24 || y % CUADRA === 24;

function generar(mapa) {
  const total = LADO * LADO;
  const suelo = new Uint16Array(total), caminos = new Uint16Array(total);
  const objetos = new Uint16Array(total), copas = new Uint16Array(total);
  const volteo = (x, y) => (azar(x, y, 11) < 0.5 ? VOLTEO_H : 0);

  for (let y = 0; y < LADO; y++) {
    for (let x = 0; x < LADO; x++) {
      const i = y * LADO + x;
      const altura = ruido(x, y, 24, 1) * 0.75 + ruido(x, y, 7, 2) * 0.25;
      let tile;
      if (esEstanque(x, y)) tile = TILES.agua;
      else if (esClaro(x, y)) tile = TILES.pasto;
      else if (altura < 0.33) tile = TILES.agua;
      else if (altura < 0.38) tile = TILES.arena;
      else if (altura > 0.76) tile = TILES.piedra;
      else if (azar(x, y, 3) < 0.06) tile = TILES.pastoFlores;
      else if (ruido(x, y, 9, 4) > 0.66) tile = TILES.pastoAlto;
      else tile = TILES.pasto;
      suelo[i] = tile;

      if (!esClaro(x, y) && esCamino(x, y)) {
        // Máscara de vecinos del camino: N 1, E 2, S 4, O 8.
        const mascara = (esCamino(x, y - 1) ? 1 : 0) | (esCamino(x + 1, y) ? 2 : 0)
          | (esCamino(x, y + 1) ? 4 : 0) | (esCamino(x - 1, y) ? 8 : 0);
        caminos[i] = TILES.aristas16 + mascara;
        continue;
      }
      if (esClaro(x, y) || tile === TILES.agua) continue;
      const r = azar(x, y, 5);
      if (r < 0.015) objetos[i] = empaquetarCelda(TILES.roca, volteo(x, y));
      else if (r < 0.035) objetos[i] = empaquetarCelda(TILES.arbusto, volteo(x, y));
      else if (r < 0.04) objetos[i] = empaquetarCelda(TILES.flor, volteo(x, y));
      else if (r < 0.075 && y > 0 && ruido(x, y, 16, 6) > 0.5) {
        objetos[i] = TILES.tronco;
        copas[i - LADO] = empaquetarCelda(TILES.copa, volteo(x, y));
      }
    }
  }

  // Las ocho orientaciones de un mismo tile asimétrico: en cuatro columnas y dos filas.
  const orientaciones = [0, VOLTEO_H, VOLTEO_V, VOLTEO_H | VOLTEO_V,
    VOLTEO_D, VOLTEO_D | VOLTEO_H, VOLTEO_D | VOLTEO_V, VOLTEO_D | VOLTEO_H | VOLTEO_V];
  for (let k = 0; k < orientaciones.length; k++) {
    const x = CENTRO - 3 + (k & 3) * 2, y = CENTRO - 4 + (k >> 2) * 2;
    objetos[y * LADO + x] = empaquetarCelda(TILES.flecha, orientaciones[k]);
  }
  for (const x of [CENTRO - 6, CENTRO + 6]) objetos[CENTRO * LADO + x] = TILES.antorcha;
  objetos[CENTRO * LADO + CENTRO] = TILES.cartel;

  const datos = [suelo, caminos, objetos, copas];
  for (let capa = 0; capa < datos.length; capa++) mapa.escribirRect(capa, 0, 0, LADO, LADO, datos[capa]);
}

export async function iniciar(contexto) {
  const { fuente, animaciones } = arteOrtogonal();
  const base = await crearBase(contexto, {
    proyeccion: ortogonal({ anchoTile: PX, altoTile: PX }),
    atlas: { fuentes: [fuente], animaciones },
    capas: [{ nombre: 'suelo', opaca: true }, { nombre: 'caminos' }, { nombre: 'objetos' }, { nombre: 'copas' }],
    limites: { x: 0, y: 0, ancho: LADO, alto: LADO },
    camara: {
      x: (CENTRO + 0.5) * PX, y: (CENTRO + 0.5) * PX, zoom: 3, zoomMinimo: 0.25, zoomMaximo: 8,
      limites: { x0: 0, y0: 0, x1: LADO * PX, y1: LADO * PX }, pixelPerfecto: true,
    },
    velocidadTeclas: 500,
    crearPasadas: ({ mapa }) => {
      generar(mapa);
      return [];
    },
  });
  const { mapa } = base;
  const objetos = mapa.capa('objetos').indice, copas = mapa.capa('copas').indice;

  let herramienta = 'flecha';
  contexto.opciones.agregar({
    tipo: 'selector', etiqueta: 'Al tocar', valor: herramienta,
    lista: [
      { valor: 'flecha', texto: 'Poner o girar flecha' },
      { valor: 'agua', texto: 'Agua' },
      { valor: 'ladrillo', texto: 'Ladrillo' },
      { valor: 'borrar', texto: 'Borrar' },
    ],
    alCambiar: v => { herramienta = v; },
  });
  const informar = contexto.opciones.informe();
  informar(`${LADO} x ${LADO} tiles, ${mapa.capas.length} capas. Las flechas muestran las 8 orientaciones.`);

  base.alTocar(({ tx, ty }) => {
    if (tx < 0 || ty < 0 || tx >= LADO || ty >= LADO) return;
    if (herramienta === 'flecha') {
      const celda = mapa.obtenerCelda(objetos, tx, ty);
      mapa.fijarCelda(objetos, tx, ty, (celda & MASCARA_ID) === TILES.flecha ? rotar90(celda) : TILES.flecha);
    } else if (herramienta === 'borrar') {
      mapa.fijarCelda(objetos, tx, ty, 0);
    } else {
      mapa.fijarCelda(objetos, tx, ty, TILES[herramienta]);
    }
    mapa.fijarCelda(copas, tx, ty, 0);
    informar(`Tile cambiado: (${tx}, ${ty})`);
  });

  return base;
}
