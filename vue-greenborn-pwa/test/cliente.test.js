import test from 'node:test'
import assert from 'node:assert/strict'
import * as pwa from '@greenborn/vue-greenborn-pwa'
import { cachesFalsas, destino } from './falsos.js'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'
const poner = (nombre, valor) => Object.defineProperty(globalThis, nombre, { value: valor, configurable: true, writable: true })
const almacenFalso = () => {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }
}

test('detecta iOS, navegador interno e instalada', () => {
  assert.equal(pwa.esIos({ userAgent: IPHONE }), true)
  assert.equal(pwa.esIos({ userAgent: MAC, maxTouchPoints: 5 }), true)
  assert.equal(pwa.esIos({ userAgent: MAC, maxTouchPoints: 0 }), false)
  assert.equal(pwa.esNavegadorInterno({ userAgent: IPHONE }), false)
  assert.equal(pwa.esNavegadorInterno({ userAgent: `${IPHONE} Instagram 300.0` }), true)
  assert.equal(pwa.estaInstalada({ navigator: { standalone: true } }), true)
  assert.equal(pwa.estaInstalada({ navigator: {}, matchMedia: () => ({ matches: false }) }), false)
})

test('el rechazo vence a los días pedidos', () => {
  let t = 1000
  const r = pwa.crearRechazoInstalacion({ dias: 2, almacen: almacenFalso(), ahora: () => t })
  assert.equal(r.vigente(), false)
  r.registrar()
  t += 86400000
  assert.equal(r.vigente(), true)
  t += 86400000
  assert.equal(r.vigente(), false)
  assert.throws(() => pwa.crearRechazoInstalacion({}), /dias/)
})

test('oferta: diálogo nativo, rechazo y aceptación', async () => {
  const win = destino({ navigator: {} })
  poner('window', win)
  poner('navigator', { userAgent: 'Mozilla/5.0 (Windows) Chrome/120' })
  const oferta = pwa.useOfertaInstalacion({ dias: 30, almacen: almacenFalso() })
  assert.equal(oferta.modo.value, null)
  assert.equal(await oferta.instalar(), 'no-disponible')
  const evento = (outcome) => ({ preventDefault() {}, prompt() {}, userChoice: Promise.resolve({ outcome }) })
  win.oyentes.beforeinstallprompt[0](evento('dismissed'))
  assert.equal(oferta.visible.value, true)
  assert.equal(await oferta.instalar(), 'rechazada')
  win.oyentes.beforeinstallprompt[0](evento('accepted'))
  assert.equal(oferta.visible.value, false)
  assert.equal(oferta.disponible.value, true)
  assert.equal(await oferta.instalar(), 'aceptada')
  assert.equal(oferta.disponible.value, false)
})

test('desactivarPwa: solo su service worker y sus cachés', async () => {
  const bajas = []
  const registro = (ruta) => ({
    active: { scriptURL: `https://t.test${ruta}` },
    pushManager: { getSubscription: async () => ({ unsubscribe: async () => true }) },
    unregister: async () => { bajas.push(ruta); return true },
  })
  poner('navigator', { serviceWorker: { getRegistrations: async () => [registro('/sw.js'), registro('/otro.js')] } })
  poner('location', new URL('https://t.test/'))
  poner('caches', cachesFalsas(['workbox-precache-v2', 'tienda-a', 'ajena']))
  const res = await pwa.desactivarPwa({ prefijos: ['workbox-precache', 'tienda-'] })
  assert.deepEqual(bajas, ['/sw.js'])
  assert.deepEqual(res, { desregistrados: 1, cachesBorradas: ['workbox-precache-v2', 'tienda-a'], suscripcionesAnuladas: 1, errores: [] })
  assert.deepEqual(await globalThis.caches.keys(), ['ajena'])
})

test('recarga una sola vez si falla un chunk', () => {
  const win = destino()
  let recargas = 0
  poner('window', win)
  poner('sessionStorage', almacenFalso())
  poner('location', { reload: () => { recargas++ } })
  const dejar = pwa.recargarSiFallaChunk()
  const fallar = () => win.oyentes['vite:preloadError'][0]({ preventDefault() {} })
  fallar()
  fallar()
  assert.equal(recargas, 1)
  dejar()
  assert.equal(win.oyentes['vite:preloadError'].length, 0)
})
