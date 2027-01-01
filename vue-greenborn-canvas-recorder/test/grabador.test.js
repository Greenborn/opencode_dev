import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { useCanvasRecorder } from '../src/composables/useCanvasRecorder.js'
import { crearClienteGrabador, urlAnimacion } from '../src/utils/cliente.js'

const fetchReal = globalThis.fetch
afterEach(() => { globalThis.fetch = fetchReal })

const json = (data, status = 200) => new Response(JSON.stringify(data), { status })

/** Simula el backend: `estados` son las respuestas sucesivas a GET /grabaciones/:id. */
function simular(estados) {
  const pedidos = []
  globalThis.fetch = async (url, init = {}) => {
    const metodo = init.method ?? 'GET'
    pedidos.push({ metodo, url, init })
    if (metodo === 'POST') return json({ status: true, data: { id: 'a1', estado: 'en_cola', progreso: 0 } }, 202)
    if (metodo === 'DELETE') return json({ status: true, data: { id: 'a1' } })
    if (url.endsWith('/archivo')) return new Response('video')
    return json({ status: true, data: { id: 'a1', ...(estados.length > 1 ? estados.shift() : estados[0]) } })
  }
  return pedidos
}
const config = { apiBase: '/api/cr/', intervaloMs: 1 }

test('urlAnimacion codifica la ruta y conserva la query', () => {
  assert.equal(urlAnimacion('/api/', '/carpeta uno/a.html?c=1#x'), '/api/animaciones/carpeta%20uno/a.html?c=1#x')
})

test('flujo completo: graba, baja el video y libera el servidor', async () => {
  const pedidos = simular([{ estado: 'grabando', progreso: 0.5 }, { estado: 'lista', progreso: 1, nombre: 'a.mp4' }])
  const g = useCanvasRecorder({ ...config, obtenerHeaders: async () => ({ Authorization: 'Bearer x' }) })
  const datos = await g.grabar({ path: 'a.html', duracion: 1 })
  assert.equal(datos.nombre, 'a.mp4')
  assert.equal(g.estado.value, 'lista')
  assert.equal(await g.blob.value.text(), 'video')
  assert.match(g.urlVideo.value, /^blob:/)
  assert.deepEqual(pedidos.map((p) => p.metodo), ['POST', 'GET', 'GET', 'GET', 'DELETE'])
  assert.equal(pedidos[0].url, '/api/cr/grabaciones')
  assert.ok(pedidos.every((p) => p.init.headers.get('authorization') === 'Bearer x' && p.init.credentials === 'include'))
  g.limpiar()
  assert.equal(g.urlVideo.value, null)
})

test('cancelar detiene el seguimiento y cancela en el servidor', async () => {
  const pedidos = simular([{ estado: 'grabando', progreso: 0.1 }])
  const g = useCanvasRecorder(config)
  const promesa = g.grabar({ path: 'a.html', duracion: 1 })
  await new Promise((ok) => setTimeout(ok, 20))
  assert.equal(g.estado.value, 'grabando')
  g.cancelar()
  assert.equal(await promesa, null)
  assert.equal(g.estado.value, 'cancelada')
  assert.equal(pedidos.filter((p) => p.metodo === 'DELETE').length, 1)
})

test('cancelar antes de que responda la creación también borra en el servidor', async () => {
  const pedidos = simular([{ estado: 'grabando', progreso: 0 }])
  const g = useCanvasRecorder(config)
  const promesa = g.grabar({ path: 'a.html', duracion: 1 })
  g.cancelar()
  assert.equal(await promesa, null)
  assert.deepEqual(pedidos.map((p) => p.metodo), ['POST', 'DELETE'])
})

test('informa los errores del trabajo y los HTTP', async () => {
  simular([{ estado: 'error', progreso: 0, error: { codigo: 'CANVAS_NO_ENCONTRADO', mensaje: 'sin canvas' } }])
  const g = useCanvasRecorder(config)
  await assert.rejects(g.grabar({ path: 'a.html', duracion: 1 }), { codigo: 'CANVAS_NO_ENCONTRADO', message: 'sin canvas' })
  assert.equal(g.estado.value, 'error')

  globalThis.fetch = async () => json({ status: false, error: 'falta duracion', codigo: 'OPCION_INVALIDA' }, 400)
  await assert.rejects(g.grabar({ path: 'a.html' }), { codigo: 'OPCION_INVALIDA', http: 400 })
  assert.throws(() => crearClienteGrabador({}), /apiBase/)
})
