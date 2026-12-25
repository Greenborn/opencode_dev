import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { codigoSwBaja, iniciarSwBaja, CACHES_BAJA } from '@greenborn/vue-greenborn-pwa/sw-baja'
import { cachesFalsas, destino, emitir } from './falsos.js'

function swFalso(nombres) {
  const estado = { saltado: false, desregistrado: false }
  const sw = destino({
    caches: cachesFalsas(nombres),
    skipWaiting: () => { estado.saltado = true },
    registration: { unregister: async () => { estado.desregistrado = true } },
  })
  return { sw, estado }
}

const NOMBRES = ['workbox-precache-v2-https://t.test/', 'api-cache', 'tienda-x', 'ajena']

test('borra solo sus cachés y se desregistra', async () => {
  const { sw, estado } = swFalso(NOMBRES)
  iniciarSwBaja(sw)
  await emitir(sw, 'install')
  await emitir(sw, 'activate')
  assert.deepEqual(estado, { saltado: true, desregistrado: true })
  assert.deepEqual(await sw.caches.keys(), ['tienda-x', 'ajena'])
  assert.equal(sw.oyentes.fetch, undefined)
})

test('el código servido es autocontenido', async () => {
  const { sw, estado } = swFalso(NOMBRES)
  vm.runInNewContext(codigoSwBaja({ prefijos: [...CACHES_BAJA, 'tienda-'] }), { self: sw, console })
  await emitir(sw, 'activate')
  assert.equal(estado.desregistrado, true)
  assert.deepEqual(await sw.caches.keys(), ['ajena'])
  assert.throws(() => codigoSwBaja({ prefijos: [''] }), /prefijos/)
})
