import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import knexFactory from 'knex';
import {
  crearServicioBots,
  createTelegramBotsMigration,
  createTelegramBotsRouter,
  crearClienteTelegram,
  normalizarApiBase,
  escaparMarkdownV2,
  parsearChatIds,
  normalizarChatIds,
  validarCamposExtra,
  TelegramApiError,
} from '../src/index.js';

const silencio = { info() {}, warn() {}, error() {} };

function respuestaJson(status, cuerpo) {
  return { ok: status >= 200 && status < 300, status, json: async () => cuerpo };
}

// ---------- texto ----------

test('escaparMarkdownV2 escapa los caracteres reservados', () => {
  assert.equal(escaparMarkdownV2('Total: $1.500 (ok)!'), 'Total: $1\\.500 \\(ok\\)\\!');
  assert.equal(escaparMarkdownV2(null), '');
});

test('parsearChatIds y normalizarChatIds limpian la lista', () => {
  assert.deepEqual(parsearChatIds(' 1, -100 ,,2 '), ['1', '-100', '2']);
  assert.equal(normalizarChatIds(['1', ' 2 ']), '1,2');
  assert.deepEqual(parsearChatIds(null), []);
});

// ---------- cliente de la API ----------

test('getMe devuelve la info del bot', async () => {
  const cliente = crearClienteTelegram({
    logger: silencio,
    fetchImpl: async (url) => {
      assert.match(url, /^https:\/\/api\.telegram\.org\/bot123:abc\/getMe$/);
      return respuestaJson(200, { ok: true, result: { id: 9, username: 'b', first_name: 'B' } });
    },
  });
  const info = await cliente.obtenerInfoBot('123:abc');
  assert.equal(info.username, 'b');
  assert.equal(info.name, 'B');
});

test('reintenta ante 429 respetando retry_after y luego envía', async () => {
  let llamadas = 0;
  const cliente = crearClienteTelegram({
    logger: silencio,
    baseDelayMs: 1,
    fetchImpl: async () => {
      llamadas++;
      if (llamadas === 1) {
        return respuestaJson(429, { ok: false, description: 'Too Many Requests', parameters: { retry_after: 0 } });
      }
      return respuestaJson(200, { ok: true, result: {} });
    },
  });
  await cliente.enviarMensaje({ token: 't', chatId: 1, texto: 'hola' });
  assert.equal(llamadas, 2);
});

test('no reintenta ante 400 (chat inexistente) y el error no contiene el token', async () => {
  let llamadas = 0;
  const cliente = crearClienteTelegram({
    logger: silencio,
    baseDelayMs: 1,
    fetchImpl: async () => {
      llamadas++;
      return respuestaJson(400, { ok: false, description: 'chat not found' });
    },
  });
  await assert.rejects(
    cliente.enviarMensaje({ token: 'SECRETO:token', chatId: 1, texto: 'x' }),
    (error) => {
      assert.ok(error instanceof TelegramApiError);
      assert.equal(error.status, 400);
      assert.equal(error.reintentable, false);
      assert.ok(!error.message.includes('SECRETO'));
      return true;
    }
  );
  assert.equal(llamadas, 1);
});

test('normalizarApiBase usa el default, quita la barra final y rechaza protocolos no http', () => {
  assert.equal(normalizarApiBase(''), 'https://api.telegram.org');
  assert.equal(normalizarApiBase(' http://localhost:8081/ '), 'http://localhost:8081');
  assert.throws(() => normalizarApiBase('ftp://algo'), /http o https/);
  assert.throws(() => normalizarApiBase('no es url'), /URL válida/);
});

// ---------- campos extra y migración ----------

test('validarCamposExtra rechaza nombres reservados y repetidos', () => {
  assert.deepEqual(validarCamposExtra([{ name: 'notificar_jugadas', default: true }]), [
    { name: 'notificar_jugadas', default: true },
  ]);
  assert.throws(() => validarCamposExtra([{ name: 'nombre' }]), /reservada/);
  assert.throws(() => validarCamposExtra([{ name: 'a' }, { name: 'a' }]), /repetido/);
  assert.throws(() => validarCamposExtra([{ name: 'Mal-Nombre' }]), /inválido/);
});

// ---------- servicio sobre SQLite en memoria ----------

async function crearBaseEnMemoria() {
  const knex = knexFactory({ client: 'sqlite3', connection: { filename: ':memory:' }, useNullAsDefault: true });
  const migracion = createTelegramBotsMigration({
    camposExtra: [{ name: 'notificar_jugadas', default: false }, { name: 'notificar_ganadoras', default: true }],
  });
  await migracion.up(knex);
  return knex;
}

