import { spawn } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import { cp, mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { CATALOGO, modeloPorId } from './catalogo.js'
import { crearBarraProgreso, formatearBytes } from './progreso.js'
import { carpetaModelo, modeloInstalado, resolverDirectorioDatos, resolverDirectorioDescargas, rutaDescarga } from './rutas.js'

function extraerTarBz2(archivo, destino) {
  return new Promise((resolve, reject) => {
    const proceso = spawn('tar', ['-xjf', archivo, '-C', destino], { stdio: ['ignore', 'ignore', 'pipe'] })
    let error = ''
    proceso.stderr.on('data', (trozo) => { error += trozo.toString() })
    proceso.on('error', (fallo) => {
      reject(new Error(fallo.code === 'ENOENT'
        ? 'Se necesita el comando "tar" (con soporte bzip2) para descomprimir los modelos'
        : `No se pudo ejecutar tar: ${fallo.message}`))
    })
    proceso.on('close', (codigo) => {
      if (codigo === 0) resolve()
      else reject(new Error(`tar terminó con código ${codigo}: ${error.trim()}`))
    })
  })
}

async function buscarCarpetaModelo(raiz) {
  const entradas = await readdir(raiz, { withFileTypes: true })
  const carpetas = entradas.filter((entrada) => entrada.isDirectory())
  for (const carpeta of carpetas) {
    const ruta = join(raiz, carpeta.name)
    if (await existe(ruta, 'tokens.txt')) return ruta
  }
  return null
}

async function existe(carpeta, archivo) {
  try {
    await stat(join(carpeta, archivo))
    return true
  } catch {
    return false
  }
}

async function descargar(url, destino, { alProgresar, barras }) {
  await mkdir(dirname(destino), { recursive: true })
  const parcial = `${destino}.part`
  const respuesta = await fetch(url)
  if (!respuesta.ok || !respuesta.body) {
    throw new Error(`No se pudo descargar ${url}: HTTP ${respuesta.status}`)
  }
  const total = Number(respuesta.headers.get('content-length')) || 0
  let recibidos = 0
  const leer = Readable.fromWeb(respuesta.body)
  leer.on('data', (trozo) => {
    recibidos += trozo.length
    const fraccion = total ? recibidos / total : null
    const detalle = total
      ? `${formatearBytes(recibidos)} / ${formatearBytes(total)}`
      : formatearBytes(recibidos)
    barras.actualizar(fraccion, detalle)
    alProgresar?.({ etapa: 'descargando', bytes: recibidos, total, fraccion, archivo: parcial })
  })
  try {
    await pipeline(leer, createWriteStream(parcial))
    await rename(parcial, destino)
  } catch (error) {
    await rm(parcial, { force: true })
    throw error
  }
  return { bytes: recibidos, total }
}

export async function listarModelos({ directorioDatos } = {}) {
  const directorio = resolverDirectorioDatos({ directorioDatos })
  return CATALOGO.map((modelo) => ({ ...modelo, instalado: modeloInstalado(directorio, modelo.id) }))
}

export async function listarInstalados({ directorioDatos } = {}) {
  return (await listarModelos({ directorioDatos })).filter((modelo) => modelo.instalado)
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
      await extraerTarBz2(archivo, temporal)
      const origen = await buscarCarpetaModelo(temporal)
      if (!origen) throw new Error(`El archivo de ${id} no contiene un modelo válido (falta tokens.txt)`)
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
