import test from 'node:test'
import assert from 'node:assert/strict'
import { crearArbol } from '../src/arbol.js'

const tic = () => new Promise((r) => setImmediate(r))
const datos = () => ({ null: ['a'], a: ['b'], b: ['c'], c: [] })
function preparar(cargar) {
  const pedidos = []
  let funcion = cargar
  const arbol = crearArbol({
    cargarNodos: () => (n) => { pedidos.push(n?.id ?? null); return funcion(n) },
    campoId: () => 'id',
    campoTieneHijos: () => 'tieneHijos',
  })
  return { arbol, pedidos, usar: (f) => { funcion = f } }
}
const desde = (d) => async (n) => d[n?.id ?? null].map((id) => ({ id }))
const ids = (arbol) => arbol.visibles.value.map((v) => v.nodo.id)
function diferida() {
  const pendientes = []
  const cargar = () => new Promise((resolver, rechazar) => pendientes.push({ resolver, rechazar }))
  return { pendientes, cargar }
}

test('refrescar conserva la expansión y muestra altas, bajas y renombres', async () => {
  const d = datos()
  const { arbol } = preparar(desde(d))
  assert.equal(await arbol.expandir(['a', 'b']), true)
  assert.deepEqual(ids(arbol), ['a', 'b', 'c'])
  d.b = ['c2', 'c3']
  d.null = ['a', 'z']
  const pendiente = arbol.refrescar()
  assert.deepEqual(ids(arbol), ['a', 'b', 'c'], 'no desmonta mientras recarga')
  await pendiente
  assert.deepEqual(ids(arbol), ['a', 'b', 'c2', 'c3', 'z'])
})

test('un nodo cerrado descarta su caché al refrescar', async () => {
  const { arbol, pedidos } = preparar(desde(datos()))
  await arbol.expandir(['a'])
  const [a] = arbol.visibles.value
  arbol.alternar(a.nodo, a.clave)
  await arbol.refrescar()
  assert.deepEqual(pedidos, [null, 'a', null])
  arbol.alternar(a.nodo, a.clave)
  await tic()
  assert.deepEqual(pedidos, [null, 'a', null, 'a'])
})

test('la respuesta vieja de un refrescar no pisa la nueva', async () => {
  const { pendientes, cargar } = diferida()
  const { arbol } = preparar(cargar)
  let primeroListo = false
  const uno = arbol.refrescar().then(() => { primeroListo = true })
  await tic()
  const dos = arbol.refrescar()
  await tic()
  pendientes[0].resolver([{ id: 'vieja' }])
  await tic()
  assert.equal(primeroListo, false, 'la llamada reemplazada espera a la nueva')
  pendientes[1].resolver([{ id: 'nueva' }])
  await Promise.all([uno, dos])
  assert.deepEqual(ids(arbol), ['nueva'])
})

test('plegar y reabrir mientras carga no duplica el pedido', async () => {
  const { pendientes, cargar } = diferida()
  const { arbol, pedidos } = preparar(cargar)
  arbol.cargar()
  await tic()
  pendientes[0].resolver([{ id: 'a' }])
  await tic()
  const [a] = arbol.visibles.value
  for (let i = 0; i < 3; i++) arbol.alternar(a.nodo, a.clave)
  await tic()
  assert.deepEqual(pedidos, [null, 'a'])
})

test('los errores se registran, conservan lo cargado y permiten reintentar', async (t) => {
  const registro = t.mock.method(console, 'error', () => {})
  const { arbol, usar } = preparar(desde(datos()))
  await arbol.expandir(['a'])
  usar(() => { throw new Error('caído') })
  await arbol.refrescar()
  assert.equal(registro.mock.callCount(), 2, 'raíz y rama abierta')
  assert.match(registro.mock.calls[0].arguments[0], /^\[gb-tree-view\]/)
  assert.equal(arbol.raiz.error, 'caído')
  assert.deepEqual(ids(arbol), ['a', 'b'])
  usar(desde(datos()))
  await arbol.refrescar()
  assert.equal(arbol.raiz.error, null)
})

test('expandir devuelve false si la ruta no existe', async (t) => {
  t.mock.method(console, 'warn', () => {})
  const { arbol } = preparar(desde(datos()))
  assert.equal(await arbol.expandir(['x']), false)
})

test('navegación con teclado', async () => {
  const { arbol } = preparar(desde(datos()))
  await arbol.cargar()
  const a = arbol.visibles.value[0].clave
  assert.equal(arbol.tecla('ArrowRight', a).foco, a)
  await tic()
  const b = arbol.tecla('ArrowRight', a).foco
  assert.notEqual(b, a)
  assert.equal(arbol.tecla('ArrowUp', b).foco, a)
  assert.equal(arbol.tecla('End', a).foco, b)
  assert.equal(arbol.tecla('ArrowLeft', b).foco, a)
  assert.equal(arbol.tecla('ArrowLeft', a).foco, a)
  assert.deepEqual(ids(arbol), ['a'])
  assert.equal(arbol.tecla('x', a), null)
})
