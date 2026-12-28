import { spawn } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { dirname } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

export function formatearBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '?'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export async function descargar(url, destino, { alProgresar } = {}) {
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

export function extraer(archivo, destino, formato = 'tar.bz2') {
  const comandos = {
    'tar.bz2': ['tar', ['-xjf', archivo, '-C', destino]],
    'tar.gz': ['tar', ['-xzf', archivo, '-C', destino]],
    zip: process.platform === 'win32'
      ? ['tar', ['-xf', archivo, '-C', destino]]
      : ['unzip', ['-o', archivo, '-d', destino]],
  }
  const elegido = comandos[formato]
  if (!elegido) throw new Error(`Formato de compresión desconocido: ${formato}`)
  const [comando, argumentos] = elegido
  return new Promise((resolve, reject) => {
    const proceso = spawn(comando, argumentos, { stdio: ['ignore', 'ignore', 'pipe'] })
    let error = ''
    proceso.stderr.on('data', (trozo) => { error += trozo.toString() })
    proceso.on('error', (fallo) => {
      reject(new Error(fallo.code === 'ENOENT'
        ? `Se necesita el comando "${comando}" para descomprimir este archivo`
        : `No se pudo ejecutar ${comando}: ${fallo.message}`))
    })
    proceso.on('close', (codigo) => {
      if (codigo === 0) resolve()
      else reject(new Error(`${comando} terminó con código ${codigo}: ${error.trim()}`))
    })
  })
}

export function decodificarConFfmpeg(buffer, { comando = 'ffmpeg', tiempoLimiteMs = 60000 } = {}) {
  return new Promise((resolve, reject) => {
    const proceso = spawn(comando, [
      '-hide_banner', '-loglevel', 'error',
      '-i', 'pipe:0',
      '-ac', '1', '-ar', '16000',
      '-f', 'wav', 'pipe:1',
    ], { stdio: ['pipe', 'pipe', 'pipe'] })
    const salida = []
    let error = ''
    let terminado = false
    const reloj = setTimeout(() => {
      if (terminado) return
      terminado = true
      proceso.kill()
      reject(Object.assign(new Error('ffmpeg tardó demasiado'), { code: 'timeout_ffmpeg' }))
    }, tiempoLimiteMs)
    proceso.on('error', (fallo) => {
      clearTimeout(reloj)
      if (terminado) return
      terminado = true
      reject(Object.assign(new Error(`No se pudo ejecutar ${comando}: ${fallo.message}`), {
        code: fallo.code === 'ENOENT' ? 'formato_no_soportado' : 'error_ffmpeg',
      }))
    })
    proceso.stdout.on('data', (trozo) => salida.push(trozo))
    proceso.stderr.on('data', (trozo) => { error += trozo.toString() })
    proceso.on('close', (codigo) => {
      clearTimeout(reloj)
      if (terminado) return
      terminado = true
      if (codigo === 0) resolve(Buffer.concat(salida))
      else reject(Object.assign(new Error(`ffmpeg terminó con código ${codigo}: ${error.trim()}`), { code: 'formato_no_soportado' }))
    })
    // ffmpeg puede cerrar stdin antes de leer todo; el resultado se decide en 'close'.
    proceso.stdin.on('error', (fallo) => console.log('transcripcion ffmpeg stdin:', fallo.message))
    proceso.stdin.end(buffer)
  })
}
