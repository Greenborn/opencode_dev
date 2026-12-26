import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizar, numeroACrudo, formatear, interpretarPegado, construir, resolverFormato, maxEnterosPorPrecision,
} from '../src/money.js'

const MAX_ENTEROS = maxEnterosPorPrecision(2)

test('normalizar devuelve Number o null', () => {
  assert.equal(normalizar(''), null)
  assert.equal(normalizar('  '), null)
  assert.equal(normalizar('abc'), null)
  assert.equal(normalizar(NaN), null)
  assert.equal(normalizar(Infinity), null)
  assert.equal(normalizar(-5), null)
  assert.equal(normalizar('12.5'), 12.5)
  assert.equal(normalizar(1.239), 1.24)
  assert.equal(normalizar(1e-7), 0)
  assert.equal(normalizar(1e21), null)
})

test('formato de salida', () => {
  assert.equal(numeroACrudo(1500), '1500')
  assert.equal(numeroACrudo(1234.5), '1234,50')
  assert.equal(formatear('1234567,5'), '1.234.567,5')
})

test('pegado argentino, estadounidense y ambiguo', () => {
  const casos = {
    '1.234,56': '1234,56', '1,234.56': '1234,56', 'USD 1,234': '1234', '1,234,567': '1234567',
    '$ 1.500': '1500', '15.50': '15,50', '15,5': '15,5', '$ 500.-': '500', 'Rs. 500': '500',
    '.5': ',5', '0,5': '0,5', 'abc': '',
  }
  for (const [entrada, esperado] of Object.entries(casos)) {
    assert.equal(interpretarPegado(entrada), esperado, entrada)
  }
  for (const entrada of ['1.5000', '-500', '$ -500', '12,3456', '1.234,567', '1.23.4', '0.500', '1e5']) {
    assert.equal(interpretarPegado(entrada), null, entrada)
  }
})

test('límite de magnitud', () => {
  const lleno = '9'.repeat(MAX_ENTEROS)
  assert.equal(construir(lleno + '9', 14, { previo: lleno, maxEnteros: 0 }), null)
  assert.equal(construir('1234', 4, { previo: '12345', maxEnteros: 2 }).crudo, '1234')
})

test('formato según locale y props que lo sobrescriben', () => {
  assert.deepEqual(resolverFormato(), { miles: '.', decimal: ',', decimales: 2 })
  assert.deepEqual(resolverFormato({ locale: 'en-US' }), { miles: ',', decimal: '.', decimales: 2 })
  assert.equal(resolverFormato({ locale: 'fr-FR' }).miles.trim(), '')
  assert.deepEqual(resolverFormato({ separadorDecimal: '.' }), { miles: ',', decimal: '.', decimales: 2 })
  assert.equal(resolverFormato({ separadorMiles: '' }).miles, '')
})

test('locale y props inválidos se registran en consola', (t) => {
  const error = t.mock.method(console, 'error', () => {})
  assert.deepEqual(resolverFormato({ locale: '!!' }), { miles: '.', decimal: ',', decimales: 2 })
  assert.deepEqual(resolverFormato({ locale: 'zz-ZZ' }), { miles: '.', decimal: ',', decimales: 2 })
  assert.equal(resolverFormato({ decimales: -1 }).decimales, 2)
  assert.equal(resolverFormato({ separadorDecimal: '12' }).decimal, ',')
  assert.equal(resolverFormato({ separadorMiles: ',' }).miles, '.')
  assert.equal(error.mock.callCount(), 5)
})

test('pegado según el formato', () => {
  const us = resolverFormato({ locale: 'en-US' })
  for (const [entrada, esperado] of Object.entries({
    '1,234.56': '1234,56', '1.234,56': '1234,56', '1,500': '1500', '15,5': '15,5', '12.': '12,', '.5': ',5',
  })) assert.equal(interpretarPegado(entrada, us), esperado, entrada)
  assert.equal(interpretarPegado('1,5000', us), null)
  const clp = resolverFormato({ locale: 'es-CL', decimales: 0 })
  assert.equal(interpretarPegado('$ 1.500', clp), '1500')
  assert.equal(interpretarPegado('1.500,00', clp), '1500')
  assert.equal(interpretarPegado('15,00', clp), '15')
  assert.equal(interpretarPegado('15,50', clp), null)
  assert.equal(interpretarPegado('1,234', resolverFormato({ decimales: 3 })), '1,234')
})
