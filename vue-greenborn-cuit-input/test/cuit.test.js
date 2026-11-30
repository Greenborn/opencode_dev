import test from 'node:test';
import assert from 'node:assert/strict';
import { formatearCuit, normalizarCuit, validarCuit } from '../src/utils/cuit.js';

test('formatea con la máscara y recorta a 11 dígitos', () => {
  assert.equal(formatearCuit('20'), '20');
  assert.equal(formatearCuit('2012'), '20-12');
  assert.equal(formatearCuit('201234567869999'), '20-12345678-6');
  assert.equal(formatearCuit(null), '');
});

test('normaliza a solo dígitos', () => {
  assert.equal(normalizarCuit('20-12345678-6'), '20123456786');
});

test('valida largo, prefijo y dígito verificador', () => {
  assert.equal(validarCuit(''), null);
  assert.equal(validarCuit('20-12345678-6'), null);
  assert.match(validarCuit('2012345678'), /11 dígitos/);
  assert.match(validarCuit('25123456786'), /prefijo/);
  assert.match(validarCuit('20123456785'), /dígito verificador/);
});
