import { spawn } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { dirname } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { formatearBytes } from './progreso.js'

export async function descargar(url, destino, { alProgresar, barras } = {}) {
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
    barras?.actualizar(fraccion, detalle)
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
