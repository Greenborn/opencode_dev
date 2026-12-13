import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import express from 'express'
import request from 'supertest'
import {
  nms, pyRound, parseOnnxNames, parseNamesYaml, buildNameMap, postprocess,
  readOnnxMetadata, createOcrRouter, detectarImagen, modelosDeCarpeta,
  tileGrid, planTiles, mergeDetections,
} from '../src/index.js'

test('pyRound redondea como Python (bancario)', () => {
  assert.equal(pyRound(2.5), 2)
  assert.equal(pyRound(3.5), 4)
  assert.equal(pyRound(2.4), 2)
  assert.equal(pyRound(2.6), 3)
})

test('parseOnnxNames lee el dict de metadatos de YOLOv5', () => {
  assert.deepEqual(parseOnnxNames("{0: 'A', 1: 'B', 3: '_persona'}"), ['A', 'B', null, '_persona'])
  assert.deepEqual(parseOnnxNames(''), [])
})

test('parseNamesYaml lee la línea names', () => {
  assert.deepEqual(parseNamesYaml("nc: 2\nnames: ['char', \"a b\"]\n"), ['char', 'a b'])
})

test('buildNameMap resuelve por nombre y descarta clases eliminadas', () => {
  const m = buildNameMap(['A', 'X', 'C'], ['C', 'A'])
  assert.equal(m.get(0), 1)
  assert.equal(m.has(1), false)
  assert.equal(m.get(2), 0)
})

test('nms suprime duplicados de la misma clase y conserva clases distintas', () => {
  const boxes = [[0, 0, 10, 10], [1, 1, 10, 10], [0, 0, 10, 10]]
  const scores = [0.9, 0.8, 0.7]
  // caja 1 (misma clase, IoU 0.81) suprimida; caja 2 es de otra clase y se conserva
  assert.deepEqual(nms(boxes, scores, 0.5, 10, [0, 0, 1]), [0, 2])
})

test('nms nested: contenedor "_" conserva contenido anidado', () => {
  // contenedor [0..100] (área 10000) y contenido [0..84,0..83] (área 6972):
  // IoU 0.70 > 0.5, contención 100% y ratio de áreas 0.70 <= 0.80
  const boxes = [[0, 0, 100, 100], [0, 0, 84, 83]]
  const scores = [0.9, 0.8]
  const sinNest = nms(boxes, scores, 0.5, 10, [0, 0], true, new Set())
  const conNest = nms(boxes, scores, 0.5, 10, [0, 0], true, new Set([0]))
  assert.deepEqual(sinNest, [0])
  assert.deepEqual(conNest, [0, 1])
})

test('postprocess aplica umbral y des-escala a coordenadas originales', () => {
  // una fila: cx,cy,w,h,conf,cls0,cls1 en espacio 640 con r=1, dw=dh=0
  const data = Float32Array.from([320, 320, 20, 20, 0.9, 0.1, 0.95, 100, 100, 10, 10, 0.01, 0.0, 0.0])
  const dets = postprocess(data, [1, 2, 7], { h: 640, w: 640 }, { r: 1, dw: 0, dh: 0 }, 0.25, 0.45, 300, ['a', 'b'])
  // la segunda fila tiene score 0 y se descarta por el umbral
  assert.equal(dets.length, 1)
  assert.equal(dets[0].id, 1)
  assert.deepEqual(dets[0].p1, { x: 310, y: 310 })
  assert.deepEqual(dets[0].p2, { x: 330, y: 330 })
})

test('readOnnxMetadata lee names del modelo real (si está disponible)', async (t) => {
  const model = process.env.OCR_TEST_MODEL
  if (!model) return t.skip('definir OCR_TEST_MODEL con la ruta a un .onnx')
  const meta = readOnnxMetadata(readFileSync(model))
  assert.ok(meta.names, 'el modelo debe tener metadato names')
  assert.ok(parseOnnxNames(meta.names).length > 0)
})

test('router: 400 sin imagen, 404 modelo inexistente', async () => {
  const app = express()
  app.use(express.json({ limit: '20mb' }))
  app.use('/image-ocr', createOcrRouter({ modelPath: '/no/existe.onnx', globalNames: ['a'] }))
  const r1 = await request(app).post('/image-ocr').send({})
  assert.equal(r1.status, 400)
  const r2 = await request(app).post('/image-ocr').send({ image_b64: Buffer.from('x').toString('base64') })
  assert.equal(r2.status, 404)
  const r3 = await request(app).post('/image-ocr').send({ image_b64: Buffer.from('x').toString('base64'), model: 'zz' })
  assert.equal(r3.status, 404)
})

