// Mapa de Tiled: importa el mismo mapa desde .tmj y .tmx, lo convierte a GBTM, compara tamaños y dibuja el
// modelo que sale de decodificar el binario.
import { ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { importarTMJ } from '@greenborn/mapa-tiles/tiled';
import { importarTMX } from '@greenborn/mapa-tiles/tiled/tmx';
import { codificarMapa, decodificarMapa } from '@greenborn/mapa-tiles/binario';
import { crearBase } from '../comun/base.js';
import { arteOrtogonal } from '../comun/arte.js';
import textoTMJ from '../recursos/aldea.tmj?raw';
import textoTMX from '../recursos/aldea.tmx?raw';

/** ¿Los dos modelos tienen las mismas capas, chunks y celdas? */
function mismasCeldas(a, b) {
  return a.capas.length === b.capas.length && a.capas.every((capa, i) => {
    const otra = b.capas[i];
    return capa.nombre === otra.nombre && capa.chunks.length === otra.chunks.length && capa.chunks.every((chunk, k) => {
      const par = otra.chunks[k];
      return chunk.cx === par.cx && chunk.cy === par.cy && chunk.datos.every((celda, c) => celda === par.datos[c]);
    });
  });
}

/** Bytes comprimidos con gzip, o null si el navegador no tiene CompressionStream. */
async function bytesGzip(contenido) {
  if (typeof CompressionStream === 'undefined') return null;
  const flujo = new Blob([contenido]).stream().pipeThrough(new CompressionStream('gzip'));
  return (await new Response(flujo).arrayBuffer()).byteLength;
}

const tamano = bytes => `${bytes.toLocaleString('es')} B`;

export async function iniciar(contexto) {
  const { opciones } = contexto;
  const deTMJ = await importarTMJ(textoTMJ);
  const deTMX = await importarTMX(textoTMX);
  const binario = codificarMapa(deTMJ);
  const modelo = decodificarMapa(binario);
  const arte = arteOrtogonal();
  const { anchoTile, altoTile } = modelo.proyeccion;
  const ancho = modelo.limites.ancho * anchoTile, alto = modelo.limites.alto * altoTile;

  const base = await crearBase(contexto, {
    proyeccion: ortogonal({ anchoTile, altoTile }),
    // La imagen que nombra el mapa no existe como archivo: la demo la dibuja por código, con los mismos ids.
    atlas: { fuentes: [arte.fuente], animaciones: modelo.animaciones },
    capas: modelo.capas.map((capa, i) => ({
      nombre: capa.nombre, visible: capa.visible, opacidad: capa.opacidad, tinte: capa.tinte, opaca: i === 0,
    })),
    limites: modelo.limites,
    camara: { x: ancho / 2, y: alto / 2, zoom: 2, zoomMinimo: 0.5, limites: { x0: 0, y0: 0, x1: ancho, y1: alto } },
  });
  const { mapa } = base;
  modelo.capas.forEach((capa, i) => {
    for (const { cx, cy, datos } of capa.chunks) mapa.fijarChunk(i, cx, cy, datos);
  });

  const bytesJson = new DataView(binario).getUint32(56, true);
  const archivos = [
    ['.tmj (JSON)', new TextEncoder().encode(textoTMJ)],
    ['.tmx (XML)', new TextEncoder().encode(textoTMX)],
    ['GBTM', new Uint8Array(binario)],
  ];
  for (const [nombre, contenido] of archivos) {
    const informar = opciones.informe();
    const gzip = await bytesGzip(contenido);
    informar(`${nombre}: ${tamano(contenido.byteLength)}${gzip === null ? '' : ` · con gzip ${tamano(gzip)}`}`);
  }
  opciones.informe()(`Del GBTM, ${tamano(bytesJson)} son metadatos JSON y ${tamano(binario.byteLength - bytesJson)} cabecera, índice y celdas`);
  opciones.informe()(`.tmj y .tmx dan las mismas celdas: ${mismasCeldas(deTMJ, deTMX) ? 'sí' : 'NO'} · ida y vuelta por GBTM: ${mismasCeldas(deTMJ, modelo) ? 'sí' : 'NO'}`);
  opciones.informe()(`${modelo.limites.ancho} x ${modelo.limites.alto} tiles · ${modelo.capas.length} capas · ${modelo.animaciones.length} animaciones · ${modelo.objetos.length} objetos · ${modelo.avisos.length} avisos`);
  for (const aviso of modelo.avisos) opciones.informe()(`Aviso: ${aviso}`);

  mapa.capas.forEach(capa => {
    opciones.agregar({
      tipo: 'casilla', etiqueta: `Capa ${capa.nombre}`, valor: capa.visible,
      alCambiar: visible => {
        capa.visible = visible;
        mapa.version++;
      },
    });
  });

  return base;
}
