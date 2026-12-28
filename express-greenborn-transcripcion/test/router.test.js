import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { CATALOGO, VERSION, crearRouterTranscripcion } from '../src/index.js'

async function levantar(directorioDatos) {
  const app = express()
  app.use('/transcripcion', crearRouterTranscripcion({ directorioDatos }))
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  const base = `http://127.0.0.1:${server.address().port}/transcripcion`
  const cerrar = () => new Promise((resolve) => server.close(resolve))
  const pedir = async (ruta, opciones = {}) => {
    const res = await fetch(`${base}${ruta}`, opciones)
    let cuerpo = null
    try { cuerpo = await res.json() } catch { cuerpo = null }
    return { status: res.status, cuerpo }
  }
  return { pedir, cerrar }
}

test('router: modelos, estado y validaciones básicas', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gb-transcripcion-'))
  const { pedir, cerrar } = await levantar(dir)
  try {
    const modelos = await pedir('/modelos')
    assert.equal(modelos.status, 200)
    assert.equal(modelos.cuerpo.length, CATALOGO.length)
    assert.ok(modelos.cuerpo.every((m) => m.instalado === false))

    const estado = await pedir('/estado')
    assert.equal(estado.status, 200)
    assert.equal(estado.cuerpo.version, VERSION)
    assert.equal(estado.cuerpo.directorioDatos, dir)

    const sinId = await pedir('/modelos/instalar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    })
    assert.equal(sinId.status, 400)
    assert.equal(sinId.cuerpo.detail, 'falta_modelo')

    const desconocido = await pedir('/modelos/instalar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'nope' }),
    })
    assert.equal(desconocido.status, 404)
    assert.equal(desconocido.cuerpo.detail, 'modelo_desconocido:nope')

    const eliminar = await pedir(`/modelos/${CATALOGO[0].id}`, { method: 'DELETE' })
    assert.equal(eliminar.status, 200)
    assert.equal(eliminar.cuerpo.eliminado, false)

    const eliminarDesconocido = await pedir('/modelos/nope', { method: 'DELETE' })
    assert.equal(eliminarDesconocido.status, 404)

    const tarea = await pedir('/tareas/no-existe')
    assert.equal(tarea.status, 404)
    assert.equal(tarea.cuerpo.detail, 'tarea_no_encontrada')
  } finally {
    await cerrar()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('router: transcribir valida audio y modelo', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gb-transcripcion-'))
  const { pedir, cerrar } = await levantar(dir)
  try {
    const wavBase64 = Buffer.from('RIFF0000WAVEfmt ').toString('base64')
    const json = (cuerpo) => ({
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
    })

    const sinAudio = await pedir('/transcribir', json({}))
    assert.equal(sinAudio.status, 400)
    assert.equal(sinAudio.cuerpo.detail, 'sin_audio')

    const base64Malo = await pedir('/transcribir', json({ audio_b64: '!!!' }))
    assert.equal(base64Malo.status, 400)
    assert.equal(base64Malo.cuerpo.detail, 'invalid_base64')

    const modeloDesconocido = await pedir('/transcribir', json({ audio_b64: wavBase64, modelo: 'nope' }))
    assert.equal(modeloDesconocido.status, 404)
    assert.equal(modeloDesconocido.cuerpo.detail, 'modelo_desconocido:nope')

    const noInstalado = await pedir('/transcribir', json({ audio_b64: wavBase64, modelo: CATALOGO[0].id }))
    assert.equal(noInstalado.status, 409)
    assert.equal(noInstalado.cuerpo.detail, `modelo_no_instalado:${CATALOGO[0].id}`)

    const sinModelos = await pedir('/transcribir', json({ audio_b64: wavBase64 }))
    assert.equal(sinModelos.status, 409)
    assert.equal(sinModelos.cuerpo.detail, 'sin_modelos_instalados')

    const jsonMalo = await pedir('/transcribir', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{mal',
    })
    assert.equal(jsonMalo.status, 400)
    assert.equal(jsonMalo.cuerpo.detail, 'invalid_json')

    const multipartSinAudio = await pedir('/transcribir', { method: 'POST', body: new FormData() })
    assert.equal(multipartSinAudio.status, 400)
    assert.equal(multipartSinAudio.cuerpo.detail, 'sin_audio')
  } finally {
    await cerrar()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('router: idioma inválido para Canary cuando está instalado', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gb-transcripcion-'))
  const id = 'sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr-int8'
  const { mkdirSync, writeFileSync } = await import('node:fs')
  mkdirSync(join(dir, id), { recursive: true })
  writeFileSync(join(dir, id, 'tokens.txt'), 'x')
  writeFileSync(join(dir, id, 'encoder.int8.onnx'), 'x')
  writeFileSync(join(dir, id, 'decoder.int8.onnx'), 'x')
  writeFileSync(join(dir, id, 'modelo.json'), JSON.stringify({ id }))
  const { pedir, cerrar } = await levantar(dir)
  try {
    const res = await pedir('/transcribir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audio_b64: Buffer.from('RIFF0000WAVEfmt ').toString('base64'), modelo: id, idioma: 'pt' }),
    })
    assert.equal(res.status, 400)
    assert.equal(res.cuerpo.detail, 'idioma_no_soportado:pt')
  } finally {
    await cerrar()
    rmSync(dir, { recursive: true, force: true })
  }
})
