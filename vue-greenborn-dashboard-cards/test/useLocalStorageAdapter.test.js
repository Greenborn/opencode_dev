import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crearAdaptadorLocalStorage } from '../src/composables/useLocalStorageAdapter.js'

const falso = () => {
  const datos = new Map()
  return { datos, getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => datos.set(k, String(v)) }
}

test('ida y vuelta con prefijo por defecto y propio', async () => {
  const almacen = falso()
  const valor = { version: 2, pestanas: [{ id: 'general', cards: [{ clave: 'x', config: { a: 1 } }] }] }
  const a = crearAdaptadorLocalStorage({ almacen })
  const b = crearAdaptadorLocalStorage({ almacen, prefijo: 'u2:' })
  await a.guardar('k', valor)
  assert.ok(almacen.datos.has('gdc:k'))
  assert.deepEqual(await a.cargar('k'), valor)
  assert.equal(await b.cargar('k'), null)
})

test('clave ausente, JSON roto o almacén que falla al leer devuelven null', async () => {
  const almacen = falso()
  const a = crearAdaptadorLocalStorage({ almacen })
  assert.equal(await a.cargar('nada'), null)
  almacen.datos.set('gdc:roto', '{no json')
  assert.equal(await a.cargar('roto'), null)
  const falla = crearAdaptadorLocalStorage({ almacen: { getItem() { throw new Error('x') } } })
  assert.equal(await falla.cargar('k'), null)
})
