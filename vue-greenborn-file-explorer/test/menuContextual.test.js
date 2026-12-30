import test from 'node:test'
import assert from 'node:assert/strict'
import { accionesDe, crearMenuContextual } from '../src/menuContextual.js'

test('registra acciones y quita solo las propias', () => {
  const base = { id: 'abrir' }
  const { acciones, registrar } = crearMenuContextual([base])
  const quitarUna = registrar({ id: 'copiar' })
  const quitarDos = registrar([{ id: 'a' }, { id: 'b' }])
  assert.deepEqual(acciones.value.map((a) => a.id), ['abrir', 'copiar', 'a', 'b'])
  quitarUna()
  assert.deepEqual(acciones.value.map((a) => a.id), ['abrir', 'a', 'b'])
  quitarDos()
  assert.deepEqual(acciones.value, [base])
})

const definiciones = [
  { separador: true },
  { id: 'carpeta', tipos: ['carpeta'] },
  { separador: true },
  { separador: true },
  { id: 'ambos' },
  { separador: true },
  { id: 'archivo', tipos: ['archivo'], deshabilitada: (item) => item.id === 2 },
  { separador: true },
]
const resumen = (lista) => lista.map((a) => (a.separador ? '-' : a.id))

test('filtra por tipo de ítem y limpia separadores sobrantes', () => {
  assert.deepEqual(resumen(accionesDe(definiciones, { tipo: 'carpeta', id: 1 })), ['carpeta', '-', 'ambos'])
  assert.deepEqual(resumen(accionesDe(definiciones, { tipo: 'archivo', id: 1 })), ['ambos', '-', 'archivo'])
})

test('evalúa deshabilitada con el ítem', () => {
  assert.equal(accionesDe(definiciones, { tipo: 'archivo', id: 1 }).at(-1).deshabilitada, false)
  assert.equal(accionesDe(definiciones, { tipo: 'archivo', id: 2 }).at(-1).deshabilitada, true)
})

test('sin acciones aplicables devuelve una lista vacía', () => {
  assert.deepEqual(accionesDe([{ separador: true }, { id: 'a', tipos: ['archivo'] }, { separador: true }], { tipo: 'carpeta' }), [])
})

test('sin `tipos` o con ambos tipos aplica a archivos y carpetas', () => {
  const lista = [{ id: 'libre' }, { id: 'ambos', tipos: ['carpeta', 'archivo'] }]
  for (const tipo of ['carpeta', 'archivo']) assert.deepEqual(resumen(accionesDe(lista, { tipo })), ['libre', 'ambos'])
})

test('conserva los datos de la acción sin mutar la definición', () => {
  const ejecutar = () => {}
  const item = { tipo: 'archivo', id: 9 }
  const recibidos = []
  const original = { id: 'x', texto: 'X', icono: '*', peligro: true, ejecutar, deshabilitada: (i) => { recibidos.push(i); return 0 } }
  const [r] = accionesDe([original], item)
  assert.deepEqual(r, { id: 'x', texto: 'X', icono: '*', peligro: true, deshabilitada: false, ejecutar, separador: false })
  assert.equal(recibidos[0], item)
  assert.equal(typeof original.deshabilitada, 'function')
})

test('no evalúa `deshabilitada` en acciones de otro tipo', () => {
  const lista = [{ id: 'x', tipos: ['archivo'], deshabilitada: () => { throw new Error('no debe llamarse') } }]
  assert.deepEqual(accionesDe(lista, { tipo: 'carpeta' }), [])
})

test('deshabilitada admite booleano', async () => {
  const { accionesDe } = await import('../src/menuContextual.js')
  const r = accionesDe([{ id: 'a', deshabilitada: true }, { id: 'b', deshabilitada: false }], { tipo: 'archivo' })
  assert.deepEqual(r.map((a) => a.deshabilitada), [true, false])
})
