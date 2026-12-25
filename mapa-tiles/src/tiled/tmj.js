// Importador de Tiled en JSON. La conversión a ModeloMapa (5.8) la comparte el importador XML (tmx.js).
//
// Convenciones del modelo que produce:
// - `objetos[].rotacion` está en radianes, como en el lote de sprites.
// - En los objetos con tile, (x, y) es la esquina inferior izquierda de la imagen, también en isométrica.
// - Si hubo que compactar ids, cada tileset trae además `idsLocales` (Uint32Array):
//   idsLocales[id - primerId] es el id local original; `propiedades` usa la numeración nueva.
import {
  BITS_CHUNK, CAPAS_MAXIMAS, CELDAS_CHUNK, ID_MAXIMO, MASCARA_CHUNK, VOLTEO_D,
} from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';
import { CELDAS_MAXIMAS_BLOQUE, decodificarGids } from './datos.js';

const CELDAS_MAXIMAS_MAPA = 1 << 25;
const GID_MAXIMO = 1 << 22;          // tamaño máximo de la tabla gid → id
const COORDENADA_MAXIMA = 1 << 24;   // 5.1
const PROFUNDIDAD_MAXIMA = 64;
const MASCARA_GID = 0x0fffffff;
const ROTACION_120 = 0x10000000;
const IGNORADO = 0xffffffff;         // gid de un tileset que no se importa

const PROYECCIONES = { orthogonal: 'ortogonal', isometric: 'isometrica', staggered: 'hexagonal', hexagonal: 'hexagonal' };

const invalido = mensaje => new ErrorMapaTiles('TILED_INVALIDO', mensaje);
const esObjeto = v => typeof v === 'object' && v !== null && !Array.isArray(v);

function objeto(v, ruta) {
  if (!esObjeto(v)) throw invalido(`${ruta} debe ser un objeto (${v})`);
  return v;
}
function lista(v, ruta) {
  if (!Array.isArray(v)) throw invalido(`${ruta} debe ser una lista (${v})`);
  return v;
}
function numero(v, ruta) {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw invalido(`${ruta} debe ser un número (${v})`);
  return v;
}
function entero(v, ruta, minimo, maximo) {
  if (!Number.isInteger(v) || v < minimo || v > maximo) throw invalido(`${ruta} debe ser un entero entre ${minimo} y ${maximo} (${v})`);
  return v;
}

/** Texto JSON u objeto ya leído → objeto. Interno. */
export function leerJson(datos, ruta) {
  if (typeof datos !== 'string') return objeto(datos, ruta);
  try {
    return objeto(JSON.parse(datos.replace(/^\uFEFF/, '')), ruta);
  } catch (error) {
    console.log(`[mapa-tiles] JSON inválido en ${ruta}:`, error.message);
    if (error instanceof ErrorMapaTiles) throw error;
    throw invalido(`${ruta} no es JSON válido (${error.message}); los XML se importan con importarTMX`);
  }
}

function carpetaDe(ruta) {
  return ruta.slice(0, ruta.lastIndexOf('/') + 1);
}
/** Une la carpeta del tileset con la ruta de la imagen y resuelve los "." y "..". */
function unirRuta(carpeta, ruta) {
  if (/^([a-z][a-z0-9+.-]*:|\/)/i.test(ruta)) return ruta;
  const partes = [];
  for (const parte of (carpeta + ruta).split('/')) {
    if (parte === '.' || parte === '') continue;
    if (parte === '..' && partes.length > 0 && partes[partes.length - 1] !== '..') partes.pop();
    else partes.push(parte);
  }
  return (carpeta.startsWith('/') ? '/' : '') + partes.join('/');
}

function propiedades(origen, ruta) {
  if (origen === undefined) return {};
  // fromEntries define propiedades propias: un nombre como "__proto__" no toca el prototipo.
  return Object.fromEntries(lista(origen, ruta).map(p => [String(objeto(p, ruta).name), p.value]));
}

