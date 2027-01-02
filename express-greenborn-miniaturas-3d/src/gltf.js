import { ErrorMiniatura } from './errores.js';

const GLB_MAGIA = 0x46546c67; // "glTF"
const GLB_JSON = 0x4e4f534a; // "JSON"

function leerJson(contenido, formato) {
  if (formato === 'gltf') return JSON.parse(contenido.toString('utf8').replace(/^\uFEFF/, ''));
  if (contenido.length < 20 || contenido.readUInt32LE(0) !== GLB_MAGIA) throw new Error('No es un GLB');
  if (contenido.readUInt32LE(4) !== 2) throw new Error('Solo se admite GLB versión 2');
  const largo = contenido.readUInt32LE(12);
  if (contenido.readUInt32LE(16) !== GLB_JSON || 20 + largo > contenido.length) throw new Error('GLB incompleto');
  if (contenido.readUInt32LE(8) > contenido.length) throw new Error('GLB truncado');
  return JSON.parse(contenido.toString('utf8', 20, 20 + largo));
}

function decodificar(uri) {
  try {
    return decodeURIComponent(uri);
  } catch (error) {
    throw new ErrorMiniatura('MODELO_INVALIDO', `URI mal codificada en el modelo: ${uri}`, { cause: error });
  }
}

/**
 * Devuelve los recursos de un glTF/GLB como pares [uri, contenido]. Se revisa antes
 * de abrir el navegador: un recurso que no venga en `recursos` corta el pedido.
 */
export function recursosGltf(contenido, formato, recursos) {
  let json;
  try {
    json = leerJson(contenido, formato);
    if (!json?.asset) throw new Error('Falta "asset"');
  } catch (error) {
    throw new ErrorMiniatura('MODELO_INVALIDO', `El modelo está dañado o no es válido: ${error.message}`, { cause: error });
  }
  const pares = new Map();
  for (const item of [json.buffers, json.images].flatMap((lista) => (Array.isArray(lista) ? lista : []))) {
    const uri = item?.uri;
    if (typeof uri !== 'string' || /^data:/i.test(uri)) continue;
    // Con esquema (https:, file:...) o relativa al protocolo (//host) es externo aunque venga en `recursos`.
    const externo = /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(uri);
    const datos = externo ? undefined : recursos?.get(uri) ?? recursos?.get(decodificar(uri));
    if (!datos) throw new ErrorMiniatura('RECURSO_EXTERNO', `El modelo usa un archivo que no se entregó: ${uri}`);
    pares.set(uri, datos);
  }
  return [...pares];
}
