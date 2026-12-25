// Formato GBTM 1. Layout byte a byte en PLAN_MAPA_TILES.md, sección 5.10.
import { CELDAS_CHUNK } from '../nucleo/constantes.js';
import { validarModelo } from '../nucleo/modelo.js';

const PROYECCIONES = ['ortogonal', 'isometrica', 'hexagonal'];

/** Cantidad de tramos de celdas iguales. */
function contarTramos(datos) {
  let tramos = 1;
  for (let i = 1; i < CELDAS_CHUNK; i++) if (datos[i] !== datos[i - 1]) tramos++;
  return tramos;
}

/** Chunks no vacíos en el orden del índice, con la codificación más chica (ante empate, el número menor). */
function planificar(capas) {
  const lista = [];
  capas.forEach(({ chunks }, capa) => {
    for (const { cx, cy, datos } of chunks) {
      const tramos = contarTramos(datos);
      if (tramos === 1 && datos[0] === 0) continue;
      const codificacion = tramos === 1 ? 0 : tramos * 4 < CELDAS_CHUNK * 2 ? 2 : 1;
      const largo = codificacion === 0 ? 2 : codificacion === 2 ? tramos * 4 : CELDAS_CHUNK * 2;
      lista.push({ capa, cx, cy, datos, codificacion, largo });
    }
  });
  return lista.sort((a, b) => a.capa - b.capa || a.cy - b.cy || a.cx - b.cx);
}

function escribirChunk(vista, p, { datos, codificacion }) {
  if (codificacion === 0) vista.setUint16(p, datos[0], true);
  else if (codificacion === 1) for (let i = 0; i < CELDAS_CHUNK; i++) vista.setUint16(p + i * 2, datos[i], true);
  else {
    for (let i = 0, desde = 0; i < CELDAS_CHUNK; i++) {
      if (i + 1 < CELDAS_CHUNK && datos[i + 1] === datos[i]) continue;
      vista.setUint16(p, i + 1 - desde, true);
      vista.setUint16(p + 2, datos[i], true);
      p += 4;
      desde = i + 1;
    }
  }
}

/** @param {Object} modelo ModeloMapa (5.8); los chunks vacíos no se guardan @returns {ArrayBuffer} */
export function codificarMapa(modelo) {
  validarModelo(modelo);
  const { proyeccion, limites, capas, tilesets } = modelo;
  // El JSON es el modelo sin los chunks; idsLocales viaja como arreglo común.
  const json = new TextEncoder().encode(JSON.stringify({
    ...modelo,
    capas: capas.map(capa => ({ ...capa, chunks: undefined })),
    tilesets: tilesets.map(t => t.idsLocales === undefined ? t : { ...t, idsLocales: Array.from(t.idsLocales) }),
  }));
  const chunks = planificar(capas);
  const inicioDatos = 64 + chunks.length * 16;
  const inicioJson = chunks.reduce((total, c) => total + c.largo, inicioDatos);

  const buffer = new ArrayBuffer(inicioJson + json.length);
  const vista = new DataView(buffer);
  vista.setUint32(0, 0x4D544247, true);
  vista.setUint16(4, 1, true);
  vista.setUint8(8, PROYECCIONES.indexOf(proyeccion.tipo));
  vista.setUint8(9, proyeccion.eje === 'y' ? 1 : 0);
  vista.setUint8(10, proyeccion.indice === 'impar' ? 1 : 0);
  vista.setUint8(11, capas.length);
  vista.setFloat32(12, proyeccion.anchoTile, true);
  vista.setFloat32(16, proyeccion.altoTile, true);
  vista.setFloat32(20, proyeccion.lado, true);
  if (limites !== null) {
    vista.setInt32(24, limites.x, true);
    vista.setInt32(28, limites.y, true);
    vista.setInt32(32, limites.ancho, true);
    vista.setInt32(36, limites.alto, true);
  }
  vista.setUint32(40, chunks.length, true);
  vista.setUint32(44, 64, true);
  vista.setUint32(48, inicioDatos, true);
  vista.setUint32(52, inicioJson, true);
  vista.setUint32(56, json.length, true);

  let desde = 0;
  chunks.forEach((chunk, i) => {
    const p = 64 + i * 16;
    vista.setInt32(p, chunk.cx, true);
    vista.setInt32(p + 4, chunk.cy, true);
    vista.setUint32(p + 8, desde, true);
    vista.setUint16(p + 12, chunk.largo, true);
    vista.setUint8(p + 14, chunk.capa);
    vista.setUint8(p + 15, chunk.codificacion);
    escribirChunk(vista, inicioDatos + desde, chunk);
    desde += chunk.largo;
  });
  new Uint8Array(buffer, inicioJson).set(json);
  return buffer;
}
