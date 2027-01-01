import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, columna, llegarAlFinal, capturarConsola } from './util.js'

const pagina = (id) => ({ status: true, data: { ...datos([{ id, name: 'n' + id }]), totalRecords: 3 } })

describe('T03: "cargar más" reintenta al volver a llegar al final', () => {
  it.each([
    ['status false', async () => ({ status: false })],
    ['excepción', async () => { throw new Error('corte') }],
  ])('%s', async (_n, falla) => {
    capturarConsola()
    const list = vi.fn().mockImplementationOnce(async () => pagina(1)).mockImplementationOnce(falla).mockImplementation(async () => pagina(2))
    const w = await montar({ api: { list }, config: { lazy: true, pageSize: 1 } })
    await llegarAlFinal()
    await flushPromises()
    expect(list).toHaveBeenCalledTimes(2)
    await llegarAlFinal()
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }), expect.any(AbortSignal))
    expect(columna(w, 'name')).toEqual(['n1', 'n2'])
  })
})
