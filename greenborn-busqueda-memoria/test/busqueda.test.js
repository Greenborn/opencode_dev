const { test, describe } = require('node:test')
const assert = require('node:assert/strict')
const { crearBuscador, normalizar, tokenizar } = require('../src')

const PALABRAS_VACIAS = ['de', 'la', 'el', 'y']

function nuevo(items = []) {
  const b = crearBuscador({
    clave: (it) => it.id,
    nombre: (it) => it.nombre,
    precio: (it) => it.precio,
    palabrasVacias: PALABRAS_VACIAS,
  })
  b.reconstruir(items)
  return b
}

const CATALOGO = [
  { id: 'a', nombre: 'Leche Entera Serenísima 1L', precio: 900 },
  { id: 'b', nombre: 'Leche Descremada La Serenísima 1L', precio: 1000 },
  { id: 'c', nombre: 'Queso Cremoso Sancor 500g', precio: 2000 },
  { id: 'd', nombre: 'Leche de Almendras 1L', precio: 1500 },
  { id: 'e', nombre: 'Azúcar Ledesma 1kg', precio: 1200 },
  { id: 'f', nombre: 'Yerba Mate Playadito 1kg', precio: -1 },
]

describe('normalizar', () => {
  test('minúsculas, sin tildes, conserva la ñ', () => {
    assert.equal(normalizar('  AZÚCAR   Ñandú '), 'azucar ñandu')
  })
  test('guiones y guion bajo son separadores; se quitan caracteres de sintaxis', () => {
    assert.equal(normalizar('coca-cola_1/2 kg (x6)'), 'coca cola 12 kg x6')
  })
  test('valores vacíos no fallan', () => {
    assert.equal(normalizar(null), '')
    assert.equal(normalizar(undefined), '')
  })
})

describe('tokenizar', () => {
  test('normaliza, desduplica y tope de palabras', () => {
    assert.deepEqual(tokenizar('  AZÚCAR   Ledesma-1kg ', { maxPalabras: 5 }), ['azucar', 'ledesma', '1kg'])
    assert.deepEqual(tokenizar('a b c d e f g', { maxPalabras: 3 }), ['a', 'b', 'c'])
    assert.deepEqual(tokenizar('x x x'), ['x'])
  })
  test('quita palabras vacías; si no queda ninguna usa todas', () => {
    assert.deepEqual(tokenizar('leche de almendras', { palabrasVacias: PALABRAS_VACIAS }), ['leche', 'almendras'])
    assert.deepEqual(tokenizar('de la', { palabrasVacias: PALABRAS_VACIAS }), ['de', 'la'])
  })
  test('quitarVacias=false conserva todas', () => {
    assert.deepEqual(tokenizar('leche de', { palabrasVacias: PALABRAS_VACIAS, quitarVacias: false }), ['leche', 'de'])
  })
})

describe('crearBuscador: validación', () => {
  test('exige la opción clave', () => {
    assert.throws(() => crearBuscador({}), TypeError)
  })
})

describe('ranking', () => {
  const b = nuevo(CATALOGO)

  test('grupo 1 (todas las palabras) antes que grupo 2 (alguna)', () => {
    const r = b.ranking('leche 1l', 'precio_asc')
    assert.deepEqual(r.filter(x => x.grupo === 1).map(x => x.item.id), ['a', 'b', 'd'])
    assert.deepEqual(b.ranking('leche azucar', 'precio_asc').map(x => [x.item.id, x.grupo]),
      [['a', 2], ['b', 2], ['e', 2], ['d', 2]])
    assert.ok(r.every((x, i, arr) => i === 0 || arr[i - 1].grupo <= x.grupo))
  })

  test('sin palabras devuelve vacío y sin coincidencias también', () => {
    assert.deepEqual(b.ranking('   ', 'precio_asc'), [])
    assert.deepEqual(b.ranking('zzzz', 'precio_asc'), [])
  })

  test('precio ascendente por defecto; precio -1 al final', () => {
    const ids = nuevo(CATALOGO).ranking('1l', 'precio_asc').map(x => x.item.id)
    assert.deepEqual(ids, ['a', 'b', 'd'])
    const todo = b.ranking('1kg', 'precio_asc').map(x => x.item.id)
    assert.deepEqual(todo, ['e', 'f'])
  })

  test('precio_desc invierte el precio, -1 sigue al final', () => {
    const ids = b.ranking('1kg', 'precio_desc').map(x => x.item.id)
    assert.deepEqual(ids, ['e', 'f'])
    const leche = b.ranking('leche', 'precio_desc').map(x => x.item.id)
    assert.deepEqual(leche, ['d', 'b', 'a'])
  })

  test('es estable y sin repetidos al paginar', () => {
    const r1 = b.ranking('leche', 'precio_asc').map(x => x.item.id)
    const r2 = b.ranking('leche', 'precio_asc').map(x => x.item.id)
    assert.deepEqual(r1, r2)
    assert.equal(new Set(r1).size, r1.length)
  })

  test('desempatar se aplica tras el nombre normalizado', () => {
    const c = crearBuscador({
      clave: (it) => it.id,
      nombre: (it) => it.nombre,
      precio: () => 100,
      desempatar: (x, y) => x.orden - y.orden,
    })
    c.reconstruir([
      { id: '1', nombre: 'Pan X', precio: 100, orden: 2 },
      { id: '2', nombre: 'Pan X', precio: 100, orden: 1 },
    ])
    assert.deepEqual(c.ranking('pan', 'precio_asc').map(x => x.item.id), ['2', '1'])
  })

  test('devuelve el item original sin modificarlo', () => {
    const original = { id: 'z', nombre: 'Test', precio: 5 }
    const c = nuevo([original])
    const [r] = c.ranking('test', 'precio_asc')
    assert.equal(r.item, original)
    assert.deepEqual(Object.keys(original).sort(), ['id', 'nombre', 'precio'])
  })
})

