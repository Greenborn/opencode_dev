import { describe, it, expect, vi } from 'vitest'
import { parsearNumero, parsearEntero, parsearMoneda } from '../src/core/moneda.js'
import { montar, datos, defs, editar, ultimo, veces, columna, capturarConsola } from './util.js'

describe('parseo numérico', () => {
  it.each([
    ['10,5', 10.5], ['10.5', 10.5], ['1.234,56', 1234.56], ['1.234', 1234], ['1.234.567', 1234567],
    ['0.125', 0.125], [',5', 0.5], ['-1.234,5', -1234.5], [' 12 ', 12],
  ])('number %j', (t, v) => expect(parsearNumero(t)).toBe(v))

  it.each(['', '-', 'abc', '10abc', '1,234.56', '1.23.4', '1,2,3', '--1', '1 000', '$10'])('number rechaza %j', (t) => {
    expect(parsearNumero(t)).toBeNaN()
  })

  it.each([['1234', 1234], ['1.234', 1234], ['-5', -5], ['0', 0]])('integer %j', (t, v) => expect(parsearEntero(t)).toBe(v))

  it.each(['', '1,5', '1.5', '5.00', '12abc', '0.125'])('integer rechaza %j', (t) => expect(parsearEntero(t)).toBeNaN())

  it.each([
    ['$ -1.234,56', -1234.56], ['-$ 10', -10], ['US$ 1.000', 1000], ['10 ARS', 10], ['€ 3,5', 3.5],
    ['Bs. 10', 10], ['100.-', 100], ['10.75', 10.75], ['1.234', 1234],
  ])('currency %j', (t, v) => expect(parsearMoneda(t)).toBe(v))

  it.each(['', '$', 'abc', '10 pesos', '1.2345', '$ 10 x'])('currency rechaza %j', (t) => expect(parsearMoneda(t)).toBeNaN())
})

async function celda(type, raw, extra = {}) {
  const api = vi.fn(async () => ({ status: true }))
  const w = await montar({
    data: datos([{ id: 1, v: raw }], defs('v')),
    config: { inlineEditing: { campos: { v: { type, ...extra } }, debounce_ms: 0, api } },
  })
  return { w, api }
}
const esperar = () => new Promise((r) => setTimeout(r, 5))

describe('edición inline numérica', () => {
  it.each([
    ['integer', '5.00', '5', '6', 6],
    ['integer', '5.000', '5.000', '6.000', 6000],
    ['integer', '1.000', '1.000', '2', 2],
    ['currency', '12.500', '12,500', '12,600', 12.6],
    ['currency', '$ 12.500', '$ 12.500', '$ 12.600', 12600],
    ['currency', '12.500,00', '12.500,00', '12.600', 12600],
    ['number', '1.5', '1,5', '2,5', 2.5],
    ['number', 1.234, '1,234', '1.234', 1234],
  ])('%s %j abre %j y guarda %j', async (type, raw, abre, escrito, guarda) => {
    const { w, api } = await celda(type, raw)
    expect(await editar(w, escrito)).toBe(abre)
    await esperar()
    expect(api).toHaveBeenCalledWith({ id: 1, field: 'v', value: guarda })
  })

  it.each([
    ['number', 'diez', {}],
    ['integer', '1,5', {}],
    ['currency', '10 pesos', {}],
    ['number', '1', { min: 2 }],
  ])('%s rechaza %j sin guardar', async (type, texto, extra) => {
    const consola = capturarConsola()
    const { w, api } = await celda(type, 5, extra)
    await editar(w, texto)
    await esperar()
    expect(api).not.toHaveBeenCalled()
    expect(columna(w, 'v')).toEqual(['5'])
    expect(veces(w, 'inlineEditRejected')).toBe(1)
    expect(ultimo(w, 'inlineEditRejected')).toMatchObject({ field: 'v', text: texto })
    expect(w.find('.te-inline-error').text()).toContain('No se guardó')
    expect(consola.warn).toHaveBeenCalled()
  })

  it('sin cambios no reinterpreta ni guarda', async () => {
    const { w, api } = await celda('integer', '5.000')
    await editar(w, '5.000')
    await esperar()
    expect(api).not.toHaveBeenCalled()
  })
})
