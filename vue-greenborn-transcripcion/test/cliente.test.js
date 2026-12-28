import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  eliminarModeloTranscripcion,
  instalarModeloTranscripcion,
  listarModelosTranscripcion,
  obtenerEstadoTranscripcion,
  obtenerTareaInstalacion,
  transcribirAudio,
} from '../src/cliente.js'

function fetchFalso(respuesta = {}) {
  const llamadas = []
  const impl = async (url, opciones = {}) => {
    llamadas.push({ url, opciones })
    if (respuesta.ok === false) {
      return { ok: false, status: respuesta.status ?? 500, json: async () => ({ detail: respuesta.detail ?? '' }) }
    }
    return { ok: true, status: 200, json: async () => respuesta.body ?? {} }
  }
  return { impl, llamadas }
}

test('cliente: lista, instala, consulta tarea y elimina modelos', async () => {
  const { impl, llamadas } = fetchFalso({ body: [{ id: 'm1' }] })
  const base = { baseUrl: 'http://localhost:3000/', path: '/transcripcion', fetchImpl: impl }
  assert.deepEqual(await listarModelosTranscripcion(base), [{ id: 'm1' }])
  assert.equal(llamadas[0].url, 'http://localhost:3000/transcripcion/modelos')
  assert.equal(llamadas[0].opciones.method, undefined)

  await instalarModeloTranscripcion({ ...base, id: 'm1' })
  assert.equal(llamadas[1].url, 'http://localhost:3000/transcripcion/modelos/instalar')
  assert.equal(llamadas[1].opciones.method, 'POST')
  assert.deepEqual(JSON.parse(llamadas[1].opciones.body), { id: 'm1' })

  await instalarModeloTranscripcion({ ...base, id: 'm1', forzar: true })
  assert.deepEqual(JSON.parse(llamadas[2].opciones.body), { id: 'm1', forzar: true })

  await obtenerTareaInstalacion({ ...base, tareaId: 'a/b' })
  assert.equal(llamadas[3].url, 'http://localhost:3000/transcripcion/tareas/a%2Fb')

  await eliminarModeloTranscripcion({ ...base, id: 'm un/o' })
  assert.equal(llamadas[4].url, 'http://localhost:3000/transcripcion/modelos/m%20un%2Fo')
  assert.equal(llamadas[4].opciones.method, 'DELETE')

  await obtenerEstadoTranscripcion(base)
  assert.equal(llamadas[5].url, 'http://localhost:3000/transcripcion/estado')
})

test('cliente: transcribir envía base64, modelo e idioma', async () => {
  const { impl, llamadas } = fetchFalso({ body: { texto: 'hola' } })
  const resultado = await transcribirAudio({
    baseUrl: '',
    fetchImpl: impl,
    audioB64: 'UklGRg==',
    modelo: 'm1',
    idioma: 'es',
  })
  assert.deepEqual(resultado, { texto: 'hola' })
  assert.equal(llamadas[0].url, '/transcripcion/transcribir')
  assert.equal(llamadas[0].opciones.method, 'POST')
  assert.deepEqual(JSON.parse(llamadas[0].opciones.body), {
    audio_b64: 'UklGRg==', modelo: 'm1', idioma: 'es',
  })
})

test('cliente: propaga status y detail en errores', async () => {
  const { impl } = fetchFalso({ ok: false, status: 409, detail: 'modelo_no_instalado:m1' })
  await assert.rejects(
    transcribirAudio({ baseUrl: '', fetchImpl: impl, audioB64: 'x', modelo: 'm1' }),
    (error) => error.status === 409 && error.detail === 'modelo_no_instalado:m1',
  )
})
