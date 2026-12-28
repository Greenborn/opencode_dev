import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { chmod, cp, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { IDIOMAS_POCKET, vozDeModelo } from '../catalogo.js'
import { descargar, extraer } from '../descargas.js'
import { carpetaModelo, resolverDirectorioDescargas } from '../rutas.js'
import { decodificarWav } from '../wav.js'

const RELEASE = 'v4.0.2'
const VERSION_BINARIO = '4.0.1'

const ASETS = {
  'linux-x64': { nombre: 'x86_64-unknown-linux-gnu.tar.gz', formato: 'tar.gz', ejecutable: 'pocket-tts' },
  'linux-arm64': { nombre: 'aarch64-unknown-linux-gnu.tar.gz', formato: 'tar.gz', ejecutable: 'pocket-tts' },
  'darwin-x64': { nombre: 'x86_64-apple-darwin.tar.gz', formato: 'tar.gz', ejecutable: 'pocket-tts' },
  'darwin-arm64': { nombre: 'aarch64-apple-darwin.tar.gz', formato: 'tar.gz', ejecutable: 'pocket-tts' },
  'win32-x64': { nombre: 'x86_64-pc-windows-msvc.zip', formato: 'zip', ejecutable: 'pocket-tts.exe' },
}

export function assetPocket(platform = process.platform, arch = process.arch) {
  const asset = ASETS[`${platform}-${arch}`]
  if (!asset) return null
  const archivo = `pocket-tts-${VERSION_BINARIO}-${asset.nombre}`
  return {
    ...asset,
    archivo,
    url: `https://github.com/kyutai-labs/pocket-tts/releases/download/${RELEASE}/${archivo}`,
  }
}

const IDIOMA_POCKET_CLI = {
  es: 'spanish',
  en: 'english',
  fr: 'french',
  de: 'german',
  it: 'italian',
  pt: 'portuguese',
  nl: 'dutch',
}

export function normalizarIdiomaPocket(idioma, porDefecto = 'es') {
  if (!idioma) return porDefecto
  const codigo = String(idioma).toLowerCase().split(/[-_]/)[0]
  return IDIOMAS_POCKET.includes(codigo) ? codigo : porDefecto
}

export function resolverVozPocket(modelo, vozId, idioma) {
  let idiomaPedido = null
  if (idioma) {
    const codigo = String(idioma).toLowerCase().split(/[-_]/)[0]
    if (!IDIOMAS_POCKET.includes(codigo)) {
      throw new Error(`Idioma no soportado por ${modelo.id}: ${idioma}. Disponibles: ${IDIOMAS_POCKET.join(', ')}`)
    }
    idiomaPedido = codigo
  }
  let voz
  if (vozId) {
    voz = vozDeModelo(modelo, vozId)
    if (!voz) {
      const disponibles = modelo.voces.map((v) => v.id).join(', ')
      throw new Error(`Voz desconocida para ${modelo.id}: ${vozId}. Disponibles: ${disponibles}`)
    }
    const idiomasVoz = voz.idiomas ?? [voz.idioma]
    if (idiomaPedido && !idiomasVoz.includes(idiomaPedido)) {
      throw new Error(`La voz ${voz.id} no habla ${idiomaPedido}. Idiomas de la voz: ${idiomasVoz.join(', ')}`)
    }
  } else {
    const preferido = idiomaPedido ?? normalizarIdiomaPocket(idioma)
    voz = modelo.voces.find((v) => (v.idiomas ?? [v.idioma]).includes(preferido))
      ?? modelo.voces.find((v) => v.id === modelo.vozPorDefecto)
      ?? modelo.voces[0]
  }
  const idiomasVoz = voz.idiomas ?? [voz.idioma]
  const idiomaFinal = idiomaPedido ?? idiomasVoz[0]
  return { voz, idioma: idiomaFinal }
}

function ejecutarPocket(binario, argumentos, { env = {}, timeoutMs = 20 * 60 * 1000 } = {}) {
  return new Promise((resolve, reject) => {
    const proceso = spawn(binario, argumentos, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...env },
      windowsHide: true,
    })
    let salida = ''
    let error = ''
    let terminado = false
    const temporizador = setTimeout(() => {
      if (terminado) return
      terminado = true
      proceso.kill()
      reject(new Error(`Pocket TTS tardó demasiado y se canceló: ${binario}`))
    }, timeoutMs)
    proceso.stdout.on('data', (trozo) => { salida = (salida + trozo.toString()).slice(-4000) })
    proceso.stderr.on('data', (trozo) => { error = (error + trozo.toString()).slice(-4000) })
    proceso.on('error', (fallo) => {
      clearTimeout(temporizador)
      if (terminado) return
      terminado = true
      reject(new Error(fallo.code === 'ENOENT'
        ? `No se encontró el binario de Pocket TTS: ${binario}`
        : `No se pudo ejecutar Pocket TTS: ${fallo.message}`))
    })
    proceso.on('close', (codigo) => {
      clearTimeout(temporizador)
      if (terminado) return
      terminado = true
      if (codigo === 0) resolve({ salida, error })
      else {
        const detalle = (error || salida).trim()
        reject(new Error(`Pocket TTS terminó con código ${codigo}${detalle ? `: ${detalle}` : ''}`))
      }
    })
  })
}

async function buscarArchivo(raiz, nombre) {
  const entradas = await readdir(raiz, { withFileTypes: true })
  for (const entrada of entradas) {
    const ruta = join(raiz, entrada.name)
    if (entrada.isFile() && entrada.name === nombre) return ruta
    if (entrada.isDirectory()) {
      const encontrado = await buscarArchivo(ruta, nombre)
      if (encontrado) return encontrado
    }
  }
  return null
}

