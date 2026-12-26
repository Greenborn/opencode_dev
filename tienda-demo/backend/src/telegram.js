/** Bots de Telegram de la demo: solo con TELEGRAM_AVISOS=1. Apagado, el paquete ni se importa. */
import { requerida } from './entorno.js';
import { crearKnex } from './base.js';

const NOMBRE = 'demo (.env)';

export async function crearBotsDemo({ env, archivo, logger = console }) {
  if (env.TELEGRAM_AVISOS !== '1') return null;
  const datos = {
    nombre: NOMBRE,
    api_base: requerida(env, 'TELEGRAM_API_BASE'),
    bot_token: requerida(env, 'TELEGRAM_BOT_TOKEN'),
    chat_ids: requerida(env, 'TELEGRAM_CHAT_IDS'),
  };
  const { crearServicioBots, createTelegramBotsMigration } = await import('@greenborn/express-greenborn-telegram');
  const knex = crearKnex(archivo);
  // `up` es idempotente; no va en las migraciones de la demo para no exigir el paquete si está apagado.
  await createTelegramBotsMigration().up(knex);
  const bots = crearServicioBots({ knex, logger });
  const existente = (await bots.listar()).find((b) => b.nombre === NOMBRE);
  if (existente) await bots.actualizar(existente.id, datos);
  else await bots.crear(datos);
  return { bots, cerrar: () => knex.destroy() };
}
