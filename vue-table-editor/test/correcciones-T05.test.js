import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, boton, filas, filtrar, simularDescarga, textoDe } from './util.js'

const d = () => datos([{ id: 1, j: { a: 5 }, t: 'a\rb' }], [{ field: 'j', headerName: 'J', form_type: 'json' }, { field: 't', headerName: 'T' }])

describe('T05: objetos JSON en CSV, búsqueda y filtros', () => {
  it('exporta el JSON y entrecomilla \\r', async () => {
    const blobs = simularDescarga()
    const w = await montar({ data: d() })
    await boton(w, 'CSV').trigger('click')
    const csv = await textoDe(blobs[0])
    expect(csv).toContain('"{""a"":5}"')
    expect(csv).toContain('"a\rb"')
  })

  it('busca en el texto que se muestra', async () => {
    const w = await montar({ data: d() })
    await filtrar(w, '.te-search-input', '"a"')
    expect(filas(w)).toHaveLength(1)
    await filtrar(w, '.te-search-input', 'object')
    expect(filas(w)).toHaveLength(0)
  })

  it('filtra por columna igual', async () => {
    const w = await montar({ data: d(), config: { showFilterRow: true } })
    await filtrar(w, '.te-filter-row input', '"a":5')
    expect(filas(w)).toHaveLength(1)
  })
})
