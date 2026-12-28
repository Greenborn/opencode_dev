import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { vozDeModelo } from '../catalogo.js'
import { descargar } from '../descargas.js'
import { carpetaModelo } from '../rutas.js'
import { decodificarWav } from '../wav.js'

const HF_BASE = 'https://huggingface.co/KittenML/kitten-tts-2-mini/resolve/main/'
const ARCHIVOS = [
  { nombre: 'config.json', bytes: 19 * 1024 },
  { nombre: 'vocab.json', bytes: 1400 },
  { nombre: 'kitten_tts_2_mini_int4.onnx', bytes: 49_800_000 },
  { nombre: 'voices_es.npz', bytes: 7_100_000 },
]
const DEPENDENCIAS_PYTHON = ['onnxruntime', 'numpy', 'phonemizer', 'espeakng_loader']
const AYUDANTE = 'ayudante.py'

export function resolverVozKitten(modelo, vozId, idioma) {
  if (idioma) {
    const codigo = String(idioma).toLowerCase().split(/[-_]/)[0]
    if (codigo !== 'es') {
      throw new Error(`${modelo.id} solo incluye español en este catálogo: idioma no soportado ${idioma}`)
    }
  }
  const voz = vozDeModelo(modelo, vozId)
  if (!voz) {
    const disponibles = modelo.voces.map((v) => v.id).join(', ')
    throw new Error(`Voz desconocida para ${modelo.id}: ${vozId}. Disponibles: ${disponibles}`)
  }
  return { voz, idioma: 'es', clave: voz.clave ?? voz.id }
}

