import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, editar, columna, boton, simularDescarga, textoDe, capturarConsola } from './util.js'

const d = () => datos([{ id: 1, p: 100 }, { id: 2, p: 5 }, { id: 3, p: 20 }], [{ field: 'p', headerName: 'P' }])
const config = (api) => ({ inlineEditing: { campos: { p: { type: 'number', format: (v) => '$ ' + v } }, debounce_ms: 0, api } })
const ordenar = (w) => w.find('.te-th-label').trigger('click')

describe('T06: celdas editadas con format', () => {
  it('ordena y exporta el dato', async () => {
    const blobs = simularDescarga()
    const w = await montar({ data: d(), config: config() })
    await editar(w, '7')
    await ordenar(w)
    expect(columna(w, 'p')).toEqual(['5', '$ 7', '20'])
    await boton(w, 'CSV').trigger('click')
    expect((await textoDe(blobs[0])).trim().split('\n').slice(1)).toEqual(['5', '7', '20'])
  })

  it('tras el rollback ordena con el valor anterior', async () => {
    capturarConsola()
    const w = await montar({ data: d(), config: config(async () => ({ status: false })) })
    await editar(w, '7')
    await new Promise((r) => setTimeout(r, 5))
    await ordenar(w)
    expect(columna(w, 'p')).toEqual(['5', '20', '100'])
  })
})
