// Lectura del exportable de DaFont (formato "dafont-export").
//
// El contrato del contenedor (rutas y manifiesto) se valida de forma estricta. En cambio, los
// nombres de los campos del catálogo se buscan entre varias alternativas: son solo descriptivos
// y, si faltan, se completan con los datos del propio archivo tipográfico.
import { ErrorFuentes } from './errores.js';

const MANIFIESTO = 'indice_export.json';
const OBLIGATORIOS = ['indice.json', 'categorias.json', 'descargas.json'];
const JSON_MAX = 128 * 1024 * 1024;
const VISTA_MAX = 10 * 1024 * 1024;

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const segmento = (id, reemplazo) => String(id).replace(/[^a-zA-Z0-9._-]+/g, reemplazo);

/** Primer texto disponible entre varias claves. Acepta strings, números, listas y { nombre }. */
function texto(objeto, claves) {
  for (const clave of claves) {
    let valor = objeto?.[clave];
    if (Array.isArray(valor)) [valor] = valor;
    if (esObjeto(valor)) valor = valor.nombre ?? valor.name ?? valor.titulo ?? valor.id;
    if (typeof valor === 'number') valor = String(valor);
    if (typeof valor === 'string' && valor.trim()) return valor.trim();
  }
  return null;
}

/** Normaliza una colección de fuentes, sea lista o mapa por id, a pares [id, registro]. */
function registros(coleccion) {
  if (Array.isArray(coleccion)) {
    return coleccion.map((r) => (esObjeto(r) ? [texto(r, ['id', 'slug']), r] : [String(r), {}])).filter(([id]) => id);
  }
  if (esObjeto(coleccion)) return Object.entries(coleccion).map(([id, r]) => [id, esObjeto(r) ? r : {}]);
  return [];
}

/** Busca por id exacto y, si no, por el id normalizado como nombre de archivo (safeSegment). */
function indexar(pares) {
  const mapa = new Map();
  for (const [id, registro] of pares) {
    for (const clave of [id, segmento(id, '_'), segmento(id, '-'), segmento(id, '')]) {
      if (!mapa.has(clave)) mapa.set(clave, { id, registro });
    }
  }
  return mapa;
}

async function leerJson(zip, ruta) {
  const contenido = await zip.leer(ruta, JSON_MAX);
  try {
    return JSON.parse(contenido.toString('utf8'));
  } catch (error) {
    throw new ErrorFuentes('JSON_INVALIDO', `"${ruta}" no es un JSON válido: ${error.message}`);
  }
}

function compararManifiesto(zip, manifiesto) {
  const declarados = new Map(manifiesto.archivos.map((a) => [a.ruta, a.bytes]));
  const presentes = zip.rutas.filter((r) => r !== MANIFIESTO);
  const faltantes = [...declarados.keys()].filter((r) => r !== MANIFIESTO && !zip.tiene(r));
  const sobrantes = presentes.filter((r) => !declarados.has(r));
  const tamanoDistinto = presentes.filter((r) => declarados.has(r) && declarados.get(r) !== zip.bytes(r));
  const declarado = manifiesto.resumen?.contenido?.totalArchivos ?? null;
  // El total puede contar o no al propio manifiesto.
  const totalCoincide = declarado === presentes.length || declarado === presentes.length + 1;
  return {
    totalDeclarado: declarado,
    totalEncontrado: presentes.length,
    faltantes,
    sobrantes,
    tamanoDistinto,
    coincide: totalCoincide && faltantes.length + sobrantes.length + tamanoDistinto.length === 0,
  };
}

/**
 * Valida el contenedor y lee sus metadatos. No extrae las fuentes.
 * @param {Awaited<ReturnType<import('./zip.js').abrirZip>>} zip
 */
