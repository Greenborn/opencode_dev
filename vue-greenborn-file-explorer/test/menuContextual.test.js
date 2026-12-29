import test from 'node:test'
import assert from 'node:assert/strict'
import { crearMenuContextual } from '../src/menuContextual.js'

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
