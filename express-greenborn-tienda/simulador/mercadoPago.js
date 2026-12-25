/**
 * Simulador local de la API de Orders de Mercado Pago (Checkout Pro) para la demo
 * y los tests. Guarda todo en memoria. Se importa de
 * `@greenborn/express-greenborn-tienda/simulador/mercadoPago`. Nunca usarlo en producción.
 *
 *   const app = crearSimuladorMercadoPago({ secretoWebhook, urlWebhook });
 *   app.listen(5176);
 *   // cliente: new MercadoPagoClient({ baseUrl: 'http://localhost:5176', accessToken: 'TEST-simulador' })
 */
import express from 'express';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { aCentavos, aDecimal } from '../src/pagos/importes.js';

const ACCIONES = {
  aprobar: { status: 'processed', status_detail: 'accredited', retorno: 'success_url' },
  rechazar: { status: 'failed', status_detail: 'rejected_by_issuer', retorno: 'failure_url' },
  abandonar: { status: null, retorno: 'pending_url' },
};

const escapar = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const id = (prefijo) => `${prefijo}${randomBytes(13).toString('hex').toUpperCase()}`;

class Fallo extends Error {
  constructor(http, codigo) {
    super(codigo);
    this.http = http;
    this.codigo = codigo;
  }
}

/**
 * @param {object} opciones
 * @param {string} opciones.secretoWebhook firma los avisos
 * @param {string} opciones.urlWebhook destino de los avisos (…/api/tienda/webhooks/mercadopago)
 * @param {string} [opciones.urlBase] base pública del simulador para `checkout_url`; sin ella se usa el Host de la petición
 * @param {string} [opciones.urlRetorno] reemplaza el origen de las URL de retorno (la tienda exige https en `urlPublica`)
 * @returns app de Express; `app.simulador` expone `{ ordenes, resolver(id, accion), enviarAviso(orden, accion) }`
 */
