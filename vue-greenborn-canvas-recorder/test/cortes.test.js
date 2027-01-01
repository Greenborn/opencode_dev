import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { effectScope, ref } from 'vue'
import { useCanvasRecorder } from '../src/composables/useCanvasRecorder.js'

const fetchReal = globalThis.fetch
afterEach(() => {
  globalThis.fetch = fetchReal
  delete globalThis.window
})

const json = (data, status = 200) => new Response(JSON.stringify(data), { status })
const pausa = (ms = 20) => new Promise((ok) => setTimeout(ok, ms))
const lista = { id: 'a1', estado: 'lista', progreso: 1, nombre: 'a.mp4' }

/** `consultas` y `descargas` son funciones que responden cada GET, en orden; la última se repite. */
function simular({ consultas, descargas = [() => new Response('video')] }) {
  const pedidos = []
  const siguiente = (cola) => (cola.length > 1 ? cola.shift() : cola[0])()
  globalThis.fetch = async (url, init) => {
    const metodo = init.method ?? 'GET'
    pedidos.push({ metodo, url, init })
    if (metodo === 'POST') return json({ data: { id: 'a1', estado: 'en_cola', progreso: 0 } }, 202)
    if (metodo === 'DELETE') return json({ data: { id: 'a1' } })
    return siguiente(url.endsWith('/archivo') ? descargas : consultas)
  }
  return pedidos
}
const corte = () => { throw new TypeError('fetch failed') }
const error = (status) => () => json({ error: 'x', codigo: 'X' }, status)
const ok = () => json({ data: lista })
const grabando = () => json({ data: { id: 'a1', estado: 'grabando', progreso: 0.5 } })
const borrados = (pedidos) => pedidos.filter((p) => p.metodo === 'DELETE')
const crear = (extra) => useCanvasRecorder({ apiBase: '/api', intervaloMs: 1, ...extra })
const opciones = { path: 'a.html', duracion: 1 }

test('tolera 2 cortes seguidos y un 503', async () => {
  simular({ consultas: [corte, corte, error(503), ok] })
  const g = crear()
  assert.equal((await g.grabar(opciones)).nombre, 'a.mp4')
  assert.equal(g.estado.value, 'lista')
})

test('un éxito reinicia la cuenta de fallos', async () => {
  simular({ consultas: [corte, corte, corte, corte, corte, grabando, corte, corte, corte, corte, corte, ok] })
  assert.equal((await crear().grabar(opciones)).nombre, 'a.mp4')
})

test('con 6 cortes falla y borra una sola vez', async () => {
  const pedidos = simular({ consultas: [corte] })
  const g = crear()
  await assert.rejects(g.grabar(opciones), { codigo: 'SIN_CONEXION' })
  assert.equal(pedidos.filter((p) => p.metodo === 'GET').length, 6)
  g.limpiar()
  await pausa()
  assert.equal(borrados(pedidos).length, 1)
})

test('un 4xx falla de inmediato', async () => {
  const pedidos = simular({ consultas: [error(404)] })
  await assert.rejects(crear().grabar(opciones), { http: 404 })
  assert.equal(pedidos.filter((p) => p.metodo === 'GET').length, 1)
  assert.equal(borrados(pedidos).length, 1)
})

test('reintenta la descarga si se corta, también a mitad del cuerpo', async () => {
  const cortada = () => new Response(new ReadableStream({ start: (c) => c.error(new TypeError('cortado')) }))
  simular({ consultas: [ok], descargas: [corte, cortada, () => new Response('video')] })
  const g = crear()
  await g.grabar(opciones)
  assert.equal(await g.blob.value.text(), 'video')
})

test('cancelar corta la espera entre reintentos', async () => {
  const pedidos = simular({ consultas: [corte] })
  const g = crear({ intervaloMs: 200 })
  const promesa = g.grabar(opciones)
  await pausa(250)
  const inicio = Date.now()
  g.cancelar()
  assert.equal(await promesa, null)
  assert.ok(Date.now() - inicio < 100)
  await pausa(450)
  assert.equal(pedidos.filter((p) => p.metodo === 'GET').length, 1)
})

test('obtenerHeaders puede devolver Headers o pares', async () => {
  for (const cabeceras of [new Headers({ Authorization: 'Bearer h' }), [['Authorization', 'Bearer h']]]) {
    const pedidos = simular({ consultas: [ok] })
    await crear({ obtenerHeaders: () => cabeceras }).grabar(opciones)
    assert.ok(pedidos.every((p) => p.init.headers.get('authorization') === 'Bearer h'))
    assert.equal(pedidos[0].init.headers.get('content-type'), 'application/json')
  }
})

test('apiBase se vuelve a leer y cada grabación se borra en su servidor', async () => {
  const pedidos = simular({ consultas: [grabando] })
  const base = ref('/uno')
  const g = crear({ apiBase: base })
  const primera = g.grabar(opciones)
  await pausa()
  base.value = '/dos'
  const segunda = g.grabar(opciones)
  await pausa()
  g.cancelar()
  await Promise.all([primera, segunda])
  await pausa()
  assert.deepEqual(borrados(pedidos).map((p) => p.url), ['/uno/grabaciones/a1', '/dos/grabaciones/a1'])
})

/** EventTarget que cuenta los oyentes registrados. */
function ventana() {
  const destino = new EventTarget()
  const oyentes = new Set()
  globalThis.window = {
    addEventListener: (tipo, f) => { oyentes.add(f); destino.addEventListener(tipo, f) },
    removeEventListener: (tipo, f) => { oyentes.delete(f); destino.removeEventListener(tipo, f) },
  }
  return { oyentes, cerrar: () => destino.dispatchEvent(new Event('pagehide')) }
}

test('pagehide cancela en el acto, con keepalive y autorización', async () => {
  const pagina = ventana()
  const pedidos = simular({ consultas: [grabando] })
  const g = crear({ obtenerHeaders: async () => ({ Authorization: 'Bearer x' }) })
  const promesa = g.grabar(opciones)
  await pausa()
  pagina.cerrar()
  // Sin esperar: la página puede morir apenas termina el manejador.
  assert.equal(borrados(pedidos).length, 1)
  assert.equal(borrados(pedidos)[0].init.keepalive, true)
  assert.equal(borrados(pedidos)[0].init.headers.get('authorization'), 'Bearer x')
  assert.equal(await promesa, null)
  assert.equal(g.estado.value, 'cancelada')
  assert.equal(pagina.oyentes.size, 0)
  await pausa()
  assert.equal(borrados(pedidos).length, 1)
})

test('el oyente de pagehide se quita al terminar, al fallar y al desmontar', async () => {
  const pagina = ventana()
  simular({ consultas: [ok] })
  await crear().grabar(opciones)
  assert.equal(pagina.oyentes.size, 0)

  simular({ consultas: [error(400)] })
  await assert.rejects(crear().grabar(opciones))
  assert.equal(pagina.oyentes.size, 0)

  simular({ consultas: [grabando] })
  const ambito = effectScope()
  const promesa = ambito.run(() => crear()).grabar(opciones)
  await pausa()
  assert.equal(pagina.oyentes.size, 1)
  ambito.stop()
  assert.equal(pagina.oyentes.size, 0)
  assert.equal(await promesa, null)
})