/** "#RRGGBB" o "#AARRGGBB" → { color, alfa }. */
function leerColor(texto, ruta) {
  const partes = /^#?([0-9a-f]{2})?([0-9a-f]{6})$/i.exec(texto);
  if (!partes) throw invalido(`${ruta}: color inválido (${texto})`);
  return { color: parseInt(partes[2], 16), alfa: partes[1] === undefined ? 1 : parseInt(partes[1], 16) / 255 };
}
function multiplicarColor(a, b) {
  const canal = d => Math.round(((a >> d) & 255) * ((b >> d) & 255) / 255) << d;
  return canal(16) | canal(8) | canal(0);
}

// ---------- tilesets ----------

async function leerTilesets(mapa, contexto) {
  const { resolver, leerTileset, avisos } = contexto;
  const { tilesets = [] } = mapa;
  const leidos = [];
  for (const [i, referencia] of lista(tilesets, 'tilesets').entries()) {
    const campo = `tilesets[${i}]`;
    const primerGid = entero(objeto(referencia, campo).firstgid, `${campo}.firstgid`, 1, GID_MAXIMO);
    let ts = referencia, carpeta = '';
    const { source } = referencia;
    if (source !== undefined) {
      if (typeof resolver !== 'function') {
        throw new ErrorMapaTiles('OPCION_INVALIDA', `el mapa usa el tileset externo "${source}" y no se pasó la opción resolver`);
      }
      const contenido = await resolver(String(source));
      if (contenido === undefined || contenido === null) throw invalido(`resolver no devolvió el tileset "${source}" (${contenido})`);
      ts = objeto(leerTileset(contenido, String(source)), String(source));
      carpeta = carpetaDe(String(source));
    }
    leidos.push({ ts, carpeta, primerGid, campo });
  }
  leidos.sort((a, b) => a.primerGid - b.primerGid);

  const conjuntos = [], animaciones = [], ignorados = [];
  let finAnterior = 1, total = 0;
  for (const { ts, carpeta, primerGid, campo } of leidos) {
    const { tiles = [], name: nombre = '', margin = 0, spacing = 0, image, tilecount } = ts;
    lista(tiles, `${campo}.tiles`);
    const anchoTile = numero(ts.tilewidth, `${campo}.tilewidth`), altoTile = numero(ts.tileheight, `${campo}.tileheight`);
    if (anchoTile <= 0 || altoTile <= 0) throw invalido(`${campo}: tamaño de tile inválido (${anchoTile} x ${altoTile})`);
    if (primerGid < finAnterior) throw invalido(`${campo}: firstgid ${primerGid} se superpone con el tileset anterior`);

    if (image === undefined) {
      if (!tiles.some(t => t.image !== undefined)) throw invalido(`${campo}: el tileset "${nombre}" no tiene imagen`);
      let largo = 0;
      for (const t of tiles) largo = Math.max(largo, entero(t.id, `${campo}.tiles.id`, 0, GID_MAXIMO) + 1);
      finAnterior = primerGid + largo;
      if (finAnterior > GID_MAXIMO) throw invalido(`${campo}: gid fuera de rango (${finAnterior})`);
      ignorados.push({ desde: primerGid, hasta: finAnterior });
      avisos.add(`tileset "${nombre}": los tilesets de imágenes sueltas se ignoran`);
      continue;
    }

    let cantidad = tilecount;
    if (cantidad === undefined) {
      const columnas = Math.floor((numero(ts.imagewidth, `${campo}.imagewidth`) - 2 * margin + spacing) / (anchoTile + spacing));
      const filas = Math.floor((numero(ts.imageheight, `${campo}.imageheight`) - 2 * margin + spacing) / (altoTile + spacing));
      cantidad = columnas * filas;
    }
    entero(cantidad, `${campo}.tilecount`, 1, GID_MAXIMO);
    finAnterior = primerGid + cantidad;
    if (finAnterior > GID_MAXIMO) throw invalido(`${campo}: gid fuera de rango (${finAnterior})`);

    if (Array.isArray(ts.wangsets) && ts.wangsets.length > 0) avisos.add(`tileset "${nombre}": los Wang sets se ignoran`);
    if (ts.tileoffset !== undefined) avisos.add(`tileset "${nombre}": tileoffset se ignora`);
    if (ts.transparentcolor !== undefined) avisos.add(`tileset "${nombre}": el color transparente se ignora`);
    if (ts.objectalignment !== undefined && ts.objectalignment !== 'unspecified') {
      avisos.add(`tileset "${nombre}": la alineación de objetos (objectalignment) se ignora`);
    }

    const primerId = total + 1;
    const porTile = new Map();
    for (const tile of tiles) {
      const id = entero(objeto(tile, `${campo}.tiles`).id, `${campo}.tiles.id`, 0, cantidad - 1);
      const props = propiedades(tile.properties, `${campo}.tiles[${id}].properties`);
      const clase = tile.class === undefined ? tile.type : tile.class;
      if (clase !== undefined && clase !== '' && !Object.hasOwn(props, 'clase')) props.clase = clase;
      if (Object.keys(props).length > 0) porTile.set(id, props);
      if (tile.objectgroup !== undefined) avisos.add(`tileset "${nombre}": las formas de colisión de los tiles se ignoran`);
      if (tile.animation !== undefined) {
        animaciones.push({
          id: primerId + id,
          cuadros: lista(tile.animation, `${campo}.animation`).map(c => ({
            id: primerId + entero(objeto(c, `${campo}.animation`).tileid, `${campo}.animation.tileid`, 0, cantidad - 1),
            ms: numero(c.duration, `${campo}.animation.duration`),
          })),
        });
      }
    }
    conjuntos.push({
      primerGid, porTile,
      salida: {
        nombre, ruta: unirRuta(carpeta, String(image)), primerId, cantidad, anchoTile, altoTile,
        margen: numero(margin, `${campo}.margin`), espaciado: numero(spacing, `${campo}.spacing`), propiedades: {},
      },
    });
    total += cantidad;
    if (total > GID_MAXIMO) throw invalido(`demasiados tiles en los tilesets (${total})`);
  }

  // Tablas directas: gid → id unificado, y si el id admite la rotación diagonal (tiles cuadrados).
  const tabla = new Uint32Array(finAnterior);
  const cuadrado = new Uint8Array(total + 1);
  for (const { desde, hasta } of ignorados) tabla.fill(IGNORADO, desde, hasta);
  for (const { primerGid, salida } of conjuntos) {
    for (let k = 0; k < salida.cantidad; k++) tabla[primerGid + k] = salida.primerId + k;
    if (salida.anchoTile === salida.altoTile) cuadrado.fill(1, salida.primerId, salida.primerId + salida.cantidad);
  }
  return { conjuntos, animaciones, tabla, cuadrado, total };
}

