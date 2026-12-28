import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolverDirectorioDatos, VARIABLE_DIRECTORIO, modeloInstalado } from '../src/rutas.js'
import { crearMotor } from '../src/motor.js'
import { listarModelos } from '../src/instalar.js'

test('resolverDirectorioDatos respeta opción, entorno y cwd', () => {
  assert.equal(resolverDirectorioDatos({ directorioDatos: '/x/datos', entorno: {}, cwd: '/tmp' }), '/x/datos')
  assert.equal(resolverDirectorioDatos({ entorno: { [VARIABLE_DIRECTORIO]: '/y/datos' }, cwd: '/tmp' }), '/y/datos')
  assert.equal(resolverDirectorioDatos({ entorno: {}, cwd: '/tmp' }), '/tmp/.greenborn-voces')
})

test('modeloInstalado detecta estructura y listarModelos marca instalados', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'gb-voces-'))
  try {
    const carpeta = join(raiz, 'vits-piper-es_ES-davefx-medium-int8')
    assert.equal(modeloInstalado(raiz, 'vits-piper-es_ES-davefx-medium-int8'), false)
    mkdirSync(carpeta, { recursive: true })
    writeFileSync(join(carpeta, 'tokens.txt'), 'x')
    assert.equal(modeloInstalado(raiz, 'vits-piper-es_ES-davefx-medium-int8'), true)
    const lista = await listarModelos({ directorioDatos: raiz })
    assert.equal(lista.filter((m) => m.instalado).length, 1)
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('crearMotor rechaza modelo desconocido o sin instalar', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'gb-voces-'))
  try {
    await assert.rejects(crearMotor({ modelo: 'nope', directorioDatos: raiz }), /Modelo desconocido/)
    await assert.rejects(
      crearMotor({ modelo: 'vits-piper-es_ES-davefx-medium-int8', directorioDatos: raiz }),
      /no está instalado/,
    )
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

const carpetaDemo = join(import.meta.dirname, '..', 'demo', 'datos')

test('integración: genera un WAV con un modelo instalado en demo/datos', {
  skip: !existsSync(carpetaDemo) ? 'sin modelos en demo/datos (correr: npm run cli -- instalar <id> --directorio demo/datos)' : false,
  timeout: 120000,
}, async () => {
  const { listarInstalados } = await import('../src/instalar.js')
  const { codificarWav } = await import('../src/wav.js')
  const instalados = await listarInstalados({ directorioDatos: carpetaDemo })
  const modelo = instalados.find((m) => m.tipo === 'vits') ?? instalados[0]
  assert.ok(modelo, 'debe haber un modelo instalado')
  const motor = await crearMotor({ modelo: modelo.id, directorioDatos: carpetaDemo })
  const eventos = []
  const audio = await motor.generar({
    texto: 'Hola, esto es una prueba.',
    velocidad: 1,
    alProgresar: (info) => eventos.push(info.etapa),
  })
  assert.ok(audio.muestras.length > audio.frecuenciaMuestreo * 0.3)
  assert.ok(audio.duracion > 0.3)
  assert.ok(eventos.includes('generando'))
  const wav = codificarWav(audio.muestras, audio.frecuenciaMuestreo)
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.ok(wav.length > 44)
})


test('listarInstalados conserva todos los modelos instalados en el catálogo', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'gb-voces-'))
  try {
    for (const id of ['pocket-tts-multilingue', 'kitten-tts-2-mini-es', 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11']) {
      const carpeta = join(raiz, id)
      mkdirSync(carpeta, { recursive: true })
      writeFileSync(join(carpeta, 'modelo.json'), JSON.stringify({ id }))
    }
    const { listarInstalados } = await import('../src/instalar.js')
    const instalados = await listarInstalados({ directorioDatos: raiz })
    assert.deepEqual(new Set(instalados.map((m) => m.id)), new Set([
      'pocket-tts-multilingue',
      'kitten-tts-2-mini-es',
      'sherpa-onnx-supertonic-3-tts-int8-2026-05-11',
    ]))
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})