function ejecutar(binario, argumentos, { input, timeoutMs = 15 * 60 * 1000 } = {}) {
  return new Promise((resolve, reject) => {
    const proceso = spawn(binario, argumentos, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    let salida = ''
    let error = ''
    let terminado = false
    const temporizador = setTimeout(() => {
      if (terminado) return
      terminado = true
      proceso.kill()
      reject(new Error(`${binario} tardó demasiado y se canceló`))
    }, timeoutMs)
    proceso.stdout.on('data', (trozo) => { salida = (salida + trozo.toString()).slice(-8000) })
    proceso.stderr.on('data', (trozo) => { error = (error + trozo.toString()).slice(-8000) })
    proceso.on('error', (fallo) => {
      clearTimeout(temporizador)
      if (terminado) return
      terminado = true
      reject(new Error(fallo.code === 'ENOENT'
        ? `No se encontró el ejecutable: ${binario}`
        : `No se pudo ejecutar ${binario}: ${fallo.message}`))
    })
    proceso.on('close', (codigo) => {
      clearTimeout(temporizador)
      if (terminado) return
      terminado = true
      if (codigo === 0) resolve({ salida, error })
      else {
        const detalle = (error || salida).trim()
        reject(new Error(`${binario} terminó con código ${codigo}${detalle ? `: ${detalle}` : ''}`))
      }
    })
    if (input !== undefined) proceso.stdin.write(input)
    proceso.stdin.end()
  })
}

async function buscarPython() {
  const candidatos = process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python']
  let ultimoError = ''
  for (const candidato of candidatos) {
    try {
      const { salida, error } = await ejecutar(candidato, ['--version'], { timeoutMs: 10000 })
      const texto = `${salida} ${error}`.trim()
      const coincidencia = texto.match(/Python\s+(\d+)\.(\d+)/i)
      if (!coincidencia) continue
      const mayor = Number(coincidencia[1])
      const menor = Number(coincidencia[2])
      if (mayor > 3 || (mayor === 3 && menor >= 10)) return candidato
      ultimoError = `Python ${mayor}.${menor} es demasiado viejo (se requiere 3.10+)`
    } catch (fallo) {
      ultimoError = fallo.message
    }
  }
  throw new Error(`Kitten TTS 2 requiere Python 3.10+ con venv. ${ultimoError}`)
}

async function existe(ruta) {
  try {
    await stat(ruta)
    return true
  } catch {
    return false
  }
}

function rutaPythonVenv(base) {
  return process.platform === 'win32'
    ? join(base, 'venv', 'Scripts', 'python.exe')
    : join(base, 'venv', 'bin', 'python')
}

export async function instalarKitten(id, modelo, { directorio, alProgresar, barras }) {
  const python = await buscarPython()
  const temporal = join(directorio, `.temp-${id}-${process.pid}`)
  await rm(temporal, { recursive: true, force: true })
  await mkdir(temporal, { recursive: true })
  try {
    for (const archivo of ARCHIVOS) {
      barras?.actualizar(null, `Descargando ${archivo.nombre} (${Math.round(archivo.bytes / 1024 / 1024 * 10) / 10} MB)…`)
      alProgresar?.({ etapa: 'descargando', archivo: archivo.nombre, fraccion: null })
      await descargar(`${HF_BASE}${archivo.nombre}`, join(temporal, archivo.nombre), { alProgresar, barras })
      barras?.terminar(`Descargado ${archivo.nombre}`)
    }

    const origenAyudante = new URL('./kitten_tts.py', import.meta.url)
    await writeFile(join(temporal, AYUDANTE), await readFile(origenAyudante, 'utf8'))

    barras?.actualizar(null, 'Creando entorno Python aislado (venv)…')
    alProgresar?.({ etapa: 'entorno', fraccion: null })
    try {
      await ejecutar(python, ['-m', 'venv', join(temporal, 'venv')], { timeoutMs: 5 * 60 * 1000 })
    } catch (fallo) {
      throw new Error(`No se pudo crear el venv de Python (¿falta python3-venv?): ${fallo.message}`)
    }
    const pyVenv = rutaPythonVenv(temporal)
    if (!(await existe(pyVenv))) throw new Error('No se encontró el Python del entorno creado')

    barras?.actualizar(null, 'Instalando ONNX Runtime, numpy, phonemizer y espeak-ng…')
    alProgresar?.({ etapa: 'dependencias', fraccion: null })
    try {
      await ejecutar(pyVenv, [
        '-m', 'pip', 'install', '--disable-pip-version-check', '--no-input', '-q', ...DEPENDENCIAS_PYTHON,
      ], { timeoutMs: 15 * 60 * 1000 })
    } catch (fallo) {
      throw new Error(`No se pudieron instalar las dependencias Python de Kitten TTS 2: ${fallo.message}`)
    }

    barras?.actualizar(null, 'Verificando Kitten TTS 2…')
    alProgresar?.({ etapa: 'verificando', fraccion: null })
    const prueba = join(tmpdir(), `gb-kitten-install-${process.pid}-${Date.now()}.wav`)
    try {
      await ejecutar(pyVenv, [
        join(temporal, AYUDANTE),
        '--dir', temporal,
        '--language', 'es',
        '--voice', modelo.vozPorDefecto,
        '--output', prueba,
      ], { input: 'Hola.', timeoutMs: 3 * 60 * 1000 })
    } catch (fallo) {
      throw new Error(`Kitten TTS 2 no pudo generar el audio de prueba: ${fallo.message}`)
    } finally {
      await rm(prueba, { force: true })
    }

    const rutaRelativaPython = process.platform === 'win32' ? 'venv/Scripts/python.exe' : 'venv/bin/python'
    await writeFile(join(temporal, 'modelo.json'), JSON.stringify({
      id,
      nombre: modelo.nombre,
      tipo: modelo.tipo,
      proveedor: 'kitten-tts-2-mini',
      python: rutaRelativaPython,
      ayudante: AYUDANTE,
      modeloArchivo: 'kitten_tts_2_mini_int4.onnx',
      vocesArchivo: 'voices_es.npz',
      idioma: 'es',
      instaladoEn: new Date().toISOString(),
    }, null, 2) + '\n')

    const carpeta = carpetaModelo(directorio, id)
    await rm(carpeta, { recursive: true, force: true })
    await rename(temporal, carpeta)
    barras?.terminar(`Entorno Python de Kitten TTS 2 listo`)
    return { carpeta }
  } catch (error) {
    await rm(temporal, { recursive: true, force: true })
    throw error
  }
}

export async function generarKitten({ carpeta, texto, voz, idioma = 'es', velocidad = 1 }) {
  const metadata = JSON.parse(await readFile(join(carpeta, 'modelo.json'), 'utf8'))
  const pyVenv = join(carpeta, metadata.python)
  if (!existsSync(pyVenv)) throw new Error(`Falta el entorno Python de Kitten TTS 2 en ${carpeta}`)
  const ayudante = join(carpeta, metadata.ayudante ?? AYUDANTE)
  const salida = join(tmpdir(), `gb-kitten-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.wav`)
  try {
    await ejecutar(pyVenv, [
      ayudante,
      '--dir', carpeta,
      '--language', idioma,
      '--voice', voz,
      '--speed', String(velocidad),
      '--model', metadata.modeloArchivo ?? 'kitten_tts_2_mini_int4.onnx',
      '--vocab', 'vocab.json',
      '--voices', metadata.vocesArchivo ?? 'voices_es.npz',
      '--output', salida,
    ], { input: texto, timeoutMs: 10 * 60 * 1000 })
    const wav = decodificarWav(await readFile(salida))
    return { muestras: wav.muestras, frecuenciaMuestreo: wav.frecuenciaMuestreo }
  } finally {
    await rm(salida, { force: true })
  }
}
