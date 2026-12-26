/** Arma la demo de un perfil. No escucha ningún puerto ni arranca tareas. */
import express from 'express';
import { createSsoAuth } from '@greenborn/express-greenborn-sso-back';
import { createImagenes } from '@greenborn/express-greenborn-imagenes';
import { MercadoPagoClient } from '@greenborn/express-greenborn-mercado-pago';
import { createNotificaciones } from '@greenborn/express-greenborn-notificaciones';
import sgiEventos from '@greenborn/express-greenborn-sgi-eventos';
import { crearAvisosSgi, crearAvisosTelegram, crearTienda, opcionesSsoTienda } from '@greenborn/express-greenborn-tienda';
import { PERFILES } from './configuraciones/index.js';
import { requerida, urlLocal } from './entorno.js';
import { crearKnex } from './base.js';

const SESION_MS = 12 * 60 * 60 * 1000;

/** El SSO real de Greenborn nunca se consulta: la demo solo usa cuentas locales. */
const SIN_SSO = {
  verifyToken: async () => ({ data: { success: false } }),
  extendSession: async () => ({ data: { success: false } }),
  logout: async () => ({ data: { success: true } }),
};

const conVapid = (env) => ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT']
  .every((n) => typeof env[n] === 'string' && env[n] !== '');

export function crearDemo({ perfil, env, carpetas, swFile, logger = console, alEnviarEmail = null, bots = null }) {
  const { tienda: base, mercadoPago: usaMp } = PERFILES[perfil];
  const push = conVapid(env);
  const config = { ...base, pwa: { ...base.pwa, push } };
  if (!push) logger.log('[demo] sin claves VAPID: push apagado');

  const knex = crearKnex(carpetas.base);
  const sso = createSsoAuth({ ...opcionesSsoTienda({ knex, tokenTtlMs: SESION_MS }), ssoClient: SIN_SSO, logger });
  const imagenes = createImagenes({ directorio: carpetas.imagenes, guardado: { ancho: 1600, alto: 1600 }, sso, logger });
  const mercadoPago = usaMp ? {
    cliente: new MercadoPagoClient({ baseUrl: urlLocal(env, 'MERCADOPAGO_API_BASE'), accessToken: requerida(env, 'MERCADOPAGO_ACCESS_TOKEN') }),
    secretoWebhook: requerida(env, 'MERCADOPAGO_WEBHOOK_SECRET'),
  } : null;

  // Sin URL o clave el paquete no envía nada.
  const conSgi = typeof env.SGI_EVENTOS_URL === 'string' && env.SGI_EVENTOS_URL !== '';
  const avisos = crearAvisosSgi({
    sgi: sgiEventos.crear({
      app: 'tienda-demo',
      url: conSgi ? urlLocal(env, 'SGI_EVENTOS_URL') : '',
      api_key: conSgi ? requerida(env, 'SGI_EVENTOS_API_KEY') : '',
      logger,
    }),
    logger,
  });

  const telegram = bots ? crearAvisosTelegram({ bots, logger }) : null;
  // Ninguno de los dos lanza: cada uno registra sus propios fallos.
  const alEvento = telegram
    ? (evento, datos) => Promise.all([avisos.alEvento(evento, datos), telegram.alEvento(evento, datos)])
    : avisos.alEvento;

  /** No se envía correo: se muestra en la consola para poder seguir los enlaces. */
  async function enviarEmail({ para, asunto, texto }) {
    const enlaces = texto.replaceAll('https://localhost:5175', 'http://localhost:5175');
    logger.log(`[demo] correo simulado para ${para}: ${asunto}\n${enlaces}`);
    if (alEnviarEmail) alEnviarEmail({ para, asunto, texto: enlaces });
  }

  const notificaciones = push ? createNotificaciones({
    knex,
    authMiddleware: sso.authMiddleware,
    userField: 'user',
    vapid: { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT },
    logger,
  }) : null;

  const tienda = crearTienda({
    knex, sso, imagenes, mercadoPago, notificaciones, enviarEmail, logger, config,
    secretoPedidos: requerida(env, 'TIENDA_SECRETO_PEDIDOS'),
    comprobantes: { directorio: carpetas.comprobantes },
    alEvento,
  });

  const estatico = tienda.estatico({ directorio: carpetas.publico, trabajo: carpetas.trabajo, imagenesBase: '/api/imagenes', basePanel: '/admin' });

  const app = express();
  app.disable('x-powered-by');
  app.use(tienda.pwa({ swFile }));
  app.use(tienda.webhooks); // cuerpo crudo: antes de express.json()
  app.use(express.json({ limit: '200kb' }));
  app.post('/api/user/login', avisos.observarLogin);
  app.use('/api/user', sso.router);
  app.use('/api/imagenes', imagenes.router);
  app.use('/api/tienda', tienda.router);
  app.use(estatico.middleware); // en producción esto lo sirve nginx

  return {
    app, knex, sso, imagenes, tienda, estatico, avisos,
    async cerrar() {
      await estatico.detener();
      await tienda.tareas.detener();
      tienda.cerrar();
      await knex.destroy();
    },
  };
}
