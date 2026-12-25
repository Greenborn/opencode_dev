/**
 * Proceso hijo: confirma una compra y termina solo, sin avisar, justo cuando va a
 * llamar a Mercado Pago (después del commit). Lo usa compra.test.js.
 */
import { crearEntorno, mercadoPagoFalso } from '../util/app.js';
import { comprar, sinFacturacion } from './util.js';

const { ARCHIVO, CARRITO, CLAVE } = process.env;
const e = await crearEntorno({ archivo: ARCHIVO, mercadoPago: mercadoPagoFalso(), config: sinFacturacion });
e.ctx.servicios.pagos.iniciar = async () => process.exit(7);
const respuesta = await comprar(e.app, { 'X-Carrito-Token': CARRITO }, { medio_pago_codigo: 'mp' }, CLAVE);
process.stderr.write(`no se llegó al pago: ${respuesta.status} ${JSON.stringify(respuesta.body)}`);
process.exit(1);