export async function leerExportable(zip) {
  if (!zip.tiene(MANIFIESTO)) {
    throw new ErrorFuentes('FORMATO_INVALIDO', `El ZIP no es un exportable de DaFont: falta ${MANIFIESTO}`);
  }
  const manifiesto = await leerJson(zip, MANIFIESTO);
  if (manifiesto?.formato !== 'dafont-export') {
    throw new ErrorFuentes('FORMATO_INVALIDO', 'El manifiesto no declara el formato "dafont-export"');
  }
  if (manifiesto.version === undefined || !Array.isArray(manifiesto.archivos) || !manifiesto.archivos.every(esObjeto)) {
    throw new ErrorFuentes('FORMATO_INVALIDO', 'El manifiesto no tiene "version" o la lista "archivos"');
  }
  const ausentes = OBLIGATORIOS.filter((r) => !zip.tiene(r));
  const rutasFuentes = zip.rutas.filter((r) => /^fuentes\/[^/]+\.zip$/i.test(r));
  if (rutasFuentes.length === 0) ausentes.push('fuentes/');
  if (ausentes.length > 0) {
    throw new ErrorFuentes('FORMATO_INVALIDO', `Al exportable le falta: ${ausentes.join(', ')}`);
  }

  const indice = await leerJson(zip, 'indice.json');
  const descargas = await leerJson(zip, 'descargas.json');
  await leerJson(zip, 'categorias.json'); // solo se valida: cada fuente ya trae su categoría

  const catalogo = registros(esObjeto(indice) && indice.fuentes !== undefined ? indice.fuentes : indice);
  const categoriaPorId = new Map();
  for (const ruta of zip.rutas.filter((r) => /^categorias\/[^/]+\.json$/i.test(r))) {
    const contenido = await leerJson(zip, ruta);
    const nombre = texto(contenido, ['categoria', 'nombre']) ?? ruta.slice('categorias/'.length, -'.json'.length);
    for (const [id, registro] of registros(contenido?.fuentes)) {
      if (!categoriaPorId.has(id)) categoriaPorId.set(id, nombre);
      catalogo.push([id, registro]); // por si el índice general no la incluye: gana la primera
    }
  }

  const porId = indexar(catalogo);
  const descargadas = registros(descargas?.descargados);
  const descargaPorId = indexar(descargadas);
  const vistas = new Map(zip.rutas.filter((r) => /^vistas\/[^/]+\.[a-z\d]+$/i.test(r))
    .map((r) => [r.slice('vistas/'.length, r.lastIndexOf('.')), r]));

  const fuentes = rutasFuentes.map((ruta) => {
    const archivoId = ruta.slice('fuentes/'.length, -'.zip'.length);
    const encontrada = porId.get(archivoId) ?? descargaPorId.get(archivoId);
    const id = encontrada?.id ?? archivoId;
    const registro = porId.get(archivoId)?.registro ?? {};
    return {
      ruta,
      rutaVista: vistas.get(archivoId) ?? null,
      datos: {
        origen: 'dafont',
        origenId: archivoId.slice(0, 150),
        nombre: texto(registro, ['nombre', 'name', 'titulo', 'title']),
        autor: texto(registro, ['autor', 'author', 'autores']),
        licencia: texto(registro, ['licencia', 'license', 'licence']),
        categoria: categoriaPorId.get(id) ?? texto(registro, ['categoria', 'categorias', 'category', 'tema']),
        metadatos: Object.keys(registro).length > 0 ? registro : null,
      },
    };
  });

  const conZip = new Set(fuentes.map((f) => f.datos.origenId));
  const tieneZip = (id) => [id, segmento(id, '_'), segmento(id, '-'), segmento(id, '')].some((c) => conZip.has(c));
  return {
    version: manifiesto.version,
    generado: manifiesto.generado ?? null,
    manifiesto: compararManifiesto(zip, manifiesto),
    fuentes,
    sinZip: [...new Set([...catalogo, ...descargadas].map(([id]) => id))].filter((id) => !tieneZip(id)),
    conError: descargadas.filter(([, r]) => r.error).map(([id, r]) => ({ id, error: texto(r, ['error']) ?? 'error sin detalle' })),
    leerVista: async (fuente) => (fuente.rutaVista ? zip.leer(fuente.rutaVista, VISTA_MAX) : null),
  };
}
