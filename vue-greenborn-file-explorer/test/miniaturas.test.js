import test from 'node:test'
import assert from 'node:assert/strict'
import { crearMiniaturas } from '../src/miniaturas.js'

const tic = () => new Promise((r) => setImmediate(r))
function preparar(opciones = {}) {
  const revocadas = []
  const urls = new Map()
  const m = crearMiniaturas({
    revocarUrl: (u) => revocadas.push(u),
    crearUrl: () => 'blob:creada',
    alCambiar: (c, u) => (u ? urls.set(c, u) : urls.delete(c)),
    ...opciones,
  })
  return { m, revocadas, urls }
}

test('nunca hay más de 4 cargas en curso', async () => {
  const { m, urls } = preparar()
  const pendientes = []
  let activas = 0
  let pico = 0
  const cargar = (c) => new Promise((r) => {
    pico = Math.max(pico, ++activas)
    pendientes.push(() => { activas--; r(`blob:${c}`) })
  })
  for (let i = 0; i < 10; i++) m.pedir(`k${i}`, cargar)
  while (pendientes.length) { pendientes.shift()(); await tic() }
  assert.equal(pico, 4)
  assert.equal(urls.size, 10)
})

test('revoca al expulsar y al destruir', async () => {
  const { m, revocadas, urls } = preparar({ maximo: 2 })
  for (const c of ['a', 'b', 'c']) m.pedir(c, async () => `blob:${c}`)
  await tic()
  assert.deepEqual(revocadas, ['blob:a'])
  m.destruir()
  assert.deepEqual(revocadas, ['blob:a', 'blob:b', 'blob:c'])
  assert.equal(urls.size, 0)
})

test('un resultado tardío tras reiniciar se descarta', async () => {
  const { m, revocadas, urls } = preparar()
  let resolver
  let senal
  m.pedir('a', (c, s) => { senal = s; return new Promise((r) => { resolver = r }) })
  m.reiniciar()
  assert.equal(senal.aborted, true)
  resolver('blob:tarde')
  await tic()
  assert.equal(urls.size, 0)
  assert.deepEqual(revocadas, ['blob:tarde'])
})

test('null, error y blob que no es imagen no reintentan', async (t) => {
  t.mock.method(console, 'warn', () => {})
  const { m, urls } = preparar()
  let llamadas = 0
  const casos = {
    nulo: async () => null,
    error: async () => { throw new Error('x') },
    texto: async () => new Blob(['x'], { type: 'text/plain' }),
  }
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    for (const [c, f] of Object.entries(casos)) m.pedir(c, () => { llamadas++; return f() })
    await tic()
  }
  assert.equal(llamadas, 3)
  assert.equal(urls.size, 0)
})

test('usa la caché, acepta un Blob de imagen y descarta lo que no empezó', async () => {
  const { m, urls } = preparar({ concurrencia: 1 })
  let llamadas = 0
  const cargar = async () => { llamadas++; return new Blob(['x'], { type: 'image/webp' }) }
  m.pedir('a', cargar)
  m.pedir('b', cargar)
  m.descartar('b')
  await tic()
  m.pedir('a', cargar)
  assert.equal(llamadas, 1)
  assert.equal(urls.get('a'), 'blob:creada')
})

test('fallar revoca la URL y no reintenta hasta reiniciar', async () => {
  const { m, revocadas, urls } = preparar()
  let llamadas = 0
  const cargar = async () => { llamadas++; return 'blob:mala' }
  m.pedir('a', cargar)
  await tic()
  m.fallar('a')
  m.pedir('a', cargar)
  assert.deepEqual([llamadas, revocadas, urls.size], [1, ['blob:mala'], 0])
  m.reiniciar()
  m.pedir('a', cargar)
  assert.equal(llamadas, 2)
})

test('después de destruir no inicia cargas', () => {
  const { m } = preparar()
  m.destruir()
  m.pedir('a', () => assert.fail('no debe cargar'))
})

test('las cargas que ignoran `signal` no bloquean la cola tras reiniciar', async () => {
  const { m, urls } = preparar({ concurrencia: 1 })
  let resolverVieja
  m.pedir('vieja', () => new Promise((r) => { resolverVieja = r }))
  m.reiniciar()
  m.pedir('nueva', async () => 'blob:nueva')
  await tic()
  assert.equal(urls.get('nueva'), 'blob:nueva')
  // El resultado tardío de la vieja no altera el contador.
  resolverVieja('blob:tarde')
  await tic()
  let activas = 0
  for (const c of ['x', 'y']) m.pedir(c, () => { activas++; return new Promise(() => {}) })
  assert.equal(activas, 1)
})
