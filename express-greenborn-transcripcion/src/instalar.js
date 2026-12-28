import { cp, mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { CATALOGO, MODELO_POR_DEFECTO, modeloPorId } from './catalogo.js'
import { descargar, extraer } from './descargas.js'
import { existeModeloEnCarpeta, modeloInstalado, resolverDirectorioDatos, resolverDirectorioDescargas, rutaDescarga } from './rutas.js'

async function existe(ruta) {
  try {
    await stat(ruta)
    return true
  } catch (error) {
    if (error.code !== 'ENOENT') console.log('transcripcion stat:', error)
    return false
  }
}

async function buscarCarpetaModelo(raiz) {
  const entradas = await readdir(raiz, { withFileTypes: true })
  for (const carpeta of entradas.filter((entrada) => entrada.isDirectory())) {
    const ruta = join(raiz, carpeta.name)
    if (existeModeloEnCarpeta(ruta)) return ruta
  }
  if (existeModeloEnCarpeta(raiz)) return raiz
  for (const carpeta of entradas.filter((entrada) => entrada.isDirectory())) {
    const ruta = join(raiz, carpeta.name)
    const anidada = await buscarCarpetaModelo(ruta)
    if (anidada) return anidada
  }
  return null
}

export async function listarModelos({ directorioDatos, orden, instalados = false } = {}) {
  const directorio = resolverDirectorioDatos({ directorioDatos })
  let lista = CATALOGO.map((modelo) => ({ ...modelo, instalado: modeloInstalado(directorio, modelo.id) }))
  if (instalados) lista = lista.filter((modelo) => modelo.instalado)
  if (orden) {
    const { ordenarModelos } = await import('./catalogo.js')
    lista = ordenarModelos(lista, orden)
  }
  return lista
}

export async function listarInstalados({ directorioDatos, orden } = {}) {
  return listarModelos({ directorioDatos, orden, instalados: true })
}

export function elegirModelo({ directorioDatos, preferido, modeloPorDefecto = MODELO_POR_DEFECTO } = {}) {
  const directorio = resolverDirectorioDatos({ directorioDatos })
  if (preferido) return preferido
  if (modeloInstalado(directorio, modeloPorDefecto)) return modeloPorDefecto
  const instalados = CATALOGO.filter((modelo) => modeloInstalado(directorio, modelo.id))
  return instalados[0]?.id ?? null
}

export async function eliminarModelo(id, { directorioDatos } = {}) {
  const modelo = modeloPorId(id)
  if (!modelo) throw new Error(`Modelo desconocido: ${id}`)
  const directorio = resolverDirectorioDatos({ directorioDatos })
  if (!modeloInstalado(directorio, id)) return false
  await rm(join(directorio, id), { recursive: true, force: true })
  await rm(rutaDescarga(directorio, id), { force: true })
  return true
}

export async function instalarModelo(id, {
  directorioDatos,
  forzar = false,
  alProgresar,
  silencioso = false,
} = {}) {
  void silencioso
  const modelo = modeloPorId(id)
  if (!modelo) throw new Error(`Modelo desconocido: ${id}`)
  const directorio = resolverDirectorioDatos({ directorioDatos })
  const carpeta = join(directorio, id)
  if (!forzar && modeloInstalado(directorio, id)) {
    return { id, yaInstalado: true, carpeta }
  }
  if (forzar) await rm(carpeta, { recursive: true, force: true })
  await mkdir(directorio, { recursive: true })
  const descargas = resolverDirectorioDescargas(directorio)
  await mkdir(descargas, { recursive: true })
  const archivo = rutaDescarga(directorio, id)

  try {
    alProgresar?.({ etapa: 'descargando', fraccion: 0, bytes: 0, total: modelo.tamanoMB * 1024 * 1024 })
    const descarga = await descargar(modelo.url, archivo, { alProgresar })
    alProgresar?.({ etapa: 'extrayendo', fraccion: null })
    const temporal = join(directorio, `.temp-${id}-${process.pid}-${Date.now()}`)
    await rm(temporal, { recursive: true, force: true })
    await mkdir(temporal, { recursive: true })
    try {
      await extraer(archivo, temporal, 'tar.bz2')
      const origen = await buscarCarpetaModelo(temporal)
      if (!origen) {
        throw new Error(`El archivo de ${id} no contiene un modelo válido (se esperaban tokens.txt y archivos .onnx/.ort)`)
      }
      await rm(carpeta, { recursive: true, force: true })
      try {
        await rename(origen, carpeta)
      } catch (error) {
        console.log('transcripcion: rename falló, se copia la carpeta:', error.message)
        await cp(origen, carpeta, { recursive: true })
      }
      await writeFile(join(carpeta, 'modelo.json'), JSON.stringify({
        id,
        nombre: modelo.nombre,
        tipo: modelo.tipo,
        descargadoBytes: descarga.bytes,
        instaladoEn: new Date().toISOString(),
      }, null, 2) + '\n')
    } finally {
      await rm(temporal, { recursive: true, force: true })
    }
    await rm(archivo, { force: true })
    alProgresar?.({ etapa: 'listo', fraccion: 1, carpeta })
    return { id, yaInstalado: false, carpeta }
  } finally {
    if (!modeloInstalado(directorio, id)) {
      await rm(archivo, { force: true })
      await rm(`${archivo}.part`, { force: true })
    }
  }
}

export async function existeCarpeta(ruta) {
  return existe(ruta)
}
