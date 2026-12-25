// Hexagonal: tile bajo el puntero, sus vecinos y la distancia a un origen, con selectores de eje e índice.
// Contrato de un escenario: PLAN_MAPA_TILES.md, sección 5.12. Tarea T24.
// Parámetros de la URL: ?eje=x|y y ?indice=par|impar.
import { hexagonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearBase } from '../comun/base.js';
import { arteHexagonal, medidasHexagonales, TILES_HEXAGONALES as T } from '../comun/arte.js';
import { cajaDelMapa, seguirPuntero } from './isometrico.js';
import { selectoresEjeIndice } from './escalonado.js';

const TERRENO = 0, VECINOS = 1, RESALTE = 2;
const ANCHO = 28, ALTO = 24;

/** Relieve suave y determinista: agua, arena, pasto, bosque y montaña según la altura. */
function terreno(x, y) {
  const altura = Math.sin(x * 0.45) + Math.sin(y * 0.38 + 1.3) + Math.sin((x + y) * 0.21 + 0.6) + 0.5 * Math.sin((x - 2 * y) * 0.6);
  if (altura < -1.1) return T.agua;
  if (altura < -0.6) return T.arena;
  if (altura < 0.8) return T.pasto;
  if (altura < 1.7) return T.bosque;
  return T.montana;
}

export async function iniciar(contexto) {
  const { eje, indice } = selectoresEjeIndice(contexto.opciones);
  const proyeccion = hexagonal({ ...medidasHexagonales(eje), eje, indice });
  const { fuente, animaciones } = arteHexagonal(eje);
  const limites = cajaDelMapa(proyeccion, ANCHO, ALTO, 0);
  const base = await crearBase(contexto, {
    proyeccion,
    atlas: { fuentes: [fuente], animaciones },
    capas: [{ nombre: 'terreno' }, { nombre: 'vecinos' }, { nombre: 'resalte' }],
    limites: { x: 0, y: 0, ancho: ANCHO, alto: ALTO },
    camara: { x: (limites.x0 + limites.x1) / 2, y: (limites.y0 + limites.y1) / 2, zoom: 2, zoomMinimo: 0.5, zoomMaximo: 6, limites },
    velocidadTeclas: 360,
  });
  const { mapa } = base;
  for (let ty = 0; ty < ALTO; ty++) {
    for (let tx = 0; tx < ANCHO; tx++) mapa.fijarCelda(TERRENO, tx, ty, terreno(tx, ty));
  }

  const informar = contexto.opciones.informe();
  const vecinos = new Int32Array(16);
  const dentro = (tx, ty) => tx >= 0 && ty >= 0 && tx < ANCHO && ty < ALTO;
  // Origen: desde donde se mide. Cursor: el tile señalado.
  let origen = null, cursor = null;

  function marcar() {
    mapa.rellenar(VECINOS, 0, 0, ANCHO, ALTO, 0);
    mapa.rellenar(RESALTE, 0, 0, ANCHO, ALTO, 0);
    if (origen !== null) {
      mapa.fijarCelda(RESALTE, origen.tx, origen.ty, T.resalte);
      mapa.fijarCelda(VECINOS, origen.tx, origen.ty, T.marca);
    }
    if (cursor === null) {
      informar('Señalar o tocar un tile. Con mouse, el clic fija el origen; con el dedo, se mide entre dos toques.');
      return;
    }
    mapa.fijarCelda(RESALTE, cursor.tx, cursor.ty, T.resalte);
    const cantidad = proyeccion.vecinos(cursor.tx, cursor.ty, vecinos);
    let enMapa = 0;
    for (let k = 0; k < cantidad; k++) {
      const tx = vecinos[2 * k], ty = vecinos[2 * k + 1];
      if (!dentro(tx, ty)) continue;
      mapa.fijarCelda(VECINOS, tx, ty, T.marca);
      enMapa++;
    }
    const desde = origen === null
      ? 'sin origen'
      : `distancia desde (${origen.tx}, ${origen.ty}): ${proyeccion.distancia(origen.tx, origen.ty, cursor.tx, cursor.ty)}`;
    informar(`Tile (${cursor.tx}, ${cursor.ty}) · ${enMapa} vecinos · ${desde}`);
  }
  marcar();

  const puntero = seguirPuntero(contexto, base, ({ tx, ty }, tipo) => {
    const tile = dentro(tx, ty) ? { tx, ty } : null;
    if (tipo === 'puntero') {
      if (tile?.tx === cursor?.tx && tile?.ty === cursor?.ty) return;
    } else if (tile === null) {
      origen = null;
    } else if (tipo === 'clic') {
      origen = tile;
    } else {
      // Dedo: el toque anterior pasa a ser el origen del nuevo.
      origen = cursor;
    }
    cursor = tile;
    marcar();
  });

  return {
    ...base,
    actualizar(dt) {
      base.actualizar(dt);
      puntero.actualizar();
    },
    destruir() {
      puntero.destruir();
      base.destruir();
    },
  };
}
