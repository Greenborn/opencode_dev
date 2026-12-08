import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFacebookPublisher, FacebookApiError } from '../src/index.js';

const silentLogger = { info() {}, error() {} };

function mockFetch(responder) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url: new URL(url), init });
    const { status = 200, body } = responder(new URL(url), init);
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  };
  return { fetch, calls };
}

function publisher(fetch) {
  return createFacebookPublisher({ pageId: '123', accessToken: 'tok', fetch, logger: silentLogger });
}

test('exige pageId y accessToken', () => {
  assert.throws(() => createFacebookPublisher({ accessToken: 't', fetch: () => {} }), TypeError);
  assert.throws(() => createFacebookPublisher({ pageId: '1', fetch: () => {} }), TypeError);
});

test('publishPost envía message y link al feed con token Bearer', async () => {
  const { fetch, calls } = mockFetch(() => ({ body: { id: '123_456' } }));
  const res = await publisher(fetch).publishPost({ message: 'Hola', link: 'https://ejemplo.com' });
  assert.equal(res.id, '123_456');
  const { url, init } = calls[0];
  assert.equal(url.pathname, '/v21.0/123/feed');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers.Authorization, 'Bearer tok');
  const body = new URLSearchParams(init.body);
  assert.equal(body.get('message'), 'Hola');
  assert.equal(body.get('link'), 'https://ejemplo.com');
  assert.equal(body.get('published'), 'true');
});

test('publishPost programado usa scheduled_publish_time en segundos', async () => {
  const { fetch, calls } = mockFetch(() => ({ body: { id: 'x' } }));
  const when = new Date(Date.now() + 60 * 60 * 1000);
  await publisher(fetch).publishPost({ message: 'Luego', scheduledAt: when });
  const body = new URLSearchParams(calls[0].init.body);
  assert.equal(body.get('published'), 'false');
  assert.equal(body.get('scheduled_publish_time'), String(Math.floor(when.getTime() / 1000)));
});

test('rechaza programación fuera de rango de Meta', async () => {
  const { fetch } = mockFetch(() => ({ body: {} }));
  await assert.rejects(
    publisher(fetch).publishPost({ message: 'x', scheduledAt: new Date(Date.now() + 1000) }),
    RangeError,
  );
});

test('error de la Graph API se convierte en FacebookApiError', async () => {
  const { fetch } = mockFetch(() => ({
    status: 400,
    body: { error: { message: 'Token inválido', type: 'OAuthException', code: 190, error_subcode: 463 } },
  }));
  await assert.rejects(publisher(fetch).publishPost({ message: 'x' }), (err) => {
    assert.ok(err instanceof FacebookApiError);
    assert.equal(err.code, 190);
    assert.equal(err.subcode, 463);
    assert.equal(err.status, 400);
    return true;
  });
});

test('publishPhotoFromUrl llama a /photos con url y caption', async () => {
  const { fetch, calls } = mockFetch(() => ({ body: { id: 'p1' } }));
  await publisher(fetch).publishPhotoFromUrl({ url: 'https://img/x.jpg', caption: 'Foto' });
  const body = new URLSearchParams(calls[0].init.body);
  assert.equal(calls[0].url.pathname, '/v21.0/123/photos');
  assert.equal(body.get('url'), 'https://img/x.jpg');
  assert.equal(body.get('caption'), 'Foto');
});

test('publishPhotoFile sube multipart con el campo source', async () => {
  const { fetch, calls } = mockFetch(() => ({ body: { id: 'p2' } }));
  await publisher(fetch).publishPhotoFile({ file: new Uint8Array([1, 2, 3]), filename: 'a.jpg', caption: 'c' });
  const form = calls[0].init.body;
  assert.ok(form instanceof FormData);
  assert.equal(form.get('source').name, 'a.jpg');
  assert.equal(form.get('caption'), 'c');
});

test('deletePost usa DELETE sobre el ID de la publicación', async () => {
  const { fetch, calls } = mockFetch(() => ({ body: { success: true } }));
  const res = await publisher(fetch).deletePost('123_456');
  assert.equal(res.success, true);
  assert.equal(calls[0].init.method, 'DELETE');
  assert.equal(calls[0].url.pathname, '/v21.0/123_456');
});
