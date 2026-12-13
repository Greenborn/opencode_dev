import assert from 'node:assert/strict'
import { test } from 'node:test'
import { crearConfig } from '../src/config.js'
import { ANCHOS_PANTALLA, elegirAncho, pixelesNecesarios, urlMiniatura } from '../src/logica.js'

test('calcula los píxeles según pantalla, densidad, fracción y ancho máximo', () => {
  const base = { pantalla: 1200, densidad: 1, fraccion: 1, anchoMaximo: null }
  assert.equal(pixelesNecesarios(base), 1200)
  assert.equal(pixelesNecesarios({ ...base, fraccion: 0.25 }), 300)
  assert.equal(pixelesNecesarios({ ...base, anchoMaximo: 400, densidad: 2 }), 800)
  assert.equal(pixelesNecesarios({ ...base, pantalla: 400, densidad: 3 }), 800)
  assert.equal(pixelesNecesarios({ ...base, densidad: 0.5 }), 1200)
})

test('elige el menor ancho que cubre', () => {
  assert.equal(elegirAncho(ANCHOS_PANTALLA, 390), 480)
  assert.equal(elegirAncho(ANCHOS_PANTALLA, 1920), 1920)
  assert.equal(elegirAncho([360, 700], 5000), 700)
})

test('arma la URL de la miniatura', () => {
  assert.equal(urlMiniatura({ base: '/api/imagenes/', id: 'a/b', ancho: 480 }), '/api/imagenes/a%2Fb/miniatura?ancho=480')
})

test('valida la configuración y ordena los anchos', () => {
  assert.throws(() => crearConfig(), /base/)
  assert.throws(() => crearConfig({ base: '/x', sso: {} }), /getToken/)
  assert.deepEqual(crearConfig({ base: '/x', anchos: [800, 400] }).anchos, [400, 800])
})
