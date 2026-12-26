import { test } from 'node:test';
import assert from 'node:assert/strict';
// Ruta relativa: el paquete es opcional y no figura en las dependencias de la tienda.
import { crearServicioBots, createTelegramBotsMigration } from '../../express-greenborn-telegram/dist/index.js';
import { crearAvisosTelegram } from '../src/index.js';
import { crearBusEventos } from '../src/eventos.js';
import { crearKnex, SILENCIO } from './util/app.js';

/** Servicio real del paquete con un `fetch` simulado: nunca sale a la red. */
async function armar(t, { falla = false, activo = true } = {}) {
  const knex = crearKnex();
  t.after(() => knex.destroy());
  await createTelegramBotsMigration().up(knex);
  const enviados = [];
  const bots = crearServicioBots({
    knex,
    logger: SILENCIO,
    intentos: 1,
    fetchImpl: async (_url, opciones) => {
      if (falla) throw new Error('Telegram caído (simulado)');
      enviados.push(JSON.parse(opciones.body));
      return { ok: true, status: 200, json: async () => ({ ok: true, result: {} }) };
    },
  });
  await bots.crear({ nombre: 'Comercio', bot_token: '1:abc', chat_ids: '10', activo });
  return { bots, enviados };
}

test('avisa el pedido nuevo y el confirmado sin datos del comprador', async (t) => {
  const { bots, enviados } = await armar(t);
  const avisos = crearAvisosTelegram({ bots, urlPanel: 'https://tienda.example/admin/', logger: SILENCIO });
  assert.equal(await avisos.alEvento('pedido.creado', { pedido_id: 7, codigo: 'AB12', email: 'ana@example.com' }), true);
  await avisos.alEvento('pedido.confirmado', { pedido_id: 7, codigo: 'AB12', total_cent: 123400, moneda: 'ARS', unidades: 2 });
  assert.equal(enviados[0].text, 'Nuevo pedido AB12\nhttps://tienda.example/admin/pedidos/7');
  assert.match(enviados[1].text, /AB12: .*1\.234,00, 2 unidades/);
  assert.doesNotMatch(JSON.stringify(enviados), /ana@/);
});

test('ignora otros eventos y los bots inactivos', async (t) => {
  const { bots, enviados } = await armar(t, { activo: false });
  const avisos = crearAvisosTelegram({ bots, logger: SILENCIO });
  assert.equal(await avisos.alEvento('catalogo.cambiado', {}), false);
  assert.equal(await avisos.alEvento('pedido.creado', { pedido_id: 1, codigo: 'X' }), false);
  assert.equal(enviados.length, 0);
});

test('un fallo se registra y no se propaga', async (t) => {
  const registro = [];
  const logger = { ...SILENCIO, warn: (m) => registro.push(m), error: (m) => registro.push(m) };
  const { bots } = await armar(t, { falla: true });
  const avisos = crearAvisosTelegram({ bots, logger });
  const bus = crearBusEventos({ alEvento: avisos.alEvento, logger });
  await bus.emitir('pedido.creado', { pedido_id: 1, codigo: 'X' });
  assert.equal(await avisos.alEvento('pedido.creado', { pedido_id: 1, codigo: 'X' }), false);
  assert.ok(registro.some((m) => m.includes('no pudo enviar')));

  const rotos = { ...bots, listar: async () => { throw new Error('base caída'); } };
  assert.equal(await crearAvisosTelegram({ bots: rotos, logger }).alEvento('pedido.creado', { pedido_id: 1, codigo: 'X' }), false);
  assert.ok(registro.some((m) => m.includes('base caída')));
});

test('exige el servicio y eventos conocidos', () => {
  assert.throws(() => crearAvisosTelegram(), /bots es obligatorio/);
  const bots = { listar() {}, obtenerPorId() {}, enviar() {} };
  assert.throws(() => crearAvisosTelegram({ bots, eventos: ['pedido.enviado'] }), /sin mensaje/);
});
