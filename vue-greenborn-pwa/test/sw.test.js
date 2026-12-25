import test from 'node:test'
import assert from 'node:assert/strict'
import { cachesFalsas, destino, emitir } from './falsos.js'

// Workbox usa el `self` global; se prueba contra el build (sw.js del proyecto lo compila con Vite).
const sw = destino({ location: new URL('https://t.test/sw.js'), registration: { scope: 'https://t.test/' }, skipWaiting: () => {} })
globalThis.self = sw
globalThis.location = sw.location
globalThis.caches = cachesFalsas()
globalThis.FetchEvent = class {}
globalThis.ExtendableEvent = class {}

const { createServer } = await import('vite')
const vite = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, ssr: { noExternal: [/^workbox-/] } })
const { iniciarSw, CACHE_SIN_CONEXION } = await vite.ssrLoadModule('/src/sw.js')
test.after(() => vite.close())

const RealRequest = globalThis.Request
globalThis.Request = class extends RealRequest { constructor(u, o) { super(new URL(u, 'https://t.test'), o) } }

let conRed = true
globalThis.fetch = async () => {
  if (!conRed) throw new TypeError('sin red')
  return new Response('pagina')
}

iniciarSw(sw, { manifest: [], apiCache: false, sinConexion: { url: '/offline.html' } })

const pedir = (url, mode = 'cors') => {
  // `mode: 'navigate'` no se puede pasar al constructor de Request.
  const request = Object.defineProperty(new globalThis.Request(url), 'mode', { value: mode })
  return emitir(sw, 'fetch', { request })
}

test('con apiCache false no intercepta /api/', async () => {
  assert.equal((await pedir('https://t.test/api/tienda/productos')).respuesta, undefined)
})

test('guarda la pantalla sin conexión y la usa solo sin red', async () => {
  await emitir(sw, 'install')
  assert.equal(globalThis.caches.almacen.get(CACHE_SIN_CONEXION).size, 1)
  assert.equal(await (await (await pedir('https://t.test/productos', 'navigate')).respuesta).text(), 'pagina')
  conRed = false
  const respuesta = await (await pedir('https://t.test/cuenta', 'navigate')).respuesta
  assert.equal(respuesta.status, 200)
  assert.equal(globalThis.caches.almacen.get(CACHE_SIN_CONEXION).size, 1)
})