// ---------- capas ----------

async function leerBloque(origen, capa, ruta, contexto) {
  const ancho = entero(origen.width, `${ruta}.width`, 0, CELDAS_MAXIMAS_BLOQUE);
  const alto = entero(origen.height, `${ruta}.height`, 0, CELDAS_MAXIMAS_BLOQUE);
  const cantidad = ancho * alto;
  contexto.celdas += cantidad;
  if (cantidad > CELDAS_MAXIMAS_BLOQUE || contexto.celdas > CELDAS_MAXIMAS_MAPA) {
    throw invalido(`${ruta}: el mapa supera el máximo de celdas (${ancho} x ${alto})`);
  }
  const { x = 0, y = 0 } = origen;
  entero(x, `${ruta}.x`, 1 - COORDENADA_MAXIMA, COORDENADA_MAXIMA - ancho);
  entero(y, `${ruta}.y`, 1 - COORDENADA_MAXIMA, COORDENADA_MAXIMA - alto);
  const gids = await decodificarGids(origen.data, { codificacion: capa.encoding, compresion: capa.compression, cantidad });
  return { x, y, ancho, alto, gids };
}

async function recorrerCapas(capas, heredado, profundidad, contexto) {
  if (profundidad > PROFUNDIDAD_MAXIMA) throw invalido(`demasiados grupos anidados (${profundidad})`);
  const { avisos } = contexto;
  for (const [i, capa] of lista(capas, 'layers').entries()) {
    const ruta = `layers[${i}]`;
    const {
      type, name: nombre = '', visible = true, opacity = 1, tintcolor, offsetx = 0, offsety = 0, parallaxx = 1, parallaxy = 1,
    } = objeto(capa, ruta);
    const tinte = tintcolor === undefined ? { color: 0xffffff, alfa: 1 } : leerColor(tintcolor, `${ruta}.tintcolor`);
    const acumulado = {
      visible: heredado.visible && visible !== false,
      opacidad: heredado.opacidad * numero(opacity, `${ruta}.opacity`) * tinte.alfa,
      tinte: multiplicarColor(heredado.tinte, tinte.color),
      x: heredado.x + numero(offsetx, `${ruta}.offsetx`),
      y: heredado.y + numero(offsety, `${ruta}.offsety`),
      parallaxX: heredado.parallaxX * numero(parallaxx, `${ruta}.parallaxx`),
      parallaxY: heredado.parallaxY * numero(parallaxy, `${ruta}.parallaxy`),
    };
    if (type === 'group') {
      await recorrerCapas(capa.layers, acumulado, profundidad + 1, contexto);
    } else if (type === 'tilelayer') {
      const bloques = [];
      if (capa.chunks !== undefined) {
        for (const chunk of lista(capa.chunks, `${ruta}.chunks`)) {
          bloques.push(await leerBloque(objeto(chunk, `${ruta}.chunks`), capa, `${ruta}.chunks`, contexto));
        }
      } else {
        bloques.push(await leerBloque({ width: capa.width, height: capa.height, data: capa.data }, capa, ruta, contexto));
      }
      contexto.capas.push({
        bloques,
        salida: {
          nombre, visible: acumulado.visible, opacidad: acumulado.opacidad, tinte: acumulado.tinte,
          parallaxX: acumulado.parallaxX, parallaxY: acumulado.parallaxY,
          desplazamientoX: acumulado.x, desplazamientoY: acumulado.y,
          propiedades: propiedades(capa.properties, `${ruta}.properties`), chunks: [],
        },
      });
    } else if (type === 'objectgroup') {
      for (const o of lista(capa.objects, `${ruta}.objects`)) {
        contexto.objetos.push({ o: objeto(o, `${ruta}.objects`), capa: nombre, x: acumulado.x, y: acumulado.y });
      }
    } else if (type === 'imagelayer') {
      if (capa.image === undefined || capa.image === '') {
        avisos.add(`capa de imagen "${nombre}": sin imagen, se ignora`);
        continue;
      }
      if (acumulado.tinte !== 0xffffff) avisos.add(`capa de imagen "${nombre}": el tinte se ignora`);
      const { x = 0, y = 0, repeatx = false, repeaty = false } = capa;
      contexto.imagenes.push({
        nombre, ruta: unirRuta('', String(capa.image)),
        x: acumulado.x + numero(x, `${ruta}.x`), y: acumulado.y + numero(y, `${ruta}.y`),
        parallaxX: acumulado.parallaxX, parallaxY: acumulado.parallaxY,
        repetirX: repeatx === true, repetirY: repeaty === true,
        opacidad: acumulado.visible ? acumulado.opacidad : 0,
        orden: contexto.capas.length - 0.5,   // entre las capas de tiles que la rodean
      });
    } else {
      avisos.add(`capa "${nombre}": tipo desconocido (${type}), se ignora`);
    }
  }
}

