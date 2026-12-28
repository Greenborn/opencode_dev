import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CATALOGO, crearMotor, listarInstalados, modeloInstalado } from '../src/index.js'

const directorioDemo = join(import.meta.dirname, '..', 'demo', 'datos')
const fixture = join(import.meta.dirname, 'fixtures', 'muestra-es.wav')
const hayModelos = CATALOGO.some((modelo) => modeloInstalado(directorioDemo, modelo.id))

test('integración: transcribe el fixture con un modelo instalado en demo/datos', {
  skip: hayModelos ? false : 'sin modelos en demo/datos (instalar uno desde la demo o con instalarModelo)',
  timeout: 180000,
}, async () => {
  const instalados = await listarInstalados({ directorioDatos: directorioDemo })
  const modelo = instalados.find((m) => m.recomendado) ?? instalados[0]
  const motor = await crearMotor({ modelo: modelo.id, directorioDatos: directorioDemo, idioma: 'es' })
  const wav = readFileSync(fixture)
  const resultado = await motor.transcribir({ audio: wav, idioma: 'es' })
  assert.match(resultado.texto.toLowerCase(), /prueba|transcripci/)
  assert.equal(resultado.modelo, modelo.id)
  assert.ok(resultado.duracion > 3)
  assert.ok(resultado.ms > 0)
  assert.ok(Array.isArray(resultado.tokens))
})
