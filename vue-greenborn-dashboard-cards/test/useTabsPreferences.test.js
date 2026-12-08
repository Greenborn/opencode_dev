import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as t from '../src/composables/useTabsPreferences.js'

const base = () => t.leer({
  version: 2,
  activa: 'a',
  pestanas: [
    { id: 'general', cards: [{ clave: 'x', config: { periodo: 'mes' } }, { clave: 'y' }], ocultas: [] },
    { id: 'a', nombre: 'Finanzas', cards: [{ clave: 'x', config: { periodo: 'mes' } }], ocultas: [] },
    { id: 'b', nombre: 'Otra', cards: [], ocultas: [] },
  ],
})
const de = (pref, id, clave = 'x') => {
  const p = t.pestana(pref, id)
  return [...p.cards, ...p.ocultas].find((e) => e.clave === clave)
}

test('cambiarConfig guarda sólo en esa pestaña y no muta la entrada', () => {
  const pref = base()
  const copia = structuredClone(pref)
  const res = t.cambiarConfig(pref, 'a', 'x', 'ver', false)
  assert.deepEqual(de(res, 'a').config, { periodo: 'mes', ver: false })
  assert.deepEqual(de(res, 'general').config, { periodo: 'mes' })
  assert.deepEqual(pref, copia)
})

test('cambiarConfig funciona en una card oculta', () => {
  const res = t.cambiarConfig(t.ocultar(base(), 'a', 'x'), 'a', 'x', 'n', 0)
  assert.equal(de(res, 'a').config.n, 0)
})

test('cambiarConfig borra con null o undefined y quita config vacía', () => {
  for (const vacio of [null, undefined]) {
    const res = t.cambiarConfig(base(), 'a', 'x', 'periodo', vacio)
    assert.equal('config' in de(res, 'a'), false)
  }
  const pref = base()
  assert.equal(t.cambiarConfig(pref, 'a', 'x', 'nada', null), pref)
})

test('cambiarConfig rechaza valores no planos y destinos inexistentes', () => {
  const pref = base()
  for (const v of [{}, [], NaN, Infinity, () => {}, 1n, Symbol('s')]) {
    assert.equal(t.cambiarConfig(pref, 'a', 'x', 'periodo', v), pref)
  }
  assert.equal(t.cambiarConfig(pref, 'zz', 'x', 'n', 1), pref)
  assert.equal(t.cambiarConfig(pref, 'a', 'zz', 'n', 1), pref)
})

test('leer conserva sólo valores planos de config y es una copia', () => {
  const config = { s: 'a', b: true, n: 2, o: {}, l: [], nulo: null, nan: NaN }
  const pref = t.leer({ pestanas: [{ id: 'general', cards: [{ clave: 'x', config }], ocultas: [{ clave: 'y', config: [1] }] }] })
  assert.deepEqual(de(pref, 'general').config, { s: 'a', b: true, n: 2 })
  assert.notEqual(de(pref, 'general').config, config)
  assert.equal('config' in de(pref, 'general', 'y'), false)
  assert.deepEqual(t.leer(JSON.parse(JSON.stringify(pref))), pref)
})

test('copiarCard lleva config sin compartir referencia', () => {
  const res = t.copiarCard(base(), 'a', 'b', 'x')
  assert.deepEqual(de(res, 'b').config, { periodo: 'mes' })
  assert.notEqual(de(res, 'b').config, de(res, 'a').config)
})

test('moverCard lleva config', () => {
  const res = t.moverCard(base(), 'a', 'b', 'x')
  assert.deepEqual(de(res, 'b').config, { periodo: 'mes' })
  assert.equal(de(res, 'a'), undefined)
})

test('moverCard no comparte la config con la preferencia recibida', () => {
  const pref = base()
  const res = t.moverCard(pref, 'a', 'b', 'x')
  assert.notEqual(de(res, 'b').config, de(pref, 'a').config)
})

test('agregarPestana (mover y copiar) lleva config sin compartir referencia', () => {
  for (const accion of ['mover', 'copiar']) {
    const pref = base()
    const res = t.agregarPestana(pref, 'Nueva', [{ clave: 'x', accion }], 'n')
    assert.deepEqual(de(res, 'n').config, { periodo: 'mes' })
    assert.notEqual(de(res, 'n').config, de(pref, 'a').config)
    assert.equal(de(res, 'a') === undefined, accion === 'mover')
  }
})

test('nombres únicos ignorando mayúsculas, tildes y espacios repetidos', () => {
  const pref = t.agregarPestana(base(), 'Gestión  Diaria', [], 'g')
  for (const n of ['gestion diaria', ' GESTIÓN    DIARIA ', 'finánzas', 'TODAS', 'tódas']) {
    assert.ok(t.errorDeNombre(pref, n), n)
    assert.equal(t.agregarPestana(pref, n, [], 'z'), pref, n)
    assert.equal(t.renombrar(pref, 'b', n), pref, n)
  }
  assert.equal(t.errorDeNombre(pref, 'GESTION DIARIA', 'g'), null)
  assert.equal(t.pestana(t.renombrar(pref, 'g', ' Gestion diaria '), 'g').nombre, 'Gestion diaria')
})

test('errorDeNombre exige nombre y máximo 40', () => {
  assert.ok(t.errorDeNombre(base(), '   '))
  assert.ok(t.errorDeNombre(base(), 'a'.repeat(41)))
  assert.equal(t.errorDeNombre(base(), 'a'.repeat(40)), null)
})

const crudo = (...nombres) => ({
  pestanas: nombres.map((nombre, i) => ({ id: `p${i}`, nombre, cards: [{ clave: `c${i}` }], ocultas: [{ clave: `o${i}` }] })),
})
const propias = (pref) => pref.pestanas.filter((p) => !p.general)

test('leer renombra repetidas con sufijo sin perder cards y es estable', () => {
  const pref = t.leer(crudo('Caja', 'CAJA', 'cája', 'Caja (2)', 'todas'))
  assert.deepEqual(propias(pref).map((p) => p.nombre), ['Caja', 'CAJA (2)', 'cája (3)', 'Caja (2) (2)', 'todas (2)'])
  propias(pref).forEach((p, i) => {
    assert.deepEqual(p.cards, [{ clave: `c${i}` }])
    assert.deepEqual(p.ocultas, [{ clave: `o${i}` }])
  })
  assert.deepEqual(t.leer(pref), pref)
})

test('leer respeta 40 caracteres al sufijar', () => {
  const largo = 'a'.repeat(40)
  const pref = t.leer(crudo(largo, largo, largo))
  assert.deepEqual(propias(pref).map((p) => p.nombre), [largo, 'a'.repeat(36) + ' (2)', 'a'.repeat(36) + ' (3)'])
  assert.deepEqual(t.leer(pref), pref)
})

test('leer es estable si el corte a 40 cae en un espacio', () => {
  const pref = t.leer(crudo('a'.repeat(39) + ' bcd'))
  assert.deepEqual(t.leer(pref), pref)
})
