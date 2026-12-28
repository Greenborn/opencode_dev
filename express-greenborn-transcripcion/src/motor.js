import { readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { cpus } from 'node:os'
import { join } from 'node:path'
import { IDIOMAS_CANARY, modeloPorId } from './catalogo.js'
import { decodificarConFfmpeg } from './descargas.js'
import { modeloInstalado, resolverDirectorioDatos, carpetaModelo } from './rutas.js'
import { esWav, FRECUENCIA_ASR, prepararAudio16k } from './wav.js'

const require = createRequire(import.meta.url)
let sherpa = null

function cargarSherpa() {
  if (!sherpa) sherpa = require('sherpa-onnx-node')
  return sherpa
}

function hilosPorDefecto() {
  return Math.max(1, Math.min(4, cpus().length || 1))
}

function normalizarIdioma(idioma, porDefecto = 'es') {
  if (!idioma) return porDefecto
  const base = String(idioma).toLowerCase().split(/[-_]/)[0]
  return base || porDefecto
}

function archivosDeRed(carpeta) {
  return readdirSync(carpeta).filter((archivo) => /\.(onnx|ort)$/i.test(archivo))
}

function elegirArchivo(archivos, patron, { excluir } = {})
{
  const candidatos = archivos.filter((archivo) => patron.test(archivo) && (!excluir || !excluir.test(archivo)))
  return candidatos.find((archivo) => /int8/i.test(archivo))
    ?? candidatos.find((archivo) => /quant/i.test(archivo))
    ?? candidatos[0]
    ?? null
}

function buscarTokens(carpeta) {
  const archivo = readdirSync(carpeta).find((nombre) => /tokens\.txt$/i.test(nombre))
  if (!archivo) throw new Error(`Falta tokens.txt en ${carpeta}`)
  return join(carpeta, archivo)
}

function requerir(nombre, valor, carpeta) {
  if (!valor) throw new Error(`No se encontró el archivo ${nombre} del modelo en ${carpeta}`)
  return join(carpeta, valor)
}

function construirConfig(carpeta, modelo, { idioma, hilos, proveedor, debug }) {
  const red = archivosDeRed(carpeta)
  const tokens = buscarTokens(carpeta)
  const base = {
    featConfig: { sampleRate: FRECUENCIA_ASR, featureDim: 80 },
    modelConfig: {
      tokens,
      numThreads: hilos,
      provider: proveedor,
      debug,
    },
  }
  const idiomaBase = normalizarIdioma(idioma)
  if (modelo.tipo === 'whisper') {
    const encoder = elegirArchivo(red, /encoder/i)
    const decoder = elegirArchivo(red, /decoder/i)
    const whisper = {
      encoder: requerir('encoder', encoder, carpeta),
      decoder: requerir('decoder', decoder, carpeta),
      task: 'transcribe',
    }
    if (idiomaBase && idiomaBase !== 'auto') whisper.language = idiomaBase
    base.modelConfig.whisper = whisper
    return base
  }
  if (modelo.tipo === 'moonshine') {
    const encoder = elegirArchivo(red, /encoder/i)
    const merged = elegirArchivo(red, /merged/i)
    if (merged) {
      base.modelConfig.moonshine = {
        encoder: requerir('encoder', encoder, carpeta),
        mergedDecoder: join(carpeta, merged),
      }
      return base
    }
    const preprocessor = elegirArchivo(red, /preprocess/i)
    const encode = elegirArchivo(red, /^encode[._-]/i) ?? elegirArchivo(red, /encode/i, { excluir: /encoder/i })
    const uncached = elegirArchivo(red, /uncached/i)
    const cached = elegirArchivo(red, /cached/i, { excluir: /uncached/i })
    base.modelConfig.moonshine = {
      preprocessor: requerir('preprocessor', preprocessor, carpeta),
      encoder: requerir('encoder', encode, carpeta),
      uncachedDecoder: requerir('uncachedDecoder', uncached, carpeta),
      cachedDecoder: requerir('cachedDecoder', cached, carpeta),
    }
    return base
  }
  if (modelo.tipo === 'nemoCtc') {
    const archivo = elegirArchivo(red, /(^|model)/i)
    base.modelConfig.nemoCtc = { model: requerir('modelo CTC', archivo, carpeta) }
    return base
  }
  if (modelo.tipo === 'nemoTransducer') {
    base.modelConfig.transducer = {
      encoder: requerir('encoder', elegirArchivo(red, /encoder/i), carpeta),
      decoder: requerir('decoder', elegirArchivo(red, /decoder/i), carpeta),
      joiner: requerir('joiner', elegirArchivo(red, /joiner/i), carpeta),
    }
    base.modelConfig.modelType = 'nemo_transducer'
    return base
  }
  if (modelo.tipo === 'canary') {
    const idiomaCanary = IDIOMAS_CANARY.includes(idiomaBase) ? idiomaBase : 'es'
    base.modelConfig.canary = {
      encoder: requerir('encoder', elegirArchivo(red, /encoder/i), carpeta),
      decoder: requerir('decoder', elegirArchivo(red, /decoder/i), carpeta),
      srcLang: idiomaCanary,
      tgtLang: idiomaCanary,
      usePnc: 1,
    }
    return base
  }
  throw new Error(`Tipo de modelo no soportado: ${modelo.tipo}`)
}

function esBuffer(valor) {
  return Buffer.isBuffer(valor) || valor instanceof Uint8Array
}

async function prepararAudio(audio, { frecuencia = FRECUENCIA_ASR, usarFfmpeg = true, duracionMaxima = 600 } = {}) {
  if (audio && !esBuffer(audio) && audio.muestras instanceof Float32Array) {
    const original = audio.frecuenciaMuestreo || FRECUENCIA_ASR
    const { remuestrearLineal } = await import('./wav.js')
    const muestras = remuestrearLineal(audio.muestras, original, frecuencia)
    const duracion = audio.muestras.length / original
    if (duracion < 0.1) throw Object.assign(new Error('El audio es demasiado corto'), { code: 'audio_demasiado_corto' })
    if (duracion > duracionMaxima) throw Object.assign(new Error(`El audio supera el máximo de ${duracionMaxima} segundos`), { code: 'audio_demasiado_largo' })
    return { muestras, frecuenciaMuestreo: frecuencia, duracion }
  }
  if (!esBuffer(audio) || !audio.length) {
    throw Object.assign(new Error('Falta el audio'), { code: 'sin_audio' })
  }
  const buffer = Buffer.isBuffer(audio) ? audio : Buffer.from(audio)
  if (esWav(buffer)) {
    return prepararAudio16k(buffer, { frecuencia, duracionMaxima })
  }
  if (!usarFfmpeg) {
    throw Object.assign(new Error('Solo se aceptan archivos WAV'), { code: 'formato_no_soportado' })
  }
  let wav
  try {
    wav = await decodificarConFfmpeg(buffer)
  } catch (error) {
    if (error.code === 'formato_no_soportado') {
      throw Object.assign(new Error('Formato de audio no soportado (instalá ffmpeg o convertí a WAV)'), { code: 'formato_no_soportado' })
    }
    throw error
  }
  return prepararAudio16k(wav, { frecuencia, duracionMaxima })
}

function crearReconocedor(modelo, carpeta, opciones, idioma) {
  const { OfflineRecognizer } = cargarSherpa()
  return new OfflineRecognizer(construirConfig(carpeta, modelo, { ...opciones, idioma }))
}

export async function crearMotor({
  modelo: idModelo,
  directorioDatos,
  hilos = hilosPorDefecto(),
  proveedor = 'cpu',
  debug = 0,
  idioma = 'es',
  usarFfmpeg = true,
  duracionMaxima = 600,
} = {}) {
  if (!idModelo) throw new Error('Falta el id del modelo')
  const modelo = modeloPorId(idModelo)
  if (!modelo) throw new Error(`Modelo desconocido: ${idModelo}`)
  const directorio = resolverDirectorioDatos({ directorioDatos })
  if (!modeloInstalado(directorio, idModelo)) {
    throw Object.assign(new Error(`El modelo ${idModelo} no está instalado en ${directorio}`), { code: 'modelo_no_instalado' })
  }
  const carpeta = carpetaModelo(directorio, idModelo)
  const opciones = { hilos, proveedor, debug }
  const reconocedores = new Map()
  let cola = Promise.resolve()

  function reconocedorPara(idiomaPedido) {
    const clave = modelo.tipo === 'whisper' || modelo.tipo === 'canary'
      ? normalizarIdioma(idiomaPedido, normalizarIdioma(idioma))
      : 'unico'
    if (!reconocedores.has(clave)) {
      reconocedores.set(clave, crearReconocedor(modelo, carpeta, opciones, clave === 'unico' ? idioma : clave))
    }
    return reconocedores.get(clave)
  }

  const motor = {
    modelo,
    tipo: modelo.tipo,
    carpeta,
    transcribir: async ({ audio, idioma: idiomaPedido, tarea } = {}) => {
      const idiomaUsado = normalizarIdioma(idiomaPedido, normalizarIdioma(idioma))
      const preparado = await prepararAudio(audio, { usarFfmpeg, duracionMaxima })
      const correr = async () => {
        const reconocedor = reconocedorPara(idiomaUsado)
        const stream = reconocedor.createStream()
        stream.acceptWaveform({ sampleRate: FRECUENCIA_ASR, samples: preparado.muestras })
        const inicio = Date.now()
        if (typeof reconocedor.decodeAsync === 'function') {
          await reconocedor.decodeAsync(stream)
        } else {
          reconocedor.decode(stream)
        }
        const resultado = reconocedor.getResult(stream)
        const ms = Date.now() - inicio
        return {
          texto: String(resultado.text ?? '').trim(),
          modelo: modelo.id,
          tipo: modelo.tipo,
          idioma: idiomaUsado,
          idiomaDetectado: resultado.lang ?? '',
          duracion: Number(preparado.duracion.toFixed(3)),
          ms,
          rtf: preparado.duracion > 0 ? Number((ms / 1000 / preparado.duracion).toFixed(3)) : null,
          tokens: resultado.tokens ?? [],
          timestamps: resultado.timestamps ?? [],
          tarea: tarea ?? null,
        }
      }
      const siguiente = cola.then(correr, correr)
      // El error lo recibe quien llamó; acá solo se evita que corte la cola.
      cola = siguiente.catch((error) => console.log('transcripcion cola:', error.message))
      return siguiente
    },
    liberar: () => {
      reconocedores.clear()
    },
  }
  return motor
}
