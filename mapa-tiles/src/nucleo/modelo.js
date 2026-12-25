// ModeloMapa: formato neutro (objetos planos y TypedArrays) entre importadores, formato binario y mapa.
// Contrato en PLAN_MAPA_TILES.md, sección 5.8.
import { BITS_CHUNK, CELDAS_CHUNK, ID_MAXIMO, MASCARA_ID, MASCARA_VOLTEO } from './constantes.js';
import { ErrorMapaTiles } from './errores.js';
import { crearMapa } from './mapa.js';

const RANGO = 1 << 24;                       // |tx|, |ty| < 2^24
const RANGO_CHUNK = RANGO >> BITS_CHUNK;
const CAPAS_MODELO = 255;                    // el binario guarda la cantidad en un byte
const FORMAS = ['rect', 'punto', 'elipse', 'poligono', 'linea', 'tile'];

function fallar(ruta, valor) {
  throw new ErrorMapaTiles('MODELO_INVALIDO', `${ruta} inválido (${String(valor).slice(0, 80)})`);
}
const objeto = (v, ruta) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fallar(ruta, v);
  return v;
};
/** Recorre una lista de objetos entregando cada uno con su ruta. */
function cada(v, ruta, fn) {
  if (!Array.isArray(v)) fallar(ruta, v);
  for (let i = 0; i < v.length; i++) fn(objeto(v[i], `${ruta}[${i}]`), `${ruta}[${i}]`);
}
function tipos(o, ruta, tipo, campos) {
  for (const campo of campos.split(' ')) {
    const v = o[campo];
    if (typeof v !== tipo || (tipo === 'number' && !Number.isFinite(v))) fallar(`${ruta}.${campo}`, v);
  }
}
function entero(v, ruta, minimo, maximo) {
  if (!Number.isInteger(v) || v < minimo || v > maximo) fallar(ruta, v);
}
const positivo = (v, ruta) => {
  if (!(Number.isFinite(v) && v > 0)) fallar(ruta, v);
};
const unoDe = (v, ruta, validos) => {
  if (!validos.includes(v)) fallar(ruta, v);
};

