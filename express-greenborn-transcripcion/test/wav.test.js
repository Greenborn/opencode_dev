import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { codificarWav, decodificarWav, esWav, prepararAudio16k, remuestrearLineal } from '../src/wav.js'

const fixture = join(import.meta.dirname, 'fixtures', 'muestra-es.wav')

test('codificarWav y decodificarWav hacen ida y vuelta', () => {
  const muestras = new Float32Array([0, 0.5, -0.5, 1, -1])
  const wav = codificarWav(muestras, 16000)
  assert.ok(esWav(wav))
  const dec = decodificarWav(wav)
  assert.equal(dec.frecuenciaMuestreo, 16000)
  assert.equal(dec.canales, 1)
  assert.equal(dec.bits, 16)
  assert.equal(dec.muestras.length, muestras.length)
  for (let i = 0; i < muestras.length; i++) assert.ok(Math.abs(dec.muestras[i] - muestras[i]) < 1e-4)
})

test('decodificarWav mezcla estéreo a mono', () => {
  const datos = Buffer.alloc(8)
  datos.writeInt16LE(16384, 0)
  datos.writeInt16LE(0, 2)
  datos.writeInt16LE(-16384, 4)
  datos.writeInt16LE(16384, 6)
  const cabecera = codificarWav(new Float32Array(1), 16000).subarray(0, 44)
  cabecera.writeUInt16LE(2, 22)
  cabecera.writeUInt32LE(16000 * 4, 28)
  cabecera.writeUInt16LE(4, 32)
  cabecera.writeUInt32LE(datos.length, 40)
  const wav = Buffer.concat([cabecera, datos])
  const dec = decodificarWav(wav)
  assert.equal(dec.canales, 2)
  assert.equal(dec.muestras.length, 2)
  assert.ok(Math.abs(dec.muestras[0] - 0.25) < 1e-4)
  assert.ok(Math.abs(dec.muestras[1]) < 1e-4)
})

test('decodificarWav rechaza contenido que no es WAV', () => {
  assert.throws(() => decodificarWav(Buffer.from('no es un wav')), /WAV inválido/)
})

test('remuestrearLineal cambia la longitud e interpola', () => {
  const origen = new Float32Array([0, 1, 0, -1])
  const doble = remuestrearLineal(origen, 8000, 16000)
  assert.equal(doble.length, 8)
  assert.ok(Math.abs(doble[1] - 0.5) < 1e-6)
  assert.ok(Math.abs(doble[2] - 1) < 1e-6)
  const igual = remuestrearLineal(origen, 16000, 16000)
  assert.equal(igual, origen)
  assert.throws(() => remuestrearLineal(origen, 0, 16000), /Frecuencia/)
})

test('prepararAudio16k convierte el fixture a 16 kHz mono', () => {
  const wav = readFileSync(fixture)
  const preparado = prepararAudio16k(wav)
  assert.equal(preparado.frecuenciaMuestreo, 16000)
  assert.ok(preparado.duracion > 3 && preparado.duracion < 10)
  assert.equal(preparado.muestras.length, Math.round(preparado.duracion * 16000))
})

test('prepararAudio16k marca códigos de error esperados', () => {
  assert.throws(() => prepararAudio16k(Buffer.from('hola')), (e) => e.code === 'audio_invalido')
  const corto = codificarWav(new Float32Array(100), 16000)
  assert.throws(() => prepararAudio16k(corto), (e) => e.code === 'audio_demasiado_corto')
  const wav = readFileSync(fixture)
  assert.throws(() => prepararAudio16k(wav, { duracionMaxima: 1 }), (e) => e.code === 'audio_demasiado_largo')
})
