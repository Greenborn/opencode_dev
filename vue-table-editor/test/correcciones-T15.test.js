import { describe, it, expect } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { greenbornDataPipeline } from '../src/index.js'
import { montar, datos, defs, columna, filas } from './util.js'

const definiciones = [
  ...defs('id'),
  { field: 'd', headerName: 'D', isJson: true },
  { field: 'precio', headerName: 'Precio', formatter: (v) => '$' + v },
]

describe('T15: greenbornDataPipeline', () => {
  it('no modifica lo recibido y escribe las subclaves en las copias', () => {
    const anidado = { a: 1 }
    const rows = [
      { id: 1, d: '{"a":5,"l":[1,2],"o":{"x":1},"n":null}', precio: 5 },
      { id: 2, d: anidado, 'd.a': 'propio', precio: 6 },
    ]
    const originales = structuredClone(rows)
    const referencias = [...rows]
    const out = greenbornDataPipeline().processRows(rows, definiciones)
    expect(rows).toEqual(originales)
    rows.forEach((r, i) => expect(r).toBe(referencias[i]))
    expect(out).not.toBe(rows)
    expect(out[0]).not.toBe(rows[0])
    expect(out[0]['d.a']).toBe(5)
    expect(out[0]['d.l']).toEqual([1, 2])
    expect(out[0]['d.n']).toBe(null)
    expect('d.o' in out[0]).toBe(false)
    expect(out[1]['d.a']).toBe('propio')
    expect(out[1].d).toBe(anidado)
    expect(anidado).toEqual({ a: 1 })
  })

  it('muestra la subcolumna y dos refresh() no repiten el formateador', async () => {
    const rows = [{ id: 1, d: '{"a":5}', precio: 5 }]
    const w = await montar({ data: datos(rows, definiciones), config: { dataPipeline: greenbornDataPipeline() } })
    expect(columna(w, 'd.a')).toEqual(['5'])
    for (let i = 0; i < 2; i++) {
      w.vm.refresh()
      await flushPromises()
    }
    expect(columna(w, 'precio')).toEqual(['$5'])
    expect(columna(w, 'd.a')).toEqual(['5'])
    expect(rows).toEqual([{ id: 1, d: '{"a":5}', precio: 5 }])
  })

  it('mantiene los estilos por fila y celda, también en subcolumnas', async () => {
    const styling = {
      rowClassFn: () => 'fila-x',
      rowStyleFn: () => ({ color: 'red' }),
      fieldStyleFns: { 'd.a': () => 'font-weight: bold' },
    }
    const rows = [{ id: 1, d: '{"a":5}', precio: 5 }]
    const w = await montar({ data: datos(rows, definiciones), config: { dataPipeline: greenbornDataPipeline(styling) } })
    expect(filas(w)[0].classes()).toContain('fila-x')
    expect(filas(w)[0].attributes('style')).toContain('color: red')
    expect(w.html()).toContain('font-weight: bold')
    expect(Object.keys(rows[0])).toEqual(['id', 'd', 'precio'])
  })
})
