import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESTADOS, ACTORES, ESTADOS_PAGO, puedeTransicionar, validarTransicion, transicionesDesde, puedeCambiarPago, estadoInicial } from '../src/dominio/estados.js';

// Todas las transiciones permitidas por algún actor (sección 3.6).
const ESPERADAS = {
  pendiente_pago: ['cancelado', 'confirmado', 'en_revision', 'expirado'],
  a_confirmar: ['cancelado', 'confirmado', 'expirado'],
  confirmado: ['cancelado', 'en_preparacion'],
  en_preparacion: ['cancelado', 'enviado', 'listo_para_retirar'],
  enviado: ['entregado'],
  listo_para_retirar: ['entregado'],
  entregado: [],
  cancelado: ['en_revision'],
  expirado: ['en_revision'],
  en_revision: ['cancelado', 'confirmado'],
};

test('la matriz completa de transiciones es la del plan', () => {
  for (const desde of ESTADOS) {
    const permitidas = ESTADOS.filter((hacia) => ACTORES.some((actor) => puedeTransicionar(desde, hacia, { actor }))).sort();
    assert.deepEqual(permitidas, ESPERADAS[desde], desde);
  }
});

test('actores', () => {
  assert.ok(puedeTransicionar('pendiente_pago', 'cancelado', { actor: 'cliente' }));
  assert.ok(puedeTransicionar('a_confirmar', 'cancelado', { actor: 'cliente' }));
  assert.ok(!puedeTransicionar('confirmado', 'cancelado', { actor: 'cliente' }));
  assert.ok(!puedeTransicionar('a_confirmar', 'confirmado', { actor: 'cliente' }));
  assert.ok(!puedeTransicionar('pendiente_pago', 'expirado', { actor: 'admin' }));
  assert.ok(puedeTransicionar('expirado', 'en_revision', { actor: 'mercado_pago' }));
  assert.throws(() => puedeTransicionar('confirmado', 'cancelado', {}), TypeError);
});

test('un administrador no confirma un pedido pendiente de pago sin registrar el cobro', () => {
  assert.ok(!puedeTransicionar('pendiente_pago', 'confirmado', { actor: 'admin' }));
  assert.ok(puedeTransicionar('pendiente_pago', 'confirmado', { actor: 'sistema' }));
  assert.ok(puedeTransicionar('a_confirmar', 'confirmado', { actor: 'admin' }));
});

test('el tipo de entrega limita envío y retiro', () => {
  assert.deepEqual(transicionesDesde('en_preparacion', { actor: 'admin', tipoEntrega: 'retiro' }), ['listo_para_retirar', 'cancelado']);
  assert.deepEqual(transicionesDesde('en_preparacion', { actor: 'admin', tipoEntrega: 'zona' }), ['enviado', 'cancelado']);
  assert.deepEqual(transicionesDesde('en_preparacion', { actor: 'admin', tipoEntrega: 'convenir' }), ['enviado', 'listo_para_retirar', 'cancelado']);
});

test('transición inválida responde 409', () => {
  assert.throws(() => validarTransicion('entregado', 'cancelado', { actor: 'admin' }), { codigo: 'TRANSICION_INVALIDA', http: 409 });
  assert.throws(() => validarTransicion('inexistente', 'cancelado', { actor: 'admin' }), { codigo: 'TRANSICION_INVALIDA' });
});

test('estado de pago e inicial', () => {
  assert.ok(puedeCambiarPago('pendiente', 'aprobado'));
  assert.ok(puedeCambiarPago('rechazado', 'aprobado'));
  assert.ok(puedeCambiarPago('aprobado', 'contracargo'));
  assert.ok(!puedeCambiarPago('aprobado', 'pendiente'));
  for (const hacia of ESTADOS_PAGO) assert.ok(!puedeCambiarPago('reembolsado', hacia));
  assert.equal(estadoInicial({ requiere_pago_previo: 1 }), 'pendiente_pago');
  assert.equal(estadoInicial({ requiere_pago_previo: 0 }), 'a_confirmar');
});