// ---------- celdas y objetos ----------

function crearConversorDeGid(tilesets, hexagonal, avisos) {
  const { tabla, cuadrado } = tilesets;
  /** Devuelve el id unificado (0 si el tile no se importa) y deja el volteo en `conversor.volteo`. */
  function conversor(gid) {
    conversor.volteo = 0;
    const sinBanderas = gid & MASCARA_GID;
    if (sinBanderas === 0) return 0;
    const id = sinBanderas < tabla.length ? tabla[sinBanderas] : 0;
    if (id === IGNORADO) return 0;
    if (id === 0) throw invalido(`gid ${sinBanderas} no pertenece a ningún tileset`);
    let volteo = (gid >>> 29) << 13;
    if (hexagonal) {
      if ((gid & ROTACION_120) !== 0 || (volteo & VOLTEO_D) !== 0) avisos.add('las rotaciones de 60 y 120 grados en hexagonal se ignoran');
      volteo &= ~VOLTEO_D;
    } else if ((volteo & VOLTEO_D) !== 0 && cuadrado[id] === 0) {
      avisos.add('el volteo diagonal en tiles no cuadrados se ignora');
      volteo &= ~VOLTEO_D;
    }
    conversor.volteo = volteo;
    return id;
  }
  conversor.volteo = 0;
  return conversor;
}