/** Valida un ModeloMapa y lanza ErrorMapaTiles('MODELO_INVALIDO') con la ruta del campo. @returns {Object} el mismo modelo */
export function validarModelo(modelo) {
  objeto(modelo, 'modelo');
  const p = objeto(modelo.proyeccion, 'proyeccion');
  unoDe(p.tipo, 'proyeccion.tipo', ['ortogonal', 'isometrica', 'hexagonal']);
  unoDe(p.eje, 'proyeccion.eje', ['x', 'y']);
  unoDe(p.indice, 'proyeccion.indice', ['par', 'impar']);
  positivo(p.anchoTile, 'proyeccion.anchoTile');
  positivo(p.altoTile, 'proyeccion.altoTile');
  if (!(Number.isFinite(p.lado) && p.lado >= 0)) fallar('proyeccion.lado', p.lado);

  if (modelo.limites !== null) {
    const l = objeto(modelo.limites, 'limites');
    entero(l.x, 'limites.x', 1 - RANGO, RANGO - 1);
    entero(l.y, 'limites.y', 1 - RANGO, RANGO - 1);
    entero(l.ancho, 'limites.ancho', 1, RANGO - l.x);
    entero(l.alto, 'limites.alto', 1, RANGO - l.y);
  }

  cada(modelo.capas, 'capas', (c, ruta) => {
    tipos(c, ruta, 'string', 'nombre');
    tipos(c, ruta, 'boolean', 'visible');
    tipos(c, ruta, 'number', 'opacidad parallaxX parallaxY desplazamientoX desplazamientoY');
    entero(c.tinte, `${ruta}.tinte`, 0, 0xffffff);
    objeto(c.propiedades, `${ruta}.propiedades`);
    const vistos = new Set();
    cada(c.chunks, `${ruta}.chunks`, (k, r) => {
      entero(k.cx, `${r}.cx`, 1 - RANGO_CHUNK, RANGO_CHUNK - 1);
      entero(k.cy, `${r}.cy`, 1 - RANGO_CHUNK, RANGO_CHUNK - 1);
      if (!(k.datos instanceof Uint16Array) || k.datos.length !== CELDAS_CHUNK) fallar(`${r}.datos`, k.datos?.length);
      vistos.add(`${k.cx},${k.cy}`);
    });
    if (vistos.size !== c.chunks.length) fallar(`${ruta}.chunks`, 'repetidos');
  });
  if (modelo.capas.length > CAPAS_MODELO) fallar('capas', modelo.capas.length);

  cada(modelo.imagenes, 'imagenes', (m, ruta) => {
    tipos(m, ruta, 'string', 'nombre ruta');
    tipos(m, ruta, 'boolean', 'repetirX repetirY');
    tipos(m, ruta, 'number', 'x y parallaxX parallaxY opacidad orden');
  });
  cada(modelo.tilesets, 'tilesets', (t, ruta) => {
    tipos(t, ruta, 'string', 'nombre ruta');
    tipos(t, ruta, 'number', 'margen espaciado');
    entero(t.primerId, `${ruta}.primerId`, 1, ID_MAXIMO);
    entero(t.cantidad, `${ruta}.cantidad`, 1, ID_MAXIMO + 1 - t.primerId);
    positivo(t.anchoTile, `${ruta}.anchoTile`);
    positivo(t.altoTile, `${ruta}.altoTile`);
    objeto(t.propiedades, `${ruta}.propiedades`);
    const locales = t.idsLocales;
    if (locales !== undefined && !(locales instanceof Uint32Array && locales.length === t.cantidad)) {
      fallar(`${ruta}.idsLocales`, locales);
    }
  });
  cada(modelo.animaciones, 'animaciones', (a, ruta) => {
    entero(a.id, `${ruta}.id`, 1, ID_MAXIMO);
    cada(a.cuadros, `${ruta}.cuadros`, (c, r) => {
      entero(c.id, `${r}.id`, 1, ID_MAXIMO);
      if (!(Number.isFinite(c.ms) && c.ms >= 0)) fallar(`${r}.ms`, c.ms);
    });
    if (a.cuadros.length === 0) fallar(`${ruta}.cuadros`, 'vacío');
  });
  cada(modelo.objetos, 'objetos', (o, ruta) => {
    tipos(o, ruta, 'string', 'nombre clase capa');
    tipos(o, ruta, 'number', 'id x y ancho alto rotacion');
    unoDe(o.forma, `${ruta}.forma`, FORMAS);
    entero(o.celda, `${ruta}.celda`, 0, 0xffff);
    if (!Array.isArray(o.puntos) || !o.puntos.every(Number.isFinite)) fallar(`${ruta}.puntos`, o.puntos);
    objeto(o.propiedades, `${ruta}.propiedades`);
  });
  objeto(modelo.propiedades, 'propiedades');
  if (!Array.isArray(modelo.avisos) || !modelo.avisos.every(a => typeof a === 'string')) fallar('avisos', modelo.avisos);
  return modelo;
}

/**
 * Reasigna los ids para conservar solo los tiles usados (y sus cuadros de animación). No modifica el modelo recibido.
 * Cada tileset que queda trae `idsLocales`: idsLocales[id - primerId] es el id local original.
 * @returns {{modelo:Object, idsOriginales:Uint32Array}} idsOriginales[nuevo] = viejo
 */
