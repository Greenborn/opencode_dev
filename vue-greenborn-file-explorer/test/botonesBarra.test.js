import test from 'node:test'
import assert from 'node:assert/strict'
import { crearBotonesBarra, resolverBotones } from '../src/botonesBarra.js'

const contexto = { seleccionado: null, carpetaActual: 3 }

test('evalúa visible, deshabilitado y presionado con el contexto', () => {
  const [a, b] = resolverBotones([
    { id: 'a', titulo: 'Subir', deshabilitado: (c) => !c.seleccionado, presionado: (c) => c.carpetaActual === 3 },
    { id: 'oculto', visible: false },
    { id: 'b', texto: 'B' },
  ], contexto)
  assert.deepEqual([a.deshabilitado, a.presionado, a.etiqueta], [true, true, 'Subir'])
  assert.deepEqual([b.id, b.deshabilitado, b.presionado], ['b', false, undefined])
})

test('quita separadores sobrantes', () => {
  const sep = { separador: true }
  const r = resolverBotones([sep, { id: 'a' }, sep, { id: 'x', visible: () => false }, sep, { id: 'b' }, sep], contexto)
  assert.deepEqual(r.map((x) => x.id ?? '|'), ['a', '|', 'b'])
})

test('registra y quita botones', () => {
  const { botones, registrar } = crearBotonesBarra([{ id: 'a' }])
  const quitar = registrar({ id: 'b' })
  assert.equal(botones.value.length, 2)
  quitar()
  assert.deepEqual(botones.value.map((b) => b.id), ['a'])
})

test('conserva las propiedades del botón y pasa el contexto a las funciones', () => {
  const ejecutar = () => {}
  const recibidos = []
  const ver = (c) => { recibidos.push(c); return true }
  const original = { id: 'a', texto: 'A', titulo: 'Ayuda', icono: '+', clase: 'x', peligro: true, ejecutar, visible: ver, presionado: false }
  const [r] = resolverBotones([original], contexto)
  assert.equal(r.ejecutar, ejecutar)
  assert.deepEqual([r.clase, r.icono, r.titulo, r.peligro], ['x', '+', 'Ayuda', true])
  // Con texto visible no se fuerza aria-label; `presionado: false` sigue siendo un botón de alternancia.
  assert.equal(r.etiqueta, undefined)
  assert.equal(r.presionado, false)
  assert.equal(recibidos[0], contexto)
  assert.equal(original.visible, ver, 'no muta la definición')
  assert.equal('deshabilitado' in original, false)
})

test('separadores ocultables y listas sin botones', () => {
  assert.deepEqual(resolverBotones([], contexto), [])
  assert.deepEqual(resolverBotones([{ separador: true }, { separador: true }, { id: 'x', visible: false }], contexto), [])
  const r = resolverBotones([{ id: 'a' }, { separador: true, visible: (c) => Boolean(c.seleccionado) }, { id: 'b' }], contexto)
  assert.deepEqual(r.map((x) => x.id), ['a', 'b'])
})
