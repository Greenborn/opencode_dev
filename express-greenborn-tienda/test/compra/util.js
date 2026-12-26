/** Ayudas de los tests de compra. */
import assert from 'node:assert/strict';
import request from 'supertest';
import * as f from '../util/fabricas.js';

export const API = '/api/tienda';
export const COMPRADOR = { email: 'comprador@example.com', nombre: 'Ana', apellido: 'Prueba', telefono: '2494000000' };

export const limitesAltos = { checkout: { maximo: 1000 }, consultaPedido: { maximo: 1000 }, cupon: { maximo: 1000 }, carrito: { maximo: 1000 }, cotizacion: { maximo: 1000 } };
export const sinFacturacion = { facturacion: { solicitar: 'nunca' }, limites: limitesAltos };

export const medioTransferencia = (knex, datos = {}) => f.crearMedioPago(knex, { codigo: 'transferencia', nombre: 'Transferencia', ...datos });
export const medioEfectivo = (knex) => f.crearMedioPago(knex, { codigo: 'efectivo', nombre: 'Efectivo', requiere_pago_previo: false });
export const medioMp = (knex) => f.crearMedioPago(knex, { codigo: 'mp', proveedor: 'mercado_pago', nombre: 'Mercado Pago' });

/** Carrito de invitado con un ítem. Devuelve las cabeceras. */
export async function carritoCon(app, variante_id, cantidad = 1) {
  const creado = await request(app).post(`${API}/carrito`);
  assert.equal(creado.status, 201);
  const cabeceras = { 'X-Carrito-Token': creado.body.data.token };
  const agregado = await request(app).post(`${API}/carrito/items`).set(cabeceras).send({ variante_id, cantidad });
  assert.equal(agregado.status, 200, JSON.stringify(agregado.body));
  return cabeceras;
}

let secuencia = 0;
export const claveNueva = () => { secuencia += 1; return `clave-de-prueba-${process.pid}-${secuencia}`; };

export const comprar = (app, cabeceras, cuerpo, clave = claveNueva()) => request(app).post(`${API}/checkout`)
  .set(cabeceras).set('Idempotency-Key', clave)
  .send({ comprador: COMPRADOR, medio_pago_codigo: 'transferencia', total_esperado_cent: 100000, ...cuerpo });

export const variante = (knex, id) => knex('tienda_variantes').where({ id }).first('stock_fisico', 'stock_reservado');
export const contar = async (knex, tabla) => Number((await knex(tabla).count({ n: '*' }))[0].n);
export const pedidoPorCodigo = (knex, codigo) => knex('tienda_pedidos').where({ codigo }).first();
