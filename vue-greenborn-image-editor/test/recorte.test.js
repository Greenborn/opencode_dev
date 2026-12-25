import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ajustar, aPixeles, escalar, mover, recorteInicial, redimensionar } from '../src/recorte.js'

const dentro = ({ x, y, ancho, alto }, W, H) => x >= 0 && y >= 0 && x + ancho <= W + 1e-9 && y + alto <= H + 1e-9

test('inicial: el mayor recorte centrado', () => {
  assert.deepEqual(recorteInicial(400, 200, null), { x: 0, y: 0, ancho: 400, alto: 200 })
  assert.deepEqual(recorteInicial(400, 200, 1), { x: 100, y: 0, ancho: 200, alto: 200 })
  assert.deepEqual(recorteInicial(200, 400, 2), { x: 0, y: 150, ancho: 200, alto: 100 })
})

test('mover no se sale de la imagen', () => {
  const r = { x: 10, y: 10, ancho: 50, alto: 50 }
  assert.deepEqual(mover(r, -100, 100, 200, 100), { x: 0, y: 50, ancho: 50, alto: 50 })
})

test('redimensionar deja fija la esquina opuesta y respeta mínimo y bordes', () => {
  const r = { x: 50, y: 50, ancho: 100, alto: 100 }
  assert.deepEqual(redimensionar(r, 'se', 20, 10, 400, 400, null, 16), { x: 50, y: 50, ancho: 120, alto: 110 })
  assert.deepEqual(redimensionar(r, 'no', -500, -500, 400, 400, null, 16), { x: 0, y: 0, ancho: 150, alto: 150 })
  assert.deepEqual(redimensionar(r, 'no', 500, 500, 400, 400, null, 16), { x: 134, y: 134, ancho: 16, alto: 16 })
})

test('con relación fija se mantiene en todas las esquinas', () => {
  const r = { x: 100, y: 100, ancho: 160, alto: 90 }
  for (const esquina of ['no', 'ne', 'so', 'se']) {
    for (const [dx, dy] of [[900, 3], [-900, -3], [5, 900], [7, -900]]) {
      const final = redimensionar(r, esquina, dx, dy, 640, 480, 16 / 9, 16)
      assert.ok(Math.abs(final.ancho / final.alto - 16 / 9) < 1e-9, `${esquina} ${dx},${dy}`)
      assert.ok(dentro(final, 640, 480), `${esquina} ${dx},${dy}: ${JSON.stringify(final)}`)
    }
  }
})

test('escalar y ajustar quedan dentro de la imagen', () => {
  const r = { x: 0, y: 0, ancho: 100, alto: 100 }
  assert.deepEqual(escalar(r, 10, 300, 200, 1, 16), { x: 0, y: 0, ancho: 200, alto: 200 })
  assert.deepEqual(escalar(r, 0.5, 300, 200, null, 16), { x: 25, y: 25, ancho: 50, alto: 50 })
  assert.deepEqual(ajustar({ x: 500, y: -5, ancho: 100, alto: 40 }, 300, 200, 1, 16), { x: 200, y: 0, ancho: 100, alto: 100 })
})

test('a píxeles: enteros y dentro, aun con redondeos al borde', () => {
  assert.deepEqual(aPixeles({ x: 0.6, y: 0.4, ancho: 99.5, alto: 49.6 }, 100, 50), { x: 0, y: 0, ancho: 100, alto: 50 })
})