/** Numeración nueva para que solo ocupen id los tiles usados. @returns {Uint32Array} viejo → nuevo (0 = sin usar) */
function compactar(tilesets, contexto, convertirGid) {
  const usado = new Uint8Array(tilesets.total + 1);
  for (const capa of contexto.capas) {
    for (const bloque of capa.bloques) {
      for (let i = 0; i < bloque.gids.length; i++) usado[convertirGid(bloque.gids[i])] = 1;
    }
  }
  for (const { o } of contexto.objetos) {
    if (o.gid !== undefined && o.template === undefined) usado[convertirGid(entero(o.gid, 'objeto.gid', 0, 0xffffffff))] = 1;
  }
  const directos = usado.slice();
  for (const animacion of tilesets.animaciones) {
    if (directos[animacion.id] === 1) for (const cuadro of animacion.cuadros) usado[cuadro.id] = 1;
  }
  const nuevos = new Uint32Array(tilesets.total + 1);
  let cantidad = 0;
  for (let id = 1; id <= tilesets.total; id++) if (usado[id] === 1) nuevos[id] = ++cantidad;
  if (cantidad > ID_MAXIMO) {
    throw new ErrorMapaTiles('TILED_NO_SOPORTADO', `el mapa usa ${cantidad} tiles distintos y el máximo es ${ID_MAXIMO}`);
  }
  return nuevos;
}

function armarChunks(bloques, convertirGid, nuevos) {
  const chunks = new Map();
  for (const { x, y, ancho, alto, gids } of bloques) {
    let actual = null, actualX = 0, actualY = 0, i = 0;
    for (let f = 0; f < alto; f++) {
      const ty = y + f, cy = ty >> BITS_CHUNK;
      for (let c = 0; c < ancho; c++, i++) {
        const id = convertirGid(gids[i]);
        if (id === 0) continue;
        const tx = x + c, cx = tx >> BITS_CHUNK;
        if (actual === null || cx !== actualX || cy !== actualY) {
          const clave = `${cx},${cy}`;
          actual = chunks.get(clave);
          if (actual === undefined) {
            actual = { cx, cy, datos: new Uint16Array(CELDAS_CHUNK) };
            chunks.set(clave, actual);
          }
          actualX = cx;
          actualY = cy;
        }
        actual.datos[((ty & MASCARA_CHUNK) << BITS_CHUNK) | (tx & MASCARA_CHUNK)] = (nuevos === null ? id : nuevos[id]) | convertirGid.volteo;
      }
    }
  }
  return [...chunks.values()].sort((a, b) => a.cy - b.cy || a.cx - b.cx);
}

