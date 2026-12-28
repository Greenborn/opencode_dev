import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  VERSION,
  elegirModelo,
  eliminarModelos,
  estado,
  generarAudio,
  generarWav,
  instalarModelos,
  leerTexto,
  listarInstalados,
  listarModelos,
  listarVoces,
  ordenarModelos,
} from '../src/index.js'

function crearEntorno() {
  const raiz = mkdtempSync(join(tmpdir(), 'gb-voces-admin-'))
  const instalarFalso = (id) => {
    mkdirSync(join(raiz, id), { recursive: true })
    writeFileSync(join(raiz, id, 'modelo.json'), JSON.stringify({ id }))
  }
  return { raiz, instalarFalso }
}

test('listarModelos acepta orden e instalados y ordenarModelos valida el orden', async () => {
  const { raiz, instalarFalso } = crearEntorno()
  try {
    instalarFalso('pocket-tts-multilingue')
    const porId = await listarModelos({ directorioDatos: raiz, orden: 'id' })
    assert.deepEqual(porId.map((m) => m.id), [...porId.map((m) => m.id)].sort())
    const porTamano = await listarModelos({ directorioDatos: raiz, orden: 'tamano' })
    for (let i = 1; i < porTamano.length; i++) assert.ok(porTamano[i - 1].tamanoMB <= porTamano[i].tamanoMB)
    const instalados = await listarModelos({ directorioDatos: raiz, instalados: true, orden: 'humanidad' })
    assert.deepEqual(instalados.map((m) => m.id), ['pocket-tts-multilingue'])
    assert.deepEqual((await listarInstalados({ directorioDatos: raiz, orden: 'id' })).map((m) => m.id), ['pocket-tts-multilingue'])
    assert.throws(() => ordenarModelos(porId, 'desconocido'), /Orden desconocido/)
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('listarVoces filtra por modelo e idioma y marca instalados', async () => {
  const { raiz, instalarFalso } = crearEntorno()
  try {
    instalarFalso('sherpa-onnx-supertonic-3-tts-int8-2026-05-11')
    const todas = await listarVoces({ directorioDatos: raiz })
    assert.equal(todas[0].modelo, 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11')
    assert.equal(todas[0].instalado, true)
    assert.equal(todas[0].humanidad, 9)
    assert.equal(todas[0].roboticidad, 1)
    const en = await listarVoces({ directorioDatos: raiz, modelo: 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11', idioma: 'en' })
    assert.equal(en.length, 1)
    assert.equal(en[0].voces.length, 10)
    const kokoroEs = await listarVoces({ directorioDatos: raiz, modelo: 'kokoro-int8-multi-lang-v1_0', idioma: 'es' })
    assert.deepEqual(kokoroEs[0].voces.map((v) => v.id), ['ef_dora', 'em_alex', 'em_santa'])
    await assert.rejects(listarVoces({ directorioDatos: raiz, modelo: 'nope' }), /Modelo desconocido/)
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('elegirModelo resuelve por modelo, voz, único instalado o mayor humanidad', async () => {
  const { raiz, instalarFalso } = crearEntorno()
  try {
    await assert.rejects(elegirModelo({ directorioDatos: raiz }), /No hay modelos instalados/)
    await assert.rejects(elegirModelo({ directorioDatos: raiz, modelo: 'nope' }), /Modelo desconocido/)
    instalarFalso('vits-piper-es_ES-davefx-medium-int8')
    assert.equal(await elegirModelo({ directorioDatos: raiz }), 'vits-piper-es_ES-davefx-medium-int8')
    instalarFalso('pocket-tts-multilingue')
    assert.equal(await elegirModelo({ directorioDatos: raiz }), 'pocket-tts-multilingue')
    assert.equal(await elegirModelo({ directorioDatos: raiz, voz: 'es_ES-davefx-medium' }), 'vits-piper-es_ES-davefx-medium-int8')
    assert.equal(await elegirModelo({ directorioDatos: raiz, modelo: 'vits-piper-es_ES-davefx-medium-int8' }), 'vits-piper-es_ES-davefx-medium-int8')
    instalarFalso('vits-piper-es_ES-miro-high-int8')
    await assert.rejects(elegirModelo({ directorioDatos: raiz, voz: 'F1' }), /no está instalado/)
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('instalarModelos y eliminarModelos validan y eliminan en lote', async () => {
  const { raiz, instalarFalso } = crearEntorno()
  try {
    await assert.rejects(instalarModelos([], { directorioDatos: raiz }), /Falta el id del modelo/)
    await assert.rejects(eliminarModelos([], { directorioDatos: raiz }), /Falta el id del modelo/)
    instalarFalso('pocket-tts-multilingue')
    instalarFalso('kitten-tts-2-mini-es')
    const resultados = await eliminarModelos(['pocket-tts-multilingue', 'kitten-tts-2-mini-es', 'pocket-tts-multilingue'], { directorioDatos: raiz })
    assert.deepEqual(resultados.map((r) => r.eliminado), [true, true, false])
    assert.equal((await listarInstalados({ directorioDatos: raiz })).length, 0)
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('estado, leerTexto y generar sin modelos instalados', async () => {
  const { raiz } = crearEntorno()
  try {
    const info = await estado({ directorioDatos: raiz })
    assert.equal(info.version, VERSION)
    assert.equal(info.directorioDatos, raiz)
    const archivo = join(raiz, 'texto.txt')
    writeFileSync(archivo, 'Hola desde archivo')
    assert.equal(await leerTexto({ texto: 'Hola' }), 'Hola')
    assert.equal(await leerTexto({ archivo: 'texto.txt', cwd: raiz }), 'Hola desde archivo')
    await assert.rejects(leerTexto({}), /Falta el texto/)
    await assert.rejects(generarAudio({ texto: 'Hola', directorioDatos: raiz }), /No hay modelos instalados/)
    await assert.rejects(generarWav({ texto: 'Hola', directorioDatos: raiz }), /No hay modelos instalados/)
    await assert.rejects(generarAudio({ texto: '  ', directorioDatos: raiz }), /vacío/)
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})
