import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FRECUENCIA_ASR,
  audioAWav16kBase64,
  blobABase64,
  bytesABase64,
  codificarWavMono,
  decodificarAudioA16k,
  remuestrear,
} from '../src/audio.js'

test('remuestrear interpola y conserva la longitud proporcional', () => {
  const origen = new Float32Array([0, 1, 0, -1])
  const doble = remuestrear(origen, 8000, 16000)
  assert.equal(doble.length, 8)
  assert.ok(Math.abs(doble[1] - 0.5) < 1e-6)
  assert.ok(Math.abs(doble[2] - 1) < 1e-6)
  assert.equal(remuestrear(origen, 16000, 16000), origen)
  assert.throws(() => remuestrear(origen, 0, 16000), /Frecuencia/)
})

test('codificarWavMono arma una cabecera WAV válida', () => {
  const muestras = new Float32Array([0, 0.5, -0.5])
  const wav = codificarWavMono(muestras, FRECUENCIA_ASR)
  assert.equal(wav.length, 44 + muestras.length * 2)
  const texto = (inicio, fin) => String.fromCharCode(...wav.subarray(inicio, fin))
  const vista = new DataView(wav.buffer)
  assert.equal(texto(0, 4), 'RIFF')
  assert.equal(texto(8, 12), 'WAVE')
  assert.equal(texto(12, 16), 'fmt ')
  assert.equal(texto(36, 40), 'data')
  assert.equal(vista.getUint16(22, true), 1)
  assert.equal(vista.getUint32(24, true), FRECUENCIA_ASR)
  assert.equal(vista.getUint16(34, true), 16)
  assert.equal(vista.getUint32(40, true), muestras.length * 2)
  assert.equal(vista.getInt16(44, true), 0)
  assert.ok(Math.abs(vista.getInt16(46, true) - 16383) <= 1)
})

test('bytesABase64 y blobABase64 coinciden con Buffer', async () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 255])
  assert.equal(bytesABase64(bytes), Buffer.from(bytes).toString('base64'))
  const blob = new Blob([bytes])
  assert.equal(await blobABase64(blob), Buffer.from(bytes).toString('base64'))
})

test('decodificarAudioA16k usa el fallback manual sin OfflineAudioContext', async () => {
  const muestras = new Float32Array(800).map((_, i) => Math.sin(i / 10))
  const buffer = {
    duration: 0.1,
    sampleRate: 8000,
    numberOfChannels: 1,
    length: muestras.length,
    getChannelData: () => muestras,
  }
  class FakeAudioContext {
    decodeAudioData(datos, ok) { ok(buffer) }
    async close() {}
  }
  const resultado = await decodificarAudioA16k(new Blob([new Uint8Array(8)]), {
    AudioContextClass: FakeAudioContext,
    OfflineAudioContextClass: null,
  })
  assert.equal(resultado.frecuenciaMuestreo, 16000)
  assert.equal(resultado.muestras.length, 1600)
  assert.ok(Math.abs(resultado.duracion - 0.1) < 1e-9)
})

test('audioAWav16kBase64 devuelve WAV en base64 y duración', async () => {
  const buffer = {
    duration: 0.1,
    sampleRate: 16000,
    numberOfChannels: 1,
    length: 1600,
    getChannelData: () => new Float32Array(1600),
  }
  class FakeAudioContext {
    decodeAudioData(datos, ok) { ok(buffer) }
    async close() {}
  }
  const resultado = await audioAWav16kBase64(new Blob([new Uint8Array(8)]), {
    AudioContextClass: FakeAudioContext,
    OfflineAudioContextClass: null,
  })
  const bytes = Buffer.from(resultado.audioB64, 'base64')
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF')
  assert.equal(bytes.length, 44 + 1600 * 2)
  assert.equal(resultado.frecuenciaMuestreo, 16000)
  assert.ok(Math.abs(resultado.duracion - 0.1) < 1e-9)
})
