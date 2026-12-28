import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { cpus } from 'node:os'
import { join } from 'node:path'
import { IDIOMA_ESPEAK, modeloPorId, vozDeModelo } from './catalogo.js'
import { carpetaModelo, modeloInstalado, resolverDirectorioDatos } from './rutas.js'
import { guardarWav, normalizarMuestras } from './wav.js'

const require = createRequire(import.meta.url)
let sherpa = null

function cargarSherpa() {
  if (!sherpa) sherpa = require('sherpa-onnx-node')
  return sherpa
}

function hilosPorDefecto() {
  return Math.max(1, Math.min(4, cpus().length || 1))
}

function detectarTipo(carpeta, modelo) {
  if (existsSync(join(carpeta, 'voices.bin'))) return 'kokoro'
  if (modelo?.tipo === 'kokoro') return 'kokoro'
  return 'vits'
}

function configKokoro(carpeta, idioma, { proveedor, hilos, debug }) {
  return {
    model: {
      kokoro: {
        model: unicoOnnx(carpeta),
        voices: join(carpeta, 'voices.bin'),
        tokens: join(carpeta, 'tokens.txt'),
        dataDir: join(carpeta, 'espeak-ng-data'),
        lang: idioma,
      },
      numThreads: hilos,
      provider: proveedor,
      debug,
    },
    maxNumSentences: 1,
  }
}

function configVits(carpeta, { proveedor, hilos, debug }) {
  return {
    model: {
      vits: {
        model: unicoOnnx(carpeta),
        tokens: join(carpeta, 'tokens.txt'),
        dataDir: join(carpeta, 'espeak-ng-data'),
      },
      numThreads: hilos,
      provider: proveedor,
      debug,
    },
    maxNumSentences: 1,
  }
}

function unicoOnnx(carpeta) {
  const { readdirSync } = require('node:fs')
  const archivos = readdirSync(carpeta).filter((archivo) => archivo.endsWith('.onnx'))
  if (!archivos.length) throw new Error(`No se encontró un modelo .onnx en ${carpeta}`)
  const preferido = archivos.find((archivo) => archivo.includes('int8')) ?? archivos[0]
  return join(carpeta, preferido)
}

export async function crearMotor({
  modelo: idModelo,
  directorioDatos,
  proveedor = 'cpu',
  hilos = hilosPorDefecto(),
  debug = 0,
} = {}) {
  if (!idModelo) throw new Error('Falta el id del modelo')
  const modelo = modeloPorId(idModelo)
  if (!modelo) throw new Error(`Modelo desconocido: ${idModelo}. Ver "greenborn-voces modelos"`)
  const directorio = resolverDirectorioDatos({ directorioDatos })
  if (!modeloInstalado(directorio, idModelo)) {
    throw new Error(`El modelo ${idModelo} no está instalado en ${directorio}. Instalalo con: greenborn-voces instalar ${idModelo}`)
  }
  const carpeta = carpetaModelo(directorio, idModelo)
  const tipo = detectarTipo(carpeta, modelo)
  const opciones = { proveedor, hilos, debug }
  const instancias = new Map()

  function instanciaPara(voz) {
    const idioma = tipo === 'kokoro' ? (IDIOMA_ESPEAK[voz.idioma] ?? 'en-us') : ''
    const clave = idioma || 'unico'
    if (!instancias.has(clave)) {
      const config = tipo === 'kokoro'
        ? configKokoro(carpeta, idioma, opciones)
        : configVits(carpeta, opciones)
      const { OfflineTts } = cargarSherpa()
      instancias.set(clave, new OfflineTts(config))
    }
    return instancias.get(clave)
  }

  function resolverVoz(vozId) {
    const voz = vozDeModelo(modelo, vozId)
    if (!voz) {
      const disponibles = modelo.voces.map((v) => v.id).join(', ')
      throw new Error(`Voz desconocida para ${modelo.id}: ${vozId}. Disponibles: ${disponibles}`)
    }
    return voz
  }

  const motor = {
    modelo,
    tipo,
    carpeta,
    voces: modelo.voces,
    generar: async ({ texto, voz: vozId, velocidad = 1, normalizar = true, alProgresar } = {}) => {
      if (typeof texto !== 'string' || !texto.trim()) throw new Error('El texto (prompt) está vacío')
      if (!Number.isFinite(velocidad) || velocidad <= 0) throw new Error('La velocidad debe ser un número mayor que 0')
      const voz = resolverVoz(vozId)
      const tts = instanciaPara(voz)
      alProgresar?.({ etapa: 'generando', fraccion: 0, voz: voz.id, muestraPorSegundo: tts.sampleRate })
      const audio = await tts.generateAsync({
        text: texto,
        sid: voz.sid,
        speed: velocidad,
        onProgress: (info) => {
          const fraccion = Number(info?.progress)
          alProgresar?.({
            etapa: 'generando',
            fraccion: Number.isFinite(fraccion) ? Math.max(0, Math.min(1, fraccion)) : null,
            voz: voz.id,
            muestraPorSegundo: tts.sampleRate,
          })
        },
      })
      if (!audio?.samples?.length) throw new Error('El modelo no devolvió audio')
      let muestras = audio.samples instanceof Float32Array ? audio.samples : Float32Array.from(audio.samples)
      if (normalizar) muestras = normalizarMuestras(muestras)
      const frecuenciaMuestreo = audio.sampleRate || tts.sampleRate
      const resultado = {
        modelo: modelo.id,
        voz: voz.id,
        muestras,
        frecuenciaMuestreo,
        duracion: muestras.length / frecuenciaMuestreo,
      }
      alProgresar?.({ etapa: 'generando', fraccion: 1, voz: voz.id, muestraPorSegundo: frecuenciaMuestreo })
      return resultado
    },
    generarWav: async ({ ruta, ...opciones }) => {
      if (!ruta) throw new Error('Falta la ruta de salida (ruta)')
      const audio = await motor.generar(opciones)
      const archivo = await guardarWav(ruta, audio)
      return { ...audio, ...archivo }
    },
    cerrar() {
      instancias.clear()
    },
  }
  return motor
}