describe('sugerencias', () => {
  test('primero las que empiezan con el término, luego por largo', () => {
    const b = nuevo([
      { id: '1', nombre: 'Leche Entera' },
      { id: '2', nombre: 'Leche' },
      { id: '3', nombre: 'Crema de leche' },
      { id: '4', nombre: 'Leche Entera' },
    ])
    assert.deepEqual(b.sugerencias('leche', 8), ['Leche', 'Leche Entera', 'Crema de leche'])
  })
  test('limite y término vacío', () => {
    const b = nuevo(CATALOGO)
    assert.equal(b.sugerencias('leche', 1).length, 1)
    assert.deepEqual(b.sugerencias('   '), [])
  })
})

describe('mantenimiento del índice', () => {
  test('agregar reemplaza la entrada de la misma clave', () => {
    const b = nuevo(CATALOGO)
    assert.equal(b.agregar({ id: 'a', nombre: 'Leche Nueva', precio: 1 }), true)
    assert.equal(b.tamanio, CATALOGO.length)
    assert.deepEqual(b.ranking('nueva', 'precio_asc').map(x => x.item.id), ['a'])
    assert.deepEqual(b.ranking('entera', 'precio_asc'), [])
  })

  test('agregar rechaza sin nombre o sin clave', () => {
    const b = nuevo()
    assert.equal(b.agregar({ id: 'x', nombre: '' }), false)
    assert.equal(b.agregar({ id: '', nombre: 'Algo' }), false)
    assert.equal(b.tamanio, 0)
  })

  test('eliminar quita la clave; devuelve false si no existía', () => {
    const b = nuevo(CATALOGO)
    assert.equal(b.eliminar('e'), true)
    assert.equal(b.eliminar('e'), false)
    assert.deepEqual(b.ranking('azucar', 'precio_asc'), [])
    assert.equal(b.tamanio, CATALOGO.length - 1)
  })

  test('purgar quita por predicado y devuelve los items quitados', () => {
    const b = nuevo(CATALOGO)
    const quitados = b.purgar(it => it.precio > 1000)
    assert.deepEqual(quitados.map(x => x.id).sort(), ['c', 'd', 'e'])
    assert.deepEqual(b.ranking('leche', 'precio_asc').map(x => x.item.id), ['a', 'b'])
  })

  test('reconstruir conserva varias entradas con la misma clave', () => {
    const b = nuevo([
      { id: 'k', nombre: 'Uno', precio: 1 },
      { id: 'k', nombre: 'Dos', precio: 2 },
    ])
    assert.equal(b.tamanio, 2)
    b.reconstruir([{ id: 'q', nombre: 'Solo', precio: 3 }])
    assert.equal(b.tamanio, 1)
  })

  test('vaciar deja el índice en cero', () => {
    const b = nuevo(CATALOGO)
    b.vaciar()
    assert.equal(b.tamanio, 0)
    assert.deepEqual(b.ranking('leche', 'precio_asc'), [])
  })

  test('entradas sin nombre se ignoran en reconstruir', () => {
    const b = nuevo([{ id: '1', nombre: null }, { id: '2', nombre: 'Ok' }])
    assert.equal(b.tamanio, 1)
  })
})