function convertirObjeto({ o, capa, x: dx, y: dy }, proyeccion, convertirGid, nuevos, avisos) {
  const { id = 0, name: nombre = '', x = 0, y = 0, width = 0, height = 0, rotation = 0, gid } = o;
  const campo = `objeto ${id}`;
  if (o.template !== undefined) {
    avisos.add('los objetos creados con plantillas se ignoran');
    return null;
  }
  if (o.text !== undefined) {
    avisos.add('los objetos de texto se ignoran');
    return null;
  }
  if (o.capsule === true) {
    avisos.add('los objetos cápsula se ignoran');
    return null;
  }
  const isometrica = proyeccion.tipo === 'isometrica';
  const { anchoTile, altoTile } = proyeccion;
  // En isométrica, Tiled mide los dos ejes de los objetos en altos de tile.
  const mundoX = (a, b) => isometrica ? (a - b) / altoTile * anchoTile / 2 : a;
  const mundoY = (a, b) => isometrica ? (a + b) / 2 : b;

  let forma = 'rect', celda = 0, puntos = [];
  let ancho = numero(width, `${campo}.width`), alto = numero(height, `${campo}.height`);
  const rotacion = numero(rotation, `${campo}.rotation`) * Math.PI / 180;
  const ox = numero(x, `${campo}.x`), oy = numero(y, `${campo}.y`);
  let px = mundoX(ox, oy), py = mundoY(ox, oy);

  if (gid !== undefined) {
    forma = 'tile';
    const idTile = convertirGid(entero(gid, `${campo}.gid`, 0, 0xffffffff));
    if (idTile === 0) avisos.add('hay objetos con un tile que no se importa: quedan con celda vacía');
    else celda = (nuevos === null ? idTile : nuevos[idTile]) | convertirGid.volteo;
    if (isometrica) {   // Tiled ancla abajo al centro: se pasa a abajo a la izquierda, girando con el objeto
      px -= Math.cos(rotacion) * ancho / 2;
      py -= Math.sin(rotacion) * ancho / 2;
    }
  } else {
    const trazo = o.polygon === undefined ? o.polyline : o.polygon;
    if (trazo !== undefined) {
      forma = o.polygon === undefined ? 'linea' : 'poligono';
      puntos = lista(trazo, `${campo}.points`).flatMap(p => {
        const a = numero(objeto(p, campo).x, `${campo}.points.x`), b = numero(p.y, `${campo}.points.y`);
        return [mundoX(a, b), mundoY(a, b)];
      });
    } else if (o.point === true) forma = 'punto';
    else if (o.ellipse === true) forma = 'elipse';
    if (isometrica && (forma === 'rect' || forma === 'elipse') && (ancho !== 0 || alto !== 0)) {
      avisos.add('en isométrica, ancho y alto de rectángulos y elipses quedan en unidades de Tiled');
    }
  }
  const clase = o.class === undefined ? o.type : o.class;
  return {
    id, nombre, clase: clase === undefined ? '' : clase, capa, forma, x: px + dx, y: py + dy, ancho, alto, rotacion, celda, puntos,
    propiedades: propiedades(o.properties, `${campo}.properties`),
  };
}

function leerProyeccion(mapa) {
  const { orientation } = mapa;
  if (!Object.hasOwn(PROYECCIONES, orientation)) {
    throw new ErrorMapaTiles('TILED_NO_SOPORTADO', `orientación desconocida (${orientation})`);
  }
  const anchoTile = numero(mapa.tilewidth, 'tilewidth'), altoTile = numero(mapa.tileheight, 'tileheight');
  if (anchoTile <= 0 || altoTile <= 0) throw invalido(`tamaño de tile inválido (${anchoTile} x ${altoTile})`);
  const proyeccion = { tipo: PROYECCIONES[orientation], anchoTile, altoTile, lado: 0, eje: 'y', indice: 'impar' };
  if (proyeccion.tipo === 'hexagonal') {
    const { staggeraxis, staggerindex } = mapa;
    if (staggeraxis !== 'x' && staggeraxis !== 'y') throw invalido(`staggeraxis inválido (${staggeraxis})`);
    if (staggerindex !== 'odd' && staggerindex !== 'even') throw invalido(`staggerindex inválido (${staggerindex})`);
    proyeccion.eje = staggeraxis;
    proyeccion.indice = staggerindex === 'odd' ? 'impar' : 'par';
    if (orientation === 'hexagonal') proyeccion.lado = numero(mapa.hexsidelength, 'hexsidelength');
  }
  return proyeccion;
}

/**
 * Conversión de un mapa de Tiled con la forma del JSON a ModeloMapa. Interno: la usan importarTMJ e importarTMX.
 * @param {Object} mapa
 * @param {{resolver?:Function, leerTileset:(contenido:any, ruta:string)=>Object}} opciones
 */
