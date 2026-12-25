/** Levanta el simulador de Mercado Pago que trae el repositorio de la tienda. */
import { crearSimuladorMercadoPago } from '@greenborn/express-greenborn-tienda/simulador/mercadoPago';
import { cargarEnv, puerto, requerida } from '../src/entorno.js';

const env = cargarEnv();
const escucha = puerto(env, 'SIMULADOR_MP_PUERTO');
crearSimuladorMercadoPago({
  secretoWebhook: requerida(env, 'MERCADOPAGO_WEBHOOK_SECRET'),
  urlWebhook: `http://127.0.0.1:${puerto(env, 'PORT')}/api/tienda/webhooks/mercadopago`,
  urlRetorno: 'http://localhost:5175',
}).listen(escucha, '127.0.0.1', () => console.log(`Simulador de Mercado Pago en http://127.0.0.1:${escucha}`));