async function existe(ruta) {
  try {
    await stat(ruta)
    return true
  } catch {
    return false
  }
}

export async function instalarPocket(id, modelo, { directorio, alProgresar, barras }) {
  const asset = assetPocket()
  if (!asset) {
    throw new Error(`Pocket TTS no tiene binario para ${process.platform}-${process.arch}. Plataformas: ${Object.keys(ASETS).join(', ')}`)
  }
  const descargas = resolverDirectorioDescargas(directorio)
  await mkdir(descargas, { recursive: true })
  const archivo = join(descargas, asset.archivo)
  const temporal = join(directorio, `.temp-${id}-${process.pid}`)
  await rm(temporal, { recursive: true, force: true })
  await mkdir(temporal, { recursive: true })
  try {
    alProgresar?.({ etapa: 'descargando', fraccion: 0, bytes: 0, total: 0 })
    const descarga = await descargar(asset.url, archivo, { alProgresar, barras })
    barras?.terminar(`Descargado runtime Pocket TTS (${asset.archivo})`)

    barras?.actualizar(null, 'Extrayendo Pocket TTS…')
    alProgresar?.({ etapa: 'extrayendo', fraccion: null })
    const extraido = join(temporal, 'extraido')
    await mkdir(extraido, { recursive: true })
    await extraer(archivo, extraido, asset.formato)
    const origen = await buscarArchivo(extraido, asset.ejecutable)
    if (!origen) throw new Error(`El paquete de Pocket TTS no contiene el binario ${asset.ejecutable}`)
    const binario = join(temporal, asset.ejecutable)
    await cp(origen, binario)
    await chmod(binario, 0o755).catch(() => {})
    await rm(extraido, { recursive: true, force: true })

    barras?.actualizar(null, 'Descargando modelo Pocket TTS en español (~215 MB, puede tardar)…')
    alProgresar?.({ etapa: 'descargando-modelo', fraccion: null })
    const cache = join(temporal, 'cache')
    const prueba = join(tmpdir(), `gb-pocket-install-${process.pid}-${Date.now()}.wav`)
    try {
      await ejecutarPocket(binario, [
        'generate',
        '--language', 'spanish',
        '--voice', 'lola',
        '--text', 'Hola.',
        `--output-path=${prueba}`,
        '--quantize',
        '--quiet',
      ], { env: { HF_HOME: cache } })
    } catch (error) {
      throw new Error(`No se pudo descargar el modelo de voz de Pocket TTS: ${error.message}`)
    } finally {
      await rm(prueba, { force: true })
    }
    if (!(await existe(cache))) throw new Error('Pocket TTS no creó la caché del modelo')
    await rm(archivo, { force: true })
    barras?.terminar(`Pesos de Pocket TTS descargados (${descarga.bytes} bytes de runtime)`)
    await writeFile(join(temporal, 'modelo.json'), JSON.stringify({
      id,
      nombre: modelo.nombre,
      tipo: modelo.tipo,
      proveedor: 'pocket-tts',
      versionBinario: VERSION_BINARIO,
      plataforma: `${process.platform}-${process.arch}`,
      ejecutable: asset.ejecutable,
      cache: 'cache',
      instaladoEn: new Date().toISOString(),
    }, null, 2) + '\n')

    const carpeta = carpetaModelo(directorio, id)
    await rm(carpeta, { recursive: true, force: true })
    try {
      await rename(temporal, carpeta)
    } catch {
      await cp(temporal, carpeta, { recursive: true })
      await rm(temporal, { recursive: true, force: true })
    }
    return { carpeta }
  } catch (error) {
    await rm(temporal, { recursive: true, force: true })
    throw error
  } finally {
    await rm(archivo, { force: true })
  }
}

function aplicarVelocidad(muestras, velocidad) {
  if (velocidad === 1) return muestras
  const largo = Math.max(1, Math.floor(muestras.length / velocidad))
  const resultado = new Float32Array(largo)
  for (let i = 0; i < largo; i++) {
    const posicion = i * velocidad
    const indice = Math.floor(posicion)
    const fraccion = posicion - indice
    const actual = muestras[Math.min(indice, muestras.length - 1)]
    const siguiente = muestras[Math.min(indice + 1, muestras.length - 1)]
    resultado[i] = actual * (1 - fraccion) + siguiente * fraccion
  }
  return resultado
}

export async function generarPocket({ carpeta, texto, voz, idioma, velocidad = 1 }) {
  const metadata = JSON.parse(await readFile(join(carpeta, 'modelo.json'), 'utf8'))
  const binario = join(carpeta, 'pocket-tts')
  const enWindows = join(carpeta, 'pocket-tts.exe')
  const ejecutable = existsSync(enWindows)
    ? enWindows
    : metadata.ejecutable ? join(carpeta, metadata.ejecutable) : binario
  if (!existsSync(ejecutable)) throw new Error(`Falta el binario de Pocket TTS en ${carpeta}`)
  const cache = join(carpeta, metadata.cache ?? 'cache')
  const salida = join(tmpdir(), `gb-pocket-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.wav`)
  try {
    await ejecutarPocket(ejecutable, [
      'generate',
      '--language', IDIOMA_POCKET_CLI[idioma] ?? idioma,
      '--voice', voz,
      `--text=${texto}`,
      `--output-path=${salida}`,
      '--quantize',
      '--quiet',
    ], { env: { HF_HOME: cache } })
    const wav = decodificarWav(await readFile(salida))
    const muestras = aplicarVelocidad(wav.muestras, velocidad)
    return { muestras, frecuenciaMuestreo: wav.frecuenciaMuestreo }
  } finally {
    await rm(salida, { force: true })
  }
}