export async function convertirMapa(mapa, { resolver, leerTileset }) {
  const avisos = new Set();
  const contexto = { resolver, leerTileset, avisos, celdas: 0, capas: [], imagenes: [], objetos: [] };
  const proyeccion = leerProyeccion(objeto(mapa, 'mapa'));

  const { renderorder, parallaxoriginx = 0, parallaxoriginy = 0, backgroundcolor, infinite = false } = mapa;
  if (renderorder !== undefined && renderorder !== 'right-down') avisos.add(`renderorder "${renderorder}" se ignora: se dibuja right-down`);
  if (parallaxoriginx !== 0 || parallaxoriginy !== 0) avisos.add('el origen de parallax se ignora');
  if (backgroundcolor !== undefined) avisos.add('el color de fondo del mapa se ignora');
  const limites = infinite === true ? null : {
    x: 0, y: 0,
    ancho: entero(mapa.width, 'width', 1, COORDENADA_MAXIMA - 1),
    alto: entero(mapa.height, 'height', 1, COORDENADA_MAXIMA - 1),
  };

  const tilesets = await leerTilesets(mapa, contexto);
  const raiz = { visible: true, opacidad: 1, tinte: 0xffffff, x: 0, y: 0, parallaxX: 1, parallaxY: 1 };
  await recorrerCapas(mapa.layers, raiz, 0, contexto);
  if (contexto.capas.length > CAPAS_MAXIMAS) avisos.add(`el mapa tiene más de ${CAPAS_MAXIMAS} capas de tiles`);

  const convertirGid = crearConversorDeGid(tilesets, mapa.orientation === 'hexagonal', avisos);
  const nuevos = tilesets.total > ID_MAXIMO ? compactar(tilesets, contexto, convertirGid) : null;

  const capas = contexto.capas.map(({ bloques, salida }) => {
    salida.chunks = armarChunks(bloques, convertirGid, nuevos);
    return salida;
  });
  const objetos = contexto.objetos
    .map(o => convertirObjeto(o, proyeccion, convertirGid, nuevos, avisos))
    .filter(o => o !== null);

  const salidaTilesets = [];
  for (const { salida, porTile } of tilesets.conjuntos) {
    if (nuevos === null) {
      salida.propiedades = Object.fromEntries(porTile);
    } else {
      const locales = [], props = [];
      let primerId = 0;
      for (let k = 0; k < salida.cantidad; k++) {
        const nuevo = nuevos[salida.primerId + k];
        if (nuevo === 0) continue;
        if (locales.length === 0) primerId = nuevo;
        if (porTile.has(k)) props.push([locales.length, porTile.get(k)]);
        locales.push(k);
      }
      if (locales.length === 0) continue;
      Object.assign(salida, { primerId, cantidad: locales.length, propiedades: Object.fromEntries(props), idsLocales: Uint32Array.from(locales) });
    }
    salidaTilesets.push(salida);
  }

  let animaciones = tilesets.animaciones;
  if (nuevos !== null) {
    animaciones = animaciones
      .filter(a => nuevos[a.id] !== 0 && a.cuadros.every(c => nuevos[c.id] !== 0))
      .map(a => ({ id: nuevos[a.id], cuadros: a.cuadros.map(c => ({ id: nuevos[c.id], ms: c.ms })) }));
  }

  return {
    proyeccion, limites, capas, imagenes: contexto.imagenes, tilesets: salidaTilesets, animaciones, objetos,
    propiedades: propiedades(mapa.properties, 'properties'), avisos: [...avisos],
  };
}

/**
 * @param {string|Object} datos  texto o JSON ya leído
 * @param {{resolver?:(ruta:string)=>Promise<string|Object>}} [opciones]  para los tilesets externos
 * @returns {Promise<Object>} ModeloMapa (5.8), con `avisos` por cada característica ignorada
 */
export async function importarTMJ(datos, { resolver } = {}) {
  return convertirMapa(leerJson(datos, 'el mapa'), { resolver, leerTileset: leerJson });
}
