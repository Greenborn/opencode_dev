/**
 * Entorno de pruebas: SQLite (memoria o archivo), sso-back real y la app montada
 * como en producción. Uso:
 *   const e = await crearEntorno({ config: { venta: { modo: 'online' } } });
 *   const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
 *   await request(e.app).get('/api/tienda/admin/stock').set(admin.cabeceras);
 *   await e.cerrar();
 */
import express from 'express';
import knexLib from 'knex';
import { createSsoAuth } from '@greenborn/express-greenborn-sso-back';
import { MIGRACIONES_NOTIFICACIONES } from '@greenborn/express-greenborn-mercado-pago';
import { SSO_MIGRATIONS_DIR } from '@greenborn/express-greenborn-sso-back/migrations';
import { crearTienda, TIENDA_MIGRATIONS_DIR } from '../../src/index.js';
import { generarToken } from '../../src/util/comun.js';

export const SILENCIO = { log() {}, info() {}, warn() {}, debug() {}, error() {} };
export const SECRETO = 'secreto-de-pruebas-de-32-caracteres-o-mas';

export function crearKnex({ archivo = ':memory:', foreignKeys = true } = {}) {
  return knexLib({
    client: 'better-sqlite3',
    connection: { filename: archivo },
    useNullAsDefault: true,
    pool: {
      min: 1,
      max: 1,
      afterCreate(conexion, listo) {
        conexion.pragma(`foreign_keys = ${foreignKeys ? 'ON' : 'OFF'}`);
        conexion.pragma('busy_timeout = 5000');
        if (archivo !== ':memory:') conexion.pragma('journal_mode = WAL');
        listo(null, conexion);
      },
    },
  });
}

export const migrar = (knex) => knex.migrate.latest({ directory: [SSO_MIGRATIONS_DIR, MIGRACIONES_NOTIFICACIONES, TIENDA_MIGRATIONS_DIR], loadExtensions: ['.js'] });

export function configBase(cambios = {}) {
  const base = {
    marca: { nombre: 'Tienda de prueba', urlPublica: 'https://tienda.example', contacto: { email: 'ventas@tienda.example', whatsapp: '5492490000000' } },
  };
  return combinar(base, cambios);
}

function combinar(a, b) {
  const salida = { ...a };
  for (const [clave, valor] of Object.entries(b)) {
    const objeto = valor !== null && typeof valor === 'object' && !Array.isArray(valor);
    salida[clave] = objeto && salida[clave] ? combinar(salida[clave], valor) : valor;
  }
  return salida;
}

/** Doble del cliente de Mercado Pago: registra llamadas y responde lo mínimo. */
export function mercadoPagoFalso(respuestas = {}) {
  const llamadas = [];
  const metodo = (nombre, porDefecto) => async (...args) => {
    llamadas.push({ nombre, args });
    return (respuestas[nombre] ?? porDefecto)(...args);
  };
  return {
    llamadas,
    secretoWebhook: 'secreto-webhook-de-prueba',
    cliente: {
      crearOrden: metodo('crearOrden', () => ({ id: `ORD-${llamadas.length}`, checkout_url: 'https://mp.example/pagar' })),
      getOrder: metodo('getOrder', (id) => ({ id, status: 'created' })),
      cancelarOrden: metodo('cancelarOrden', (id) => ({ id, status: 'canceled' })),
      reembolsarOrden: metodo('reembolsarOrden', (id) => ({ id, status: 'refunded' })),
    },
  };
}

export async function crearEntorno({ config = {}, archivo, mercadoPago = null, imagenes = null, comprobantes, notificaciones = null, reloj, logger = SILENCIO } = {}) {
  const knex = crearKnex({ archivo });
  await migrar(knex);
  const emails = [];
  const eventos = [];

  const sso = createSsoAuth({
    knex,
    rbac: true,
    rateLimit: false,
    logger,
    // Sin red: un token desconocido nunca llega al SSO real.
    ssoClient: {
      verifyToken: async () => ({ data: { success: false } }),
      extendSession: async () => ({ data: { success: false } }),
      logout: async () => ({ data: { success: true } }),
    },
  });

  // `notificaciones` es una fábrica: necesita el knex y el sso de este entorno.
  const avisosPush = notificaciones ? await notificaciones({ knex, sso }) : null;

  const tienda = crearTienda({
    notificaciones: avisosPush,
    knex,
    sso,
    imagenes,
    comprobantes,
    mercadoPago,
    logger,
    reloj,
    secretoPedidos: SECRETO,
    config: configBase(config),
    enviarEmail: async (email) => { emails.push(email); },
    alEvento: async (evento, datos) => { eventos.push({ evento, datos }); },
  });
  await tienda.listo;

  const app = express();
  app.use(tienda.webhooks);
  app.use(express.json({ limit: '200kb' }));
  app.use('/api/user', sso.router);
  app.use('/api/tienda', tienda.router);

  let secuencia = 0;
  /** Usuario con sesión local y los roles indicados. */
  async function crearUsuario({ email, roles = [] } = {}) {
    secuencia += 1;
    const correo = email ?? `usuario${secuencia}@example.com`;
    const [{ id }] = await knex('user').insert({ email: correo, username: correo, status: 1 }).returning('id');
    for (const nombre of roles) {
      const rol = await knex('roles').where({ nombre }).first();
      if (!rol) throw new Error(`Rol inexistente: ${nombre}`);
      await knex('usuarios_roles').insert({ usuario_id: id, rol_id: rol.id });
    }
    const token = generarToken();
    await knex('user_tokens').insert({ token, user_id: id, is_active: true });
    return { id, email: correo, token, cabeceras: { Authorization: `Bearer ${token}` } };
  }

  return {
    knex, sso, tienda, app, emails, eventos, crearUsuario,
    ctx: tienda.contexto,
    async cerrar() {
      await tienda.tareas.detener();
      tienda.cerrar();
      await knex.destroy();
    },
  };
}
