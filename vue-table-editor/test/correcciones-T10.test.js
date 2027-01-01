import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, columna, capturarConsola } from './util.js'

const pagina = ({ page, pageSize }) => ({
  status: true,
  data: { ...datos(Array.from({ length: pageSize }, (_, i) => ({ id: (page - 1) * pageSize + i + 1, name: 'n' + ((page - 1) * pageSize + i + 1) }))), totalRecords: 6 },
})
const config = { lazy: true, infiniteScroll: false, pageSize: 2, pageSizeOptions: [2, 3] }
const info = (w) => w.find('.te-page-info').text()
const siguiente = (w) => w.findAll('.te-page-btn')[2]

describe('T10: fallo al cambiar de página', () => {
  it.each([
    ['status false', async () => ({ status: false })],
    ['excepción', async () => { throw new Error('x') }],
  ])('%s: el paginador describe las filas a la vista', async (_n, falla) => {
    capturarConsola()
    const list = vi.fn(async (p) => pagina(p))
    const w = await montar({ api: { list }, config })
    list.mockImplementation(falla)
    await siguiente(w).trigger('click')
    await flushPromises()
    expect(info(w)).toContain('1 a 2 de 6')
    expect(w.find('.te-load-error').exists()).toBe(true)
    expect(list).toHaveBeenCalledTimes(2)
    await siguiente(w).trigger('click')
    await flushPromises()
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }), expect.any(AbortSignal))
    await w.find('.te-paginator select').setValue(3)
    await flushPromises()
    expect(w.find('.te-paginator select').element.value).toBe('2')
    expect(info(w)).toContain('1 a 2 de 6')
    expect(list).toHaveBeenCalledTimes(4)
  })
})
