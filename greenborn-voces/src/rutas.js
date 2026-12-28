import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

export const VARIABLE_DIRECTORIO = 'GREENBORN_VOCES_DIR'

export function resolverDirectorioDatos({ directorioDatos, entorno = process.env, cwd = process.cwd() } = {}) {
  const elegido = directorioDatos || entorno[VARIABLE_DIRECTORIO] || join(cwd, '.greenborn-voces')
  return resolve(elegido)
}

export function resolverDirectorioDescargas(directorioDatos) {
  return join(directorioDatos, '.descargas')
}

export function carpetaModelo(directorioDatos, id) {
  return join(directorioDatos, id)
}

export function modeloInstalado(directorioDatos, id) {
  const carpeta = carpetaModelo(directorioDatos, id)
  return existsSync(join(carpeta, 'modelo.json')) || existeEstructura(carpeta)
}

export function existeEstructura(carpeta) {
  return existsSync(carpeta) && (existsSync(join(carpeta, 'tokens.txt')) || existsSync(join(carpeta, 'tts.json')))
}

export function rutaDescarga(directorioDatos, id) {
  return join(directorioDatos, '.descargas', `${id}.tar.bz2`)
}
