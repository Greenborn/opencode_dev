import { test } from 'node:test'
import assert from 'node:assert/strict'
import { claveAVariable, temaAVariables, temaClaro, temaOscuro, CLAVES_TEMA } from '../src/vue/tema.js'

test('claveAVariable convierte camelCase a kebab', () => {
  assert.equal(claveAVariable('fondo'), '--gb-ne-fondo')
  assert.equal(claveAVariable('conexionSeleccionada'), '--gb-ne-conexion-seleccionada')
})

test('temaAVariables convierte claves válidas', () => {
  assert.deepEqual(temaAVariables({ fondo: '#fff', nodoFondo: '#eef' }),
    { '--gb-ne-fondo': '#fff', '--gb-ne-nodo-fondo': '#eef' })
})

test('temaAVariables ignora claves desconocidas', () => {
  const original = console.error
  let llamadas = 0
  console.error = () => { llamadas++ }
  try {
    assert.deepEqual(temaAVariables({ inventada: 'x', texto: '#000' }), { '--gb-ne-texto': '#000' })
  } finally {
    console.error = original
  }
  assert.equal(llamadas, 1)
})

test('temaAVariables lanza con valores no objeto', () => {
  const original = console.error
  console.error = () => {}
  try {
    for (const malo of [null, 'x', 3, [], new Date()]) {
      assert.throws(() => temaAVariables(malo), /objeto plano/)
    }
  } finally {
    console.error = original
  }
})

test('temaClaro y temaOscuro cubren todas las claves', () => {
  assert.deepEqual(Object.keys(temaClaro).sort(), [...CLAVES_TEMA].sort())
  assert.deepEqual(Object.keys(temaOscuro).sort(), [...CLAVES_TEMA].sort())
})
