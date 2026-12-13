// Integración con el createSsoAuth real del monorepo (RBAC y token local).
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import express from 'express';
import sharp from 'sharp';
import { createImagenes } from '../src/index.js';
import { createSsoAuth } from '../../express-greenborn-sso-back/src/index.js';
import { createFakeKnex } from '../../express-greenborn-sso-back/test/helpers/fakeKnex.js';

test('las imágenes restringidas respetan los permisos de express-greenborn-sso-back', async (t) => {
  const callado = { error() {}, warn() {}, log() {} };
  const sso = createSsoAuth({
    knex: createFakeKnex({
      user: [{ id: 1, username: 'ana', email: 'ana@x.com', status: 1 }],
      user_tokens: [{ id: 1, user_id: 1, token: 'token-ana', is_active: true, expires_at: null, last_used_at: null }],
      profile: [],
      roles: [{ id: 2, nombre: 'USUARIO' }],
      permisos: [{ id: 1, nombre: 'legajos.ver' }],
      usuarios_roles: [{ usuario_id: 1, rol_id: 2 }],
      roles_permisos: [{ rol_id: 2, permiso_id: 1 }],
    }),
    ssoClient: {},
    ssoBaseUrl: 'https://sso.invalid',
    defaultRoleId: 2,
    rbac: true,
    logger: callado,
  });
  const directorio = await mkdtemp(join(tmpdir(), 'gb-imagenes-sso-'));
  const imagenes = createImagenes({ directorio, guardado: { ancho: 500, alto: 500 }, sso, logger: callado });
  const servidor = express().use(imagenes.router).listen(0);
  await new Promise((listo) => servidor.once('listening', listo));
  t.after(async () => {
    servidor.close();
    await rm(directorio, { recursive: true, force: true });
  });

  const entrada = await sharp({ create: { width: 500, height: 500, channels: 3, background: 'red' } }).png().toBuffer();
  const guardar = async (acceso) => (await imagenes.guardar(entrada, { acceso })).id;
  const estado = async (id, token) =>
    (await fetch(`http://127.0.0.1:${servidor.address().port}/${id}/miniatura?ancho=300`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })).status;

  const permitida = await guardar({ permisos: ['legajos.ver'] });
  const ajena = await guardar({ permisos: ['legajos.ver', 'otro.ver'] });
  const publica = await guardar('publico');

  assert.equal(await estado(permitida, 'token-ana'), 200);
  assert.equal(await estado(ajena, 'token-ana'), 403);
  // Más pedidos que el límite de intentos del SSO: sin token no cuentan como fallo.
  for (let i = 0; i < 6; i++) assert.equal(await estado(permitida), 401);
  assert.equal(await estado(permitida, 'token-ana'), 200);
  assert.equal(await estado(publica), 200);
});