export function compactarModelo(modelo) {
  validarModelo(modelo);
  const usado = new Uint8Array(ID_MAXIMO + 1);
  for (const capa of modelo.capas) {
    for (const { datos } of capa.chunks) for (let i = 0; i < CELDAS_CHUNK; i++) usado[datos[i] & MASCARA_ID] = 1;
  }
  for (const { celda } of modelo.objetos) usado[celda & MASCARA_ID] = 1;
  usado[0] = 0;
  const directos = usado.slice();
  for (const { id, cuadros } of modelo.animaciones) {
    if (directos[id] === 1) for (const cuadro of cuadros) usado[cuadro.id] = 1;
  }

  const nuevos = new Uint16Array(ID_MAXIMO + 1), viejos = [0];
  for (let id = 1; id <= ID_MAXIMO; id++) if (usado[id] === 1) nuevos[id] = viejos.push(id) - 1;
  const convertir = celda => {
    const id = nuevos[celda & MASCARA_ID];
    return id === 0 ? 0 : id | (celda & MASCARA_VOLTEO);
  };

  const tilesets = [];
  for (const tileset of modelo.tilesets) {
    const locales = [], propiedades = [];
    let primerId = 0;
    for (let k = 0; k < tileset.cantidad; k++) {
      const nuevo = nuevos[tileset.primerId + k];
      if (nuevo === 0) continue;
      if (locales.length === 0) primerId = nuevo;
      if (Object.hasOwn(tileset.propiedades, k)) propiedades.push([locales.length, tileset.propiedades[k]]);
      locales.push(tileset.idsLocales === undefined ? k : tileset.idsLocales[k]);
    }
    if (locales.length === 0) continue;
    tilesets.push({
      ...tileset, primerId, cantidad: locales.length,
      propiedades: Object.fromEntries(propiedades), idsLocales: Uint32Array.from(locales),
    });
  }

  return {
    modelo: {
      ...modelo,
      capas: modelo.capas.map(capa => ({
        ...capa,
        chunks: capa.chunks.map(({ cx, cy, datos }) => ({ cx, cy, datos: datos.map(convertir) })),
      })),
      tilesets,
      animaciones: modelo.animaciones
        .filter(a => nuevos[a.id] !== 0 && a.cuadros.every(c => nuevos[c.id] !== 0))
        .map(a => ({ id: nuevos[a.id], cuadros: a.cuadros.map(c => ({ id: nuevos[c.id], ms: c.ms })) })),
      objetos: modelo.objetos.map(o => ({ ...o, celda: convertir(o.celda) })),
    },
    idsOriginales: Uint32Array.from(viejos),
  };
}

/** La proyección tiene que ser del tipo y las medidas del modelo. */
function exigirProyeccion(proyeccion, esperada) {
  if (typeof proyeccion !== 'object' || proyeccion === null) {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `falta la proyeccion (${proyeccion})`);
  }
  const { tipo, anchoTile, altoTile, lado, eje, indice } = esperada;
  let coincide = proyeccion.anchoTile === anchoTile && proyeccion.altoTile === altoTile;
  if (tipo === 'hexagonal') {
    // La escalonada es la hexagonal con lado 0; la topología distingue eje e índice.
    const enY = eje === 'y';
    coincide = coincide && proyeccion.topologia === `${lado === 0 ? 'esc' : 'hex'}${enY ? 'Y' : 'X'}-${indice}`
      && (enY ? proyeccion.C === (altoTile + lado) / 2 : proyeccion.A === anchoTile + lado);
  } else coincide = coincide && proyeccion.nombre === tipo;
  if (!coincide) {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `la proyeccion ${proyeccion.nombre} ${proyeccion.anchoTile} x ${proyeccion.altoTile} `
      + `no coincide con la del modelo (${JSON.stringify(esperada)})`);
  }
}

/**
 * @param {Object} modelo
 * @param {Object} opciones
 * @param {Object} opciones.proyeccion  debe coincidir con `modelo.proyeccion`
 * @param {Object|null} [opciones.atlas]  si se pasa, el mapa usa sus tablas de opacos y animados
 * @returns {Object} Mapa con capas y chunks cargados. La proyección la elige quien llama para no importar las demás.
 */
export function crearMapaDesdeModelo(modelo, { proyeccion, atlas = null }) {
  validarModelo(modelo);
  exigirProyeccion(proyeccion, modelo.proyeccion);
  const chunks = modelo.capas.reduce((total, capa) => total + capa.chunks.length, 0);
  const mapa = crearMapa({ proyeccion, limites: modelo.limites, chunksIniciales: Math.max(1, chunks) });
  if (atlas !== null) mapa.usarBanderas(atlas.opacos, atlas.animados);
  for (const {
    nombre, visible, opacidad, tinte, parallaxX, parallaxY, desplazamientoX, desplazamientoY, chunks: propios,
  } of modelo.capas) {
    const { indice } = mapa.agregarCapa({
      nombre, visible, opacidad, tinte, parallaxX, parallaxY, desplazamientoX, desplazamientoY,
    });
    for (const { cx, cy, datos } of propios) mapa.fijarChunk(indice, cx, cy, datos);
  }
  return mapa;
}
