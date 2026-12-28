import { cp, mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { CATALOGO, modeloPorId, ordenarModelos } from './catalogo.js'
import { descargar, extraer } from './descargas.js'
import { crearBarraProgreso, formatearBytes } from './progreso.js'
import { instalarKitten } from './proveedores/kitten.js'
import { instalarPocket } from './proveedores/pocket.js'
import { carpetaModelo, modeloInstalado, resolverDirectorioDatos, resolverDirectorioDescargas, rutaDescarga } from './rutas.js'

async function existe(carpeta, archivo) {
  try {
    await stat(join(carpeta, archivo))
    return true
  } catch {
    return false
  }
}

async function buscarCarpetaModelo(raiz) {
  const entradas = await readdir(raiz, { withFileTypes: true })
  const carpetas = entradas.filter((entrada) => entrada.isDirectory())
  for (const carpeta of carpetas) {
    const ruta = join(raiz, carpeta.name)
    if (await existe(ruta, 'tokens.txt') || await existe(ruta, 'tts.json')) return ruta
  }
  return null
}

export async function listarModelos({ directorioDatos, orden, instalados = false } = {}) {
  const directorio = resolverDirectorioDatos({ directorioDatos })
  let lista = CATALOGO.map((modelo) => ({ ...modelo, instalado: modeloInstalado(directorio, modelo.id) }))
  if (instalados) lista = lista.filter((modelo) => modelo.instalado)
  return orden ? ordenarModelos(lista, orden) : lista
}

export async function listarInstalados({ directorioDatos, orden } = {}) {
  return listarModelos({ directorioDatos, orden, instalados: true })
}

export async function eliminarModelo(id, { directorioDatos } = {}) {
  const modelo = modeloPorId(id)
  if (!modelo) throw new Error(`Modelo desconocido: ${id}. Ver "greenborn-voces modelos"`)
  const directorio = resolverDirectorioDatos({ directorioDatos })
  const carpeta = carpetaModelo(directorio, id)
  if (!modeloInstalado(directorio, id)) return false
  await rm(carpeta, { recursive: true, force: true })
  await rm(rutaDescarga(directorio, id), { force: true })
  return true
}

export async function instalarModelo(id, {
  directorioDatos,
  forzar = false,
  alProgresar,
  silencioso = false,
} = {}) {
  const modelo = modeloPorId(id)
  if (!modelo) throw new Error(`Modelo desconocido: ${id}. Ver "greenborn-voces modelos"`)
  const directorio = resolverDirectorioDatos({ directorioDatos })
  const carpeta = carpetaModelo(directorio, id)
  if (!forzar && modeloInstalado(directorio, id)) {
    return { id, yaInstalado: true, carpeta }
  }
  if (forzar) await rm(carpeta, { recursive: true, force: true })
  await mkdir(directorio, { recursive: true })
  const descargas = resolverDirectorioDescargas(directorio)
  await mkdir(descargas, { recursive: true })
  const archivo = rutaDescarga(directorio, id)
  const barras = crearBarraProgreso({ activa: !silencioso })

  if (modelo.tipo === 'pocket') {
    const { carpeta: ruta } = await instalarPocket(id, modelo, { directorio, alProgresar, barras })
    alProgresar?.({ etapa: 'listo', fraccion: 1, carpeta: ruta })
    return { id, yaInstalado: false, carpeta: ruta }
  }
  if (modelo.tipo === 'kitten') {
    const { carpeta: ruta } = await instalarKitten(id, modelo, { directorio, alProgresar, barras })
    alProgresar?.({ etapa: 'listo', fraccion: 1, carpeta: ruta })
    return { id, yaInstalado: false, carpeta: ruta }
  }

  let resultado
  try {
    alProgresar?.({ etapa: 'descargando', fraccion: 0, bytes: 0, total: modelo.tamanoMB * 1024 * 1024 })
    const descarga = await descargar(modelo.url, archivo, { alProgresar, barras })
    barras.terminar(`Descargado ${modelo.id} (${formatearBytes(descarga.bytes)})`)

    barras.actualizar(null, 'Extrayendo…')
    alProgresar?.({ etapa: 'extrayendo', fraccion: null })
    const temporal = join(directorio, `.temp-${id}-${process.pid}`)
    await rm(temporal, { recursive: true, force: true })
    await mkdir(temporal, { recursive: true })
    try {
      await extraer(archivo, temporal, 'tar.bz2')
      const origen = await buscarCarpetaModelo(temporal)
      if (!origen) throw new Error(`El archivo de ${id} no contiene un modelo válido (falta tokens.txt o tts.json)`)
      if (!(await existe(origen, 'voices.bin')) && !(await readdir(origen)).some((f) => f.endsWith('.onnx'))) {
        throw new Error(`El archivo de ${id} no contiene un modelo ONNX`)
      }
      await rm(carpeta, { recursive: true, force: true })
      try {
        await rename(origen, carpeta)
      } catch {
        await cp(origen, carpeta, { recursive: true })
      }
      await writeFile(join(carpeta, 'modelo.json'), JSON.stringify({
        id,
        nombre: modelo.nombre,
        tipo: modelo.tipo,
        instaladoEn: new Date().toISOString(),
      }, null, 2) + '\n')
    } finally {
      await rm(temporal, { recursive: true, force: true })
    }
    await rm(archivo, { force: true })
    barras.terminar(`Modelo ${modelo.id} listo en ${carpeta}`)
    alProgresar?.({ etapa: 'listo', fraccion: 1, carpeta })
    resultado = { id, yaInstalado: false, carpeta }
  } finally {
    // Si falló a mitad de camino, no dejar la descarga parcial.
    if (!modeloInstalado(directorio, id)) await rm(archivo, { force: true })
  }
  return resultado
}
