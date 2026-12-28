import { test } from 'node:test'
import assert from 'node:assert/strict'
import { codificarWav, normalizarMuestras } from '../src/wav.js'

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
