import test from 'node:test'
import assert from 'node:assert/strict'
import { createSsoClient } from '../src/core/ssoClient.js'

const TOKEN = 'SECRET_TOKEN_123'
const SSO = 'https://sso.test'
const BACK = 'https://back.test/api'

function setup(storage = {}) {
  const store = { ...storage }
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v) },
    removeItem: (k) => { delete store[k] },
  }
  globalThis.window = { location: { href: '', origin: 'https://app.test', pathname: '/', search: '', hash: '' } }
  const calls = []
  const logs = []
  console.error = (...a) => logs.push(a.map(String).join(' '))
  return { store, calls, logs }
}
const json = (status, body) => ({ ok: status < 400, status, json: async () => body })

function mockFetch(calls, backBehavior) {
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url, auth: opts.headers?.Authorization })
    if (url.startsWith(SSO)) return json(200, { success: true })
    if (typeof backBehavior === 'function') return backBehavior(opts)
    return backBehavior
  }
}
const base = { ssoBaseUrl: SSO, nodeApiBaseUrl: BACK }
const ssoCalls = (c) => c.filter((x) => x.url.startsWith(SSO))
const backCalls = (c) => c.filter((x) => x.url.startsWith(BACK))

test('sesión local: solo llama al back', async () => {
  const { store, calls } = setup({ sso_bearer_token: TOKEN, sso_session_origin: 'local' })
  mockFetch(calls, json(200, { success: true, data: { local: true, sso: false } }))
  await createSsoClient(base).logout()
  assert.equal(backCalls(calls).length, 1)
  assert.match(backCalls(calls)[0].url, /\/user\/logout\?unique_id=/)
  assert.equal(ssoCalls(calls).length, 0)
  assert.equal(store.sso_bearer_token, undefined)
})

test('SSO confirmada por el back: no llama al SSO', async () => {
  const { calls } = setup({ sso_bearer_token: TOKEN, sso_session_origin: 'sso' })
  mockFetch(calls, json(200, { data: { local: false, sso: true } }))
  await createSsoClient(base).logout()
  assert.equal(backCalls(calls).length, 1)
  assert.equal(ssoCalls(calls).length, 0)
})

for (const [nombre, comp] of [
  ['sso:false', json(200, { data: { local: false, sso: false } })],
  ['404', json(404, {})],
  ['500', json(500, {})],
  ['red caída', () => { throw new Error('red') }],
]) {
  test(`back ${nombre}: llama al SSO y limpia`, async () => {
    const { store, calls } = setup({ sso_bearer_token: TOKEN, sso_session_origin: 'sso' })
    mockFetch(calls, comp)
    await createSsoClient(base).logout()
    assert.equal(ssoCalls(calls).length, 1)
    assert.equal(store.sso_bearer_token, undefined)
  })
}

test('back sin responder (timeout 5 s): llama al SSO y limpia', async () => {
  const { store, calls } = setup({ sso_bearer_token: TOKEN, sso_session_origin: 'sso' })
  globalThis.fetch = (url, opts = {}) => {
    calls.push({ url })
    if (url.startsWith(SSO)) return Promise.resolve(json(200, {}))
    return new Promise((_, rej) => opts.signal.addEventListener('abort', () => rej(new Error('abortado'))))
  }
  await createSsoClient(base).logout()
  assert.equal(ssoCalls(calls).length, 1)
  assert.equal(store.sso_bearer_token, undefined)
})

test('sin back configurado: llama al SSO', async () => {
  const { calls } = setup({ sso_bearer_token: TOKEN, sso_session_origin: 'sso' })
  mockFetch(calls, json(200, {}))
  await createSsoClient({ ssoBaseUrl: SSO }).logout()
  assert.equal(backCalls(calls).length, 0)
  assert.equal(ssoCalls(calls).length, 1)
})

test('sesión sin origen: back dice local -> no va al SSO', async () => {
  const { calls } = setup({ sso_bearer_token: TOKEN })
  mockFetch(calls, json(200, { data: { local: true, sso: false } }))
  await createSsoClient(base).logout()
  assert.equal(ssoCalls(calls).length, 0)
})

test('sesión sin origen y back sin datos: conserva comportamiento previo (SSO)', async () => {
  const { calls } = setup({ sso_bearer_token: TOKEN })
  mockFetch(calls, json(404, {}))
  await createSsoClient(base).logout()
  assert.equal(ssoCalls(calls).length, 1)
})

test('logoutEndpoint desactivado: solo SSO', async () => {
  const { calls } = setup({ sso_bearer_token: TOKEN, sso_session_origin: 'sso' })
  mockFetch(calls, json(200, {}))
  await createSsoClient({ ...base, logoutEndpoint: false }).logout()
  assert.equal(backCalls(calls).length, 0)
  assert.equal(ssoCalls(calls).length, 1)
})

test('storagePrefix: lee y limpia las claves con prefijo', async () => {
  const { store, calls } = setup({ app_bearer_token: TOKEN, app_session_origin: 'local', app_user_data: '{}' })
  mockFetch(calls, json(200, { data: { local: true } }))
  await createSsoClient({ ...base, storagePrefix: 'app_' }).logout()
  assert.equal(ssoCalls(calls).length, 0)
  assert.equal(backCalls(calls).length, 1)
  assert.deepEqual(Object.keys(store), [])
})

test('el token no aparece en los logs', async () => {
  const { logs, calls } = setup({ sso_bearer_token: TOKEN, sso_session_origin: 'sso' })
  mockFetch(calls, () => { throw new Error('fallo') })
  globalThis.fetch = async () => { throw new Error('fallo de red') }
  await createSsoClient(base).logout()
  assert.ok(logs.length > 0)
  assert.ok(!logs.join('\n').includes(TOKEN))
})

test('cuerpo del back que no termina de llegar: corta por tiempo, llama al SSO y limpia', { timeout: 15000 }, async () => {
  const { store, calls } = setup({ sso_bearer_token: TOKEN, sso_session_origin: 'sso' })
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url })
    if (url.startsWith(SSO)) return json(200, {})
    return {
      ok: true,
      status: 200,
      json: () => new Promise((_, rej) => opts.signal.addEventListener('abort', () => rej(new Error('abortado')))),
    }
  }
  await createSsoClient(base).logout()
  assert.equal(ssoCalls(calls).length, 1)
  assert.equal(store.sso_bearer_token, undefined)
})
