import { test } from 'node:test'
import assert from 'node:assert/strict'
import { transcribirOcr, dedupCaracteres, detectarOcr } from '../src/index.js'

const caja = (name, x1, y1, x2, y2, score = 0.9) => ({ name, score, p1: { x: x1, y: y1 }, p2: { x: x2, y: y2 } })

test('transcribe dos renglones ordenados de arriba a abajo e izquierda a derecha', () => {
  const dets = [
    caja('B', 11, 0, 20, 10), caja('A', 0, 0, 10, 10),
    caja('D', 11, 20, 20, 30), caja('C', 0, 20, 10, 30),
  ]
  const r = transcribirOcr(dets)
  assert.equal(r.texto, 'AB\nCD')
  assert.equal(r.lineas.length, 2)
})

test('inserta espacio cuando el hueco supera el umbral', () => {
  const r = transcribirOcr([caja('H', 0, 0, 10, 10), caja('I', 30, 0, 40, 10)])
  assert.equal(r.texto, 'H I')
})

test('dedup descarta el mismo carácter detectado dos veces (conserva mayor score)', () => {
  const d = dedupCaracteres([
    { ...caja('A', 0, 0, 10, 10, 0.5), x1: 0, y1: 0, x2: 10, y2: 10, w: 10, h: 10 },
  ])
  assert.equal(d.length, 1)
  const r = transcribirOcr([caja('A', 0, 0, 10, 10, 0.5), caja('A', 0, 0, 10, 10, 0.9)])
  assert.equal(r.caracteres, 1)
})

test('usa names[id] cuando la detección no trae name', () => {
  const r = transcribirOcr([{ id: 1, score: 0.9, p1: { x: 0, y: 0 }, p2: { x: 10, y: 10 } }], { names: ['X', 'Y'] })
  assert.equal(r.texto, 'Y')
})

test('detectarOcr envía image_b64 y model y devuelve el JSON', async () => {
  let sent
  const fetchImpl = async (url, init) => {
    sent = { url, body: JSON.parse(init.body) }
    return { ok: true, json: async () => [{ id: 0 }] }
  }
  const out = await detectarOcr({ baseUrl: 'http://x/', imageB64: 'QUJD', model: 'caracteres', fetchImpl })
  assert.deepEqual(out, [{ id: 0 }])
  assert.equal(sent.url, 'http://x/image-ocr')
  assert.deepEqual(sent.body, { image_b64: 'QUJD', model: 'caracteres' })
})

test('detectarOcr lanza error con detail del servidor', async () => {
  const fetchImpl = async () => ({ ok: false, status: 404, json: async () => ({ detail: 'modelo_no_entrenado:x' }) })
  await assert.rejects(detectarOcr({ baseUrl: 'http://x', imageB64: 'QQ==', fetchImpl }), /OCR 404: modelo_no_entrenado:x/)
})
