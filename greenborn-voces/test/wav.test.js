import { test } from 'node:test'
import assert from 'node:assert/strict'
import { codificarWav, decodificarWav, normalizarMuestras } from '../src/wav.js'

test('codificarWav arma un RIFF WAVE PCM mono de 16 bits', () => {
  const muestras = new Float32Array([0, 0.5, -0.5, 1, -1])
  const wav = codificarWav(muestras, 22050)
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.readUInt32LE(4), 36 + muestras.length * 2)
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
  assert.equal(wav.toString('ascii', 12, 16), 'fmt ')
  assert.equal(wav.readUInt16LE(20), 1)
  assert.equal(wav.readUInt16LE(22), 1)
  assert.equal(wav.readUInt32LE(24), 22050)
  assert.equal(wav.readUInt32LE(28), 22050 * 2)
  assert.equal(wav.readUInt16LE(34), 16)
  assert.equal(wav.toString('ascii', 36, 40), 'data')
  assert.equal(wav.readUInt32LE(40), muestras.length * 2)
  assert.equal(wav.length, 44 + muestras.length * 2)
  assert.equal(wav.readInt16LE(44), 0)
  assert.equal(wav.readInt16LE(46), Math.round(0.5 * 32767))
  assert.equal(wav.readInt16LE(48), Math.round(-0.5 * 32767))
  assert.equal(wav.readInt16LE(50), 32767)
  assert.equal(wav.readInt16LE(52), -32767)
})

test('normalizarMuestras lleva el pico a 0.95 y no amplifica si ya es mayor', () => {
  const normalizadas = normalizarMuestras(new Float32Array([0.1, -0.2, 0.0]))
  assert.ok(Math.abs(Math.abs(Math.min(...normalizadas)) - 0.95) < 1e-5)
  assert.ok(Math.abs(Math.max(...normalizadas) - 0.475) < 1e-5)
  const yaFuerte = new Float32Array([0, 1])
  assert.equal(normalizarMuestras(yaFuerte), yaFuerte)
  const silencio = new Float32Array([0, 0])
  assert.equal(normalizarMuestras(silencio), silencio)
})


test('decodificarWav recupera PCM 16 bits mono y mezcla estéreo a mono', () => {
  const original = new Float32Array([0, 0.5, -0.5, 1, -1])
  const decodificado = decodificarWav(codificarWav(original, 22050))
  assert.equal(decodificado.frecuenciaMuestreo, 22050)
  assert.equal(decodificado.canales, 1)
  assert.equal(decodificado.bits, 16)
  assert.equal(decodificado.muestras.length, original.length)
  for (let i = 0; i < original.length; i++) {
    assert.ok(Math.abs(decodificado.muestras[i] - original[i]) < 1e-3)
  }
  const estereo = Buffer.alloc(44 + 8)
  codificarWav(new Float32Array([0.5, -0.5]), 24000).copy(estereo, 0, 0, 44)
  estereo.writeUInt16LE(2, 22)
  estereo.writeUInt32LE(24000 * 4, 28)
  estereo.writeUInt16LE(4, 32)
  estereo.writeUInt32LE(8, 40)
  estereo.writeInt16LE(16384, 44)
  estereo.writeInt16LE(-16384, 46)
  estereo.writeInt16LE(-32768, 48)
  estereo.writeInt16LE(-32768, 50)
  const mezcla = decodificarWav(estereo)
  assert.equal(mezcla.canales, 2)
  assert.equal(mezcla.muestras.length, 2)
  assert.ok(Math.abs(mezcla.muestras[0]) < 1e-3)
  assert.ok(Math.abs(mezcla.muestras[1] + 1) < 1e-3)
})

test('decodificarWav rechaza archivos que no son WAV', () => {
  assert.throws(() => decodificarWav(Buffer.from('hola mundo')), /WAV inválido/)
})
