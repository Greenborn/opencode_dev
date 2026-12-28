import { existsSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

export const VARIABLE_DIRECTORIO = 'GREENBORN_TRANSCRIPCION_DIR'

export function resolverDirectorioDatos({ directorioDatos, entorno = process.env, cwd = process.cwd() } = {}) {
  const elegido = directorioDatos || entorno[VARIABLE_DIRECTORIO] || join(cwd, '.greenborn-transcripcion')
  return resolve(elegido)
}

export function resolverDirectorioDescargas(directorioDatos) {
  return join(directorioDatos, '.descargas')
}

export function carpetaModelo(directorioDatos, id) {
  return join(directorioDatos, id)
}

export function rutaDescarga(directorioDatos, id) {
  return join(directorioDatos, '.descargas', `${id}.tar.bz2`)
}

export function existeModeloEnCarpeta(carpeta) {
  try {
    const archivos = readdirSync(carpeta)
    const tieneTokens = archivos.some((archivo) => /tokens\.txt$/i.test(archivo))
    const tieneRed = archivos.some((archivo) => /\.(onnx|ort)$/i.test(archivo))
    return tieneTokens && tieneRed
  } catch (error) {
    if (error.code !== 'ENOENT') console.log('transcripcion carpeta:', error)
    return false
  }
}

export function modeloInstalado(directorioDatos, id) {
  const carpeta = carpetaModelo(directorioDatos, id)
  return existsSync(join(carpeta, 'modelo.json')) || existeModeloEnCarpeta(carpeta)
}