test('CRUD de bots: el token no se expone y los campos extra se guardan', async () => {
  const knex = await crearBaseEnMemoria();
  try {
    const servicio = crearServicioBots({
      knex,
      logger: silencio,
      camposExtra: [{ name: 'notificar_jugadas', default: false }, { name: 'notificar_ganadoras', default: true }],
    });

    const creado = await servicio.crear({ nombre: 'Principal', bot_token: 'tok', chat_ids: '1, 2' });
    assert.equal(creado.hasToken, true);
    assert.equal(creado.chatIdsCount, 2);
    assert.equal(creado.notificar_ganadoras, true);
    assert.equal(creado.notificar_jugadas, false);
    assert.ok(!('bot_token' in creado));

    const actualizado = await servicio.actualizar(creado.id, { bot_token: '', notificar_jugadas: true });
    assert.equal(actualizado.notificar_jugadas, true);
    const filaCruda = await servicio.obtenerPorId(creado.id);
    assert.equal(filaCruda.bot_token, 'tok', 'un token vacío no debe pisar el existente');

    assert.equal(await servicio.actualizar(999, { nombre: 'x' }), null);
    assert.equal(await servicio.eliminar(creado.id), true);
    assert.deepEqual(await servicio.listar(), []);
  } finally {
    await knex.destroy();
  }
});

test('crear valida nombre y token explícitamente', async () => {
  const knex = await crearBaseEnMemoria();
  try {
    const servicio = crearServicioBots({ knex, logger: silencio });
    await assert.rejects(servicio.crear({ bot_token: 'x' }), /nombre/);
    await assert.rejects(servicio.crear({ nombre: 'a' }), /token/);
  } finally {
    await knex.destroy();
  }
});

test('enviar es best-effort: sin chats devuelve false sin lanzar', async () => {
  const knex = await crearBaseEnMemoria();
  try {
    const servicio = crearServicioBots({ knex, logger: silencio, fetchImpl: async () => respuestaJson(200, { ok: true }) });
    const creado = await servicio.crear({ nombre: 'Sin chats', bot_token: 'tok' });
    assert.equal(await servicio.enviar(creado.id, 'hola'), false);
    const prueba = await servicio.probarEnvio(creado.id);
    assert.equal(prueba.sent, false);
    assert.match(prueba.error, /chat IDs/);
  } finally {
    await knex.destroy();
  }
});

// ---------- router con SSO simulado ----------

async function levantarRouter(sso) {
  const knex = await crearBaseEnMemoria();
  const servicio = crearServicioBots({ knex, logger: silencio });
  const app = express();
  app.use(express.json());
  app.use('/api/telegram', createTelegramBotsRouter(servicio, { sso, logger: silencio }));
  const servidor = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${servidor.address().port}/api/telegram`;
  const cerrar = async () => {
    await new Promise((r) => servidor.close(r));
    await knex.destroy();
  };
  return { base, cerrar };
}

/** SSO simulado: el usuario tiene solo los permisos indicados. */
function ssoSimulado(permisosUsuario) {
  const pedidos = [];
  return {
    pedidos,
    authMiddleware(req, _res, next) {
      req.user = { id: 1 };
      next();
    },
    requirePermission(...permisos) {
      return (_req, res, next) => {
        pedidos.push(permisos);
        const tiene = permisos.every((p) => permisosUsuario.includes(p));
        if (!tiene) return res.status(403).json({ success: false, message: 'Acceso denegado: permisos insuficientes' });
        next();
      };
    },
  };
}

test('el router exige sso, authMiddleware y requirePermission', () => {
  const servicio = { listar() {} };
  assert.throws(() => createTelegramBotsRouter(servicio, {}), /sso/);
  assert.throws(() => createTelegramBotsRouter(servicio, { sso: { requirePermission() {} } }), /authMiddleware/);
  assert.throws(() => createTelegramBotsRouter(servicio, { sso: { authMiddleware() {} } }), /requirePermission/);
  assert.throws(
    () => createTelegramBotsRouter(servicio, { sso: ssoSimulado([]), recurso: 'x y' }),
    /recurso inválido/
  );
});

test('cada ruta pide el permiso <recurso>.<accion>', async () => {
  const sso = ssoSimulado(['telegram.listar', 'telegram.crear']);
  const { base, cerrar } = await levantarRouter(sso);
  try {
    const lista = await fetch(`${base}/bots`);
    assert.equal(lista.status, 200);

    const crea = await fetch(`${base}/bots`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre: 'Nuevo', bot_token: 'tok' }),
    });
    assert.equal(crea.status, 200);

    const borra = await fetch(`${base}/bots/1`, { method: 'DELETE' });
    assert.equal(borra.status, 403, 'sin telegram.eliminar no debe borrar');

    assert.deepEqual(sso.pedidos.map((p) => p[0]), ['telegram.listar', 'telegram.crear', 'telegram.eliminar']);
  } finally {
    await cerrar();
  }
});

test('sin permisos del recurso, las acciones responden 403', async () => {
  const { base, cerrar } = await levantarRouter(ssoSimulado([]));
  try {
    const res = await fetch(`${base}/bots`);
    assert.equal(res.status, 403);
  } finally {
    await cerrar();
  }
});