export function crearSimuladorMercadoPago({ secretoWebhook, urlWebhook, urlBase = null, urlRetorno = null, logger = console } = {}) {
  if (!secretoWebhook) throw new Error('crearSimuladorMercadoPago requiere secretoWebhook');
  if (!urlWebhook) throw new Error('crearSimuladorMercadoPago requiere urlWebhook');

  const ordenes = new Map();
  const claves = new Map();
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  const ahora = () => new Date().toISOString();
  const publica = ({ vence, ...orden }) => structuredClone(orden);

  function buscar(ordenId) {
    const orden = ordenes.get(ordenId);
    if (!orden) throw new Fallo(404, 'order_not_found');
    if (orden.status === 'created' && orden.vence !== null && orden.vence <= Date.now()) {
      Object.assign(orden, { status: 'expired', status_detail: 'expired', last_updated_date: ahora() });
    }
    return orden;
  }

  async function enviarAviso(orden, accion = `order.${orden.status}`) {
    const requestId = randomUUID();
    const ts = String(Date.now());
    const v1 = createHmac('sha256', secretoWebhook).update(`id:${orden.id.toLowerCase()};request-id:${requestId};ts:${ts};`).digest('hex');
    const url = new URL(urlWebhook);
    url.searchParams.set('data.id', orden.id);
    url.searchParams.set('type', 'order');
    try {
      const respuesta = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-request-id': requestId, 'x-signature': `ts=${ts},v1=${v1}` },
        body: JSON.stringify({ action: accion, api_version: 'v1', id: requestId, date_created: ahora(), type: 'order', live_mode: false, data: { id: orden.id } }),
        signal: AbortSignal.timeout(5000),
      });
      if (!respuesta.ok) logger.warn(`[simulador MP] el aviso de ${orden.id} fue respondido con ${respuesta.status}`);
      return respuesta.status;
    } catch (error) {
      logger.error(`[simulador MP] no se pudo enviar el aviso de ${orden.id}: ${error.message}`);
      return null;
    }
  }

  /** Lo que hace el comprador en la pantalla de pago. */
  async function resolver(ordenId, accion) {
    const cambio = ACCIONES[accion];
    if (!cambio) throw new Fallo(400, 'unknown_action');
    const orden = buscar(ordenId);
    if (cambio.status !== null) {
      if (orden.status !== 'created') throw new Fallo(409, 'order_not_payable');
      const aprobada = cambio.status === 'processed';
      Object.assign(orden, {
        status: cambio.status,
        status_detail: cambio.status_detail,
        total_paid_amount: aprobada ? orden.total_amount : '0.00',
        last_updated_date: ahora(),
      });
      orden.transactions.payments.push({
        id: id('PAY'), amount: orden.total_amount, paid_amount: orden.total_paid_amount, status: cambio.status, status_detail: cambio.status_detail,
      });
      await enviarAviso(orden);
    }
    const destino = orden.config?.online?.[cambio.retorno];
    if (!destino) return null;
    if (urlRetorno === null) return destino;
    const original = new URL(destino);
    return new URL(`${original.pathname}${original.search}`, urlRetorno).href;
  }

  // Express 4 no captura las promesas rechazadas.
  const asincrono = (fn) => (req, res, next) => fn(req, res, next).catch(next);

  /** Autenticación e idempotencia de las escrituras. */
  function escritura(manejar) {
    return asincrono(async (req, res) => {
      const clave = req.get('X-Idempotency-Key');
      if (!clave || clave.length > 128) throw new Fallo(400, 'empty_required_header');
      const huella = JSON.stringify([req.method, req.path, req.body === undefined ? null : req.body]);
      const previa = claves.get(clave);
      if (previa) {
        if (previa.huella !== huella) throw new Fallo(409, 'idempotency_key_already_used');
        return res.status(previa.http).json(previa.cuerpo);
      }
      const { http, orden, aviso } = manejar(req);
      const cuerpo = publica(orden);
      claves.set(clave, { huella, http, cuerpo });
      res.status(http).json(cuerpo);
      if (aviso) await enviarAviso(orden, aviso);
      return undefined;
    });
  }

  app.use('/v1', (req, res, next) => {
    if (!/^Bearer \S+$/.test(String(req.get('Authorization')))) throw new Fallo(401, 'invalid_credentials');
    next();
  });

  app.post('/v1/orders', escritura((req) => {
    const datos = req.body;
    if (datos?.type !== 'online' || datos.processing_mode !== 'manual') throw new Fallo(400, 'property_value');
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(String(datos.external_reference))) throw new Fallo(400, 'property_value');
    if (!Array.isArray(datos.items) || datos.items.length === 0) throw new Fallo(400, 'required_properties');
    const suma = datos.items.reduce((s, i) => s + aCentavos(i.unit_price) * i.quantity, 0);
    if (suma !== aCentavos(datos.total_amount)) throw new Fallo(400, 'order_items_total_amount_mismatch');
    const duracion = /^PT(\d+)M$/.exec(String(datos.expiration_time));
    const orden = {
      id: id('ORDSIM'),
      type: datos.type,
      processing_mode: datos.processing_mode,
      status: 'created',
      status_detail: 'created',
      external_reference: datos.external_reference,
      total_amount: datos.total_amount,
      total_paid_amount: '0.00',
      currency: 'ARS',
      country_code: 'ARG',
      user_id: '100000',
      capture_mode: 'automatic_async',
      expiration_time: datos.expiration_time,
      created_date: ahora(),
      last_updated_date: ahora(),
      items: datos.items,
      config: datos.config,
      transactions: { payments: [], refunds: [] },
      vence: duracion ? Date.now() + Number(duracion[1]) * 60000 : null,
    };
    const base = urlBase === null ? `${req.protocol}://${req.get('host')}${req.baseUrl}` : urlBase.replace(/\/+$/, '');
    orden.checkout_url = `${base}/checkout/${orden.id}`;
    ordenes.set(orden.id, orden);
    return { http: 201, orden };
  }));

  app.get('/v1/orders/:id', (req, res) => res.json(publica(buscar(req.params.id))));

  app.post('/v1/orders/:id/cancel', escritura((req) => {
    const orden = buscar(req.params.id);
    if (orden.status !== 'created') throw new Fallo(409, 'cannot_cancel_order');
    Object.assign(orden, { status: 'canceled', status_detail: 'canceled', last_updated_date: ahora() });
    return { http: 200, orden, aviso: 'order.canceled' };
  }));

  app.post('/v1/orders/:id/refund', escritura((req) => {
    const orden = buscar(req.params.id);
    if (orden.status !== 'processed') throw new Fallo(409, 'cannot_refund_order');
    const pago = orden.transactions.payments.find((p) => p.status === 'processed');
    const devuelto = orden.transactions.refunds.reduce((s, r) => s + aCentavos(r.amount), 0);
    const disponible = aCentavos(orden.total_paid_amount) - devuelto;
    const parcial = req.body?.transactions?.[0];
    if (parcial && parcial.id !== pago.id) throw new Fallo(400, 'transaction_not_found');
    const monto = parcial?.amount === undefined ? disponible : aCentavos(parcial.amount);
    if (monto <= 0 || monto > disponible) throw new Fallo(400, 'amount_limit_exceeded');
    orden.transactions.refunds.push({ id: id('REF'), transaction_id: pago.id, amount: aDecimal(monto), status: 'processed' });
    const total = monto === disponible;
    Object.assign(orden, { status: total ? 'refunded' : 'processed', status_detail: total ? 'refunded' : 'partially_refunded', last_updated_date: ahora() });
    return { http: 201, orden, aviso: total ? 'order.refunded' : 'order.processed' };
  }));

  app.get('/checkout/:id', (req, res) => {
    const orden = buscar(req.params.id);
    const boton = (accion, texto) => `<form method="post" action="${escapar(`${req.baseUrl}/checkout/${orden.id}/${accion}`)}"><button id="${accion}">${texto}</button></form>`;
    const botones = orden.status === 'created'
      ? `${boton('aprobar', 'Aprobar')}${boton('rechazar', 'Rechazar')}${boton('abandonar', 'Abandonar')}`
      : `<p>La orden ya no se puede pagar (${escapar(orden.status)}).</p>${boton('abandonar', 'Volver a la tienda')}`;
    res.type('html').send(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pago simulado</title><body style="font-family:system-ui;max-width:24rem;margin:2rem auto;padding:0 1rem">
<h1>Pago simulado</h1><p>${escapar(orden.items.map((i) => i.title).join(', '))}</p><p><strong>${escapar(orden.currency)} ${escapar(orden.total_amount)}</strong></p>
<p>Este es un simulador local: no se cobra nada.</p>${botones}</body></html>`);
  });

  app.post('/checkout/:id/:accion', asincrono(async (req, res) => {
    const destino = await resolver(req.params.id, req.params.accion);
    if (destino === null) return res.type('text').send('Listo');
    return res.redirect(303, destino);
  }));

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      logger.error(`[simulador MP] ${error.message}`);
      return next(error);
    }
    const http = error instanceof Fallo ? error.http : 500;
    logger.log(`[simulador MP] ${req.method} ${req.path} -> ${http} ${error.message}`);
    return res.status(http).json({ errors: [{ code: error instanceof Fallo ? error.codigo : 'internal_error', message: error.message }] });
  });

  app.simulador = { ordenes, resolver, enviarAviso };
  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { PORT, MERCADOPAGO_WEBHOOK_SECRET, SIMULADOR_URL_WEBHOOK, SIMULADOR_URL_RETORNO } = process.env;
  if (!PORT) throw new Error('Falta PORT');
  const app = crearSimuladorMercadoPago({
    secretoWebhook: MERCADOPAGO_WEBHOOK_SECRET,
    urlWebhook: SIMULADOR_URL_WEBHOOK,
    urlRetorno: SIMULADOR_URL_RETORNO ? SIMULADOR_URL_RETORNO : null,
  });
  app.listen(Number(PORT), () => console.log(`Simulador de Mercado Pago en http://localhost:${PORT}`));
}
