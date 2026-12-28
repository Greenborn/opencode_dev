import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import express, { Router } from 'express'
import multer from 'multer'
import { CATALOGO, IDIOMAS_CANARY, MODELO_POR_DEFECTO, modeloPorId, ordenarModelos } from './catalogo.js'
import { elegirModelo, eliminarModelo, instalarModelo, listarModelos } from './instalar.js'
import { crearMotor } from './motor.js'
import { modeloInstalado, resolverDirectorioDatos } from './rutas.js'

const require = createRequire(import.meta.url)
export const VERSION = require('../package.json').version

function mensajeError(error) {
  return error?.message ?? String(error)
}

function limpiarBase64(texto) {
  if (typeof texto !== 'string') return ''
  const limpio = texto.trim()
  return limpio.startsWith('data:') ? limpio.slice(limpio.indexOf(',') + 1) : limpio
}

// Router Express para transcripción local.
//   GET    /modelos              catálogo con estado instalado
//   POST   /modelos/instalar     { id, forzar? } -> tarea asíncrona (202) o ya instalado (200)
//   GET    /tareas/:id           estado/progreso de una instalación
//   DELETE /modelos/:id          elimina un modelo instalado
//   POST   /transcribir          JSON { audio_b64, modelo?, idioma? } o multipart (campo audio)
//   GET    /estado               versión, directorio y opciones
export function crearRouterTranscripcion({
  directorioDatos,
  hilos,
  proveedor = 'cpu',
  debug = 0,
  idiomaPorDefecto = 'es',
  modeloPorDefecto = MODELO_POR_DEFECTO,
  limiteMb = 100,
  motoresMax = 3,
  usarFfmpeg = true,
  duracionMaxima = 600,
} = {}) {
  const router = Router()
  const tareas = new Map()
  const tareasActivasPorModelo = new Map()
  const motores = new Map()
  const limiteBytes = Math.max(1, limiteMb) * 1024 * 1024
  const subida = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: limiteBytes, files: 1 },
  })

  router.use(express.json({ limit: `${Math.max(1, limiteMb + 1)}mb` }))

  function directorio() {
    return resolverDirectorioDatos({ directorioDatos })
  }

  function podarTareas() {
    if (tareas.size <= 80) return
    const terminadas = [...tareas.values()]
      .filter((tarea) => tarea.estado !== 'en_curso')
      .sort((a, b) => a.iniciadoEn.localeCompare(b.iniciadoEn))
    while (tareas.size > 60 && terminadas.length) {
      const vieja = terminadas.shift()
      tareas.delete(vieja.id)
    }
  }

  async function obtenerMotor(idModelo) {
    const existente = motores.get(idModelo)
    if (existente) {
      motores.delete(idModelo)
      motores.set(idModelo, existente)
      return existente
    }
    const promesa = crearMotor({
      modelo: idModelo,
      directorioDatos: directorio(),
      hilos,
      proveedor,
      debug,
      idioma: idiomaPorDefecto,
      usarFfmpeg,
      duracionMaxima,
    })
    motores.set(idModelo, promesa)
    try {
      const motor = await promesa
      if (motores.get(idModelo) === promesa) motores.set(idModelo, motor)
      while (motores.size > Math.max(1, motoresMax)) {
        const [masViejo, valor] = motores.entries().next().value
        if (masViejo === idModelo) break
        motores.delete(masViejo)
        Promise.resolve(valor).then((m) => m?.liberar?.()).catch((error) => console.log(`transcripcion liberar ${masViejo}:`, error))
      }
      return motor
    } catch (error) {
      if (motores.get(idModelo) === promesa) motores.delete(idModelo)
      throw error
    }
  }

  router.get('/estado', async (req, res) => {
    try {
      const dir = directorio()
      const instalados = CATALOGO.filter((modelo) => modeloInstalado(dir, modelo.id)).map((modelo) => modelo.id)
      return res.json({
        version: VERSION,
        directorioDatos: dir,
        idiomaPorDefecto,
        modeloPorDefecto,
        modelosInstalados: instalados,
        usarFfmpeg,
        motoresEnMemoria: motores.size,
      })
    } catch (error) {
      console.error('transcripcion estado:', error)
      return res.status(500).json({ detail: 'error_estado' })
    }
  })

  router.get('/modelos', async (req, res) => {
    try {
      const orden = typeof req.query.orden === 'string' ? req.query.orden : undefined
      const modelos = await listarModelos({ directorioDatos: directorio() })
      return res.json(orden ? ordenarModelos(modelos, orden) : modelos)
    } catch (error) {
      console.error('transcripcion modelos:', error)
      return res.status(500).json({ detail: 'error_modelos' })
    }
  })

  router.post('/modelos/instalar', async (req, res) => {
    try {
      const { id, modelo, forzar } = req.body || {}
      const idModelo = id || modelo
      if (typeof idModelo !== 'string' || !idModelo) {
        return res.status(400).json({ detail: 'falta_modelo' })
      }
      if (!modeloPorId(idModelo)) {
        return res.status(404).json({ detail: `modelo_desconocido:${idModelo}` })
      }
      const dir = directorio()
      if (!forzar && modeloInstalado(dir, idModelo)) {
        return res.json({ id: idModelo, instalado: true, estado: 'instalado', yaInstalado: true })
      }
      const tareaIdActiva = tareasActivasPorModelo.get(idModelo)
      if (tareaIdActiva && tareas.has(tareaIdActiva)) {
        return res.status(202).json({ tareaId: tareaIdActiva, id: idModelo, estado: 'en_curso' })
      }
      const tareaId = randomUUID()
      const tarea = {
        id: tareaId,
        idModelo,
        estado: 'en_curso',
        etapa: 'iniciando',
        fraccion: 0,
        bytes: 0,
        total: null,
        error: null,
        iniciadoEn: new Date().toISOString(),
        terminadoEn: null,
      }
      tareas.set(tareaId, tarea)
      tareasActivasPorModelo.set(idModelo, tareaId)
      podarTareas()
      instalarModelo(idModelo, {
        directorioDatos: dir,
        forzar: Boolean(forzar),
        alProgresar: (info) => {
          if (info.etapa) tarea.etapa = info.etapa
          if (info.fraccion !== undefined) tarea.fraccion = info.fraccion
          if (info.bytes !== undefined) tarea.bytes = info.bytes
          if (info.total !== undefined) tarea.total = info.total
        },
      }).then(() => {
        tarea.estado = 'listo'
        tarea.etapa = 'listo'
        tarea.fraccion = 1
        tarea.terminadoEn = new Date().toISOString()
        tareasActivasPorModelo.delete(idModelo)
        motores.delete(idModelo)
      }).catch((error) => {
        tarea.estado = 'error'
        tarea.etapa = 'error'
        tarea.error = mensajeError(error)
        tarea.terminadoEn = new Date().toISOString()
        tareasActivasPorModelo.delete(idModelo)
        console.error(`transcripcion instalar ${idModelo}:`, error)
      })
      return res.status(202).json({ tareaId, id: idModelo, estado: 'en_curso' })
    } catch (error) {
      console.error('transcripcion instalar:', error)
      return res.status(500).json({ detail: 'error_instalacion' })
    }
  })

  router.get('/tareas/:id', (req, res) => {
    const tarea = tareas.get(req.params.id)
    if (!tarea) return res.status(404).json({ detail: 'tarea_no_encontrada' })
    return res.json({
      tareaId: tarea.id,
      id: tarea.idModelo,
      estado: tarea.estado,
      etapa: tarea.etapa,
      fraccion: tarea.fraccion,
      bytes: tarea.bytes,
      total: tarea.total,
      error: tarea.error,
      iniciadoEn: tarea.iniciadoEn,
      terminadoEn: tarea.terminadoEn,
    })
  })

  router.delete('/modelos/:id', async (req, res) => {
    try {
      const id = req.params.id
      if (!modeloPorId(id)) return res.status(404).json({ detail: `modelo_desconocido:${id}` })
      if (tareasActivasPorModelo.has(id)) {
        return res.status(409).json({ detail: 'instalacion_en_curso' })
      }
      const eliminado = await eliminarModelo(id, { directorioDatos: directorio() })
      motores.delete(id)
      return res.json({ id, eliminado })
    } catch (error) {
      console.error('transcripcion eliminar:', error)
      return res.status(500).json({ detail: 'error_eliminar' })
    }
  })

  function leerEntradaAudio(req) {
    if (req.file) {
      return {
        audio: req.file.buffer,
        modelo: req.body?.modelo || req.body?.model || undefined,
        idioma: req.body?.idioma || undefined,
      }
    }
    const body = req.body || {}
    const b64 = limpiarBase64(body.audio_b64 ?? body.audio ?? '')
    if (!b64) {
      return { error: 'sin_audio' }
    }
    let audio
    try {
      audio = Buffer.from(b64, 'base64')
    } catch (error) {
      console.log('transcripcion base64:', error)
      return { error: 'invalid_base64' }
    }
    if (!audio.length) return { error: 'invalid_base64' }
    return {
      audio,
      modelo: body.modelo || body.model || undefined,
      idioma: body.idioma || undefined,
    }
  }

  router.post('/transcribir', subida.single('audio'), async (req, res) => {
    try {
      const entrada = leerEntradaAudio(req)
      if (entrada.error) return res.status(400).json({ detail: entrada.error })
      const dir = directorio()
      let idModelo = entrada.modelo
      if (idModelo) {
        if (typeof idModelo !== 'string') return res.status(400).json({ detail: 'invalid_param:modelo' })
        if (!modeloPorId(idModelo)) return res.status(404).json({ detail: `modelo_desconocido:${idModelo}` })
        if (!modeloInstalado(dir, idModelo)) return res.status(409).json({ detail: `modelo_no_instalado:${idModelo}` })
      } else {
        idModelo = elegirModelo({ directorioDatos: dir, modeloPorDefecto })
        if (!idModelo) return res.status(409).json({ detail: 'sin_modelos_instalados' })
      }
      let idioma = idiomaPorDefecto
      if (entrada.idioma !== undefined) {
        if (typeof entrada.idioma !== 'string' || !entrada.idioma.trim()) {
          return res.status(400).json({ detail: 'invalid_param:idioma' })
        }
        idioma = entrada.idioma.trim().toLowerCase().split(/[-_]/)[0]
        const modelo = modeloPorId(idModelo)
        if (modelo?.tipo === 'canary' && !IDIOMAS_CANARY.includes(idioma)) {
          return res.status(400).json({ detail: `idioma_no_soportado:${idioma}` })
        }
      }
      const motor = await obtenerMotor(idModelo)
      const resultado = await motor.transcribir({ audio: entrada.audio, idioma })
      return res.json(resultado)
    } catch (error) {
      const codigo = error?.code
      if (codigo === 'sin_audio') return res.status(400).json({ detail: 'sin_audio' })
      if (codigo === 'audio_invalido' || codigo === 'audio_vacio' || codigo === 'audio_demasiado_corto' || codigo === 'audio_demasiado_largo') {
        return res.status(400).json({ detail: codigo })
      }
      if (codigo === 'formato_no_soportado') {
        return res.status(415).json({ detail: 'formato_no_soportado' })
      }
      if (codigo === 'modelo_no_instalado') {
        return res.status(409).json({ detail: 'modelo_no_instalado' })
      }
      console.error('transcripcion transcribir:', error)
      return res.status(500).json({ detail: 'error_transcripcion' })
    }
  })

  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error?.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ detail: 'audio_demasiado_grande' })
    }
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({ detail: 'audio_demasiado_grande' })
    }
    if (error?.type === 'entity.parse.failed') {
      return res.status(400).json({ detail: 'invalid_json' })
    }
    if (error?.name === 'MulterError') {
      return res.status(400).json({ detail: `invalid_multipart:${error.code}` })
    }
    console.error('transcripcion error:', error)
    return res.status(500).json({ detail: 'error_interno' })
  })

  return router
}
