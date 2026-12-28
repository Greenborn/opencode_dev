import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createSsoClient } from '../src/core/ssoClient.js'

test('handleCallback envía unique_id junto con el token temporal', async () => {
  const store = { sso_client_unique_id: 'dispositivo-1' }
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v) },
    removeItem: (k) => { delete store[k] },
  }
  let body
  globalThis.fetch = async (url, opts) => {
    body = JSON.parse(opts.body)
    return { ok: true, status: 200, json: async () => ({ data: { bearer_token: 'b', user: { id: 1 } } }) }
  }
  await createSsoClient({ ssoBaseUrl: 'https://sso.test' }).handleCallback('temporal', 'dispositivo-1')
  assert.deepEqual(body, { token: 'temporal', unique_id: 'dispositivo-1' })
})

test('SsoCallback no agrega al historial la URL con el token', () => {
  const fuente = readFileSync(new URL('../src/components/SsoCallback.vue', import.meta.url), 'utf8')
  assert.ok(!fuente.includes('router.push('))
})