test('router integración con modelo real (si OCR_TEST_MODEL y OCR_TEST_IMAGE)', async (t) => {
  const model = process.env.OCR_TEST_MODEL
  const img = process.env.OCR_TEST_IMAGE
  if (!model || !img) return t.skip('definir OCR_TEST_MODEL y OCR_TEST_IMAGE')
  const names = parseNamesYaml(await readFile(process.env.OCR_TEST_NAMES ?? path.join(path.dirname(model), '..', '..', '..', '..', 'yolov5', 'data', 'ocr.yaml'), 'utf-8').catch(() => 'names: []'))
  const app = express()
  app.use(express.json({ limit: '20mb' }))
  app.use('/image-ocr', createOcrRouter({ modelPath: model, globalNames: names }))
  const res = await request(app).post('/image-ocr').send({ image_b64: readFileSync(img).toString('base64') })
  assert.equal(res.status, 200)
  assert.ok(Array.isArray(res.body))
  for (const d of res.body) {
    assert.ok(typeof d.name === 'string')
    assert.ok(d.p1.x <= d.p2.x && d.p1.y <= d.p2.y)
  }
})

test('tileGrid cubre toda la imagen sin salirse', () => {
  for (const offset of [0, 128]) {
    const grid = tileGrid(600, 300, 256, offset)
    assert.equal(grid.reduce((s, t) => s + t.w * t.h, 0), 600 * 300)
    assert.ok(grid.every(t => t.x >= 0 && t.y >= 0 && t.x + t.w <= 600 && t.y + t.h <= 300))
  }
})

test('planTiles usa una sola inferencia si la imagen entra en el modelo', () => {
  assert.deepEqual(planTiles(200, 100, 256), [{ x: 0, y: 0, w: 200, h: 100 }])
  assert.ok(planTiles(600, 300, 256).length > 6)
})

test('mergeDetections une la misma caja detectada en dos tiles', () => {
  const d = (id, x, score) => ({ id, score, p1: { x, y: 0 }, p2: { x: x + 10, y: 10 } })
  assert.deepEqual(mergeDetections([d(0, 0, 0.5), d(0, 1, 0.9), d(0, 50, 0.6)], 0.45, 100).map(r => r.score), [0.9, 0.6])
})

test('modelosDeCarpeta lista solo entrenados y no permite salir de la carpeta', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'ocr-'))
  try {
    await mkdir(path.join(dir, 'bueno', 'weights'), { recursive: true })
    await writeFile(path.join(dir, 'bueno', 'weights', 'best.onnx'), 'x')
    await mkdir(path.join(dir, 'vacio'))
    const m = modelosDeCarpeta(dir)
    assert.deepEqual((await m.listModels()).map(x => x.name), ['bueno'])
    assert.ok((await m.resolveModel('bueno')).modelPath.endsWith('best.onnx'))
    assert.equal(await m.resolveModel('../' + path.basename(dir) + '/bueno'), null)
    assert.deepEqual(await modelosDeCarpeta(dir, { permitidos: [] }).listModels(), [])
  } finally {
    await rm(dir, { recursive: true })
  }
})

test('router: 400 con parámetros inválidos y GET /models', async () => {
  const app = express()
  app.use(express.json())
  app.use('/image-ocr', createOcrRouter({ modelPath: '/no.onnx', listModels: async () => [{ name: 'm' }] }))
  const image_b64 = 'eA=='
  assert.equal((await request(app).post('/image-ocr').send({ image_b64, score: 2 })).status, 400)
  assert.equal((await request(app).post('/image-ocr').send({ image_b64, tiles: 'si' })).status, 400)
  assert.deepEqual((await request(app).get('/image-ocr/models')).body, [{ name: 'm' }])
})

test('modelo real sin globalNames: usa los nombres propios; tiles y meta', async (t) => {
  const model = process.env.OCR_TEST_MODEL
  const img = process.env.OCR_TEST_IMAGE
  if (!model || !img) return t.skip('definir OCR_TEST_MODEL y OCR_TEST_IMAGE')
  const { detections, meta } = await detectarImagen(readFileSync(img), { modelPath: model, tiles: true })
  assert.ok(detections.length > 0)
  assert.ok(detections.every(d => typeof d.name === 'string' && d.p2.x < meta.width && d.p2.y < meta.height))
  await assert.rejects(detectarImagen(readFileSync(img), { modelPath: model, tiles: true, maxTiles: 0 }), { code: 'image_too_large' })
})
