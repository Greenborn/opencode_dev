import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, filas, filtrar, encabezados, almacen } from './util.js'

const d = () => datos([{ id: 1, a: 'x', b: '1' }, { id: 2, a: 'y', b: '2' }], [{ field: 'a', headerName: 'A' }, { field: 'b', headerName: 'B' }])
async function alternar(w, campo, visible) {
  if (!w.find('.te-dropdown-menu').exists()) await w.find('button[title=Columnas]').trigger('click')
  await w.find('#te-cols-' + campo).setValue(visible)
  await flushPromises()
}
const filtro = (w) => w.find('.te-filter-row input')

describe('T11: filtro de una columna oculta', () => {
  it('cliente: se borra', async () => {
    const w = await montar({ data: d(), config: { showFilterRow: true } })
    await filtrar(w, '.te-filter-row input', 'x')
    expect(filas(w)).toHaveLength(1)
    await alternar(w, 'a', false)
    expect(filas(w)).toHaveLength(2)
    await alternar(w, 'a', true)
    expect(filtro(w).element.value).toBe('')
    expect(filas(w)).toHaveLength(2)
  })

  it('lazy: recarga sin el filtro; sin filtro no pide nada', async () => {
    const list = vi.fn(async () => ({ status: true, data: { ...d(), totalRecords: 2 } }))
    const w = await montar({ api: { list }, config: { lazy: true, showFilterRow: true } })
    await alternar(w, 'b', false)
    expect(list).toHaveBeenCalledTimes(1)
    await filtrar(w, '.te-filter-row input', 'x')
    await flushPromises()
    await alternar(w, 'a', false)
    expect(list).toHaveBeenCalledTimes(3)
    expect(list.mock.calls[2][0].filters).toBeUndefined()
    await alternar(w, 'a', true)
    expect(filtro(w).element.value).toBe('')
  })

  it('pendiente del debounce: se descarta', async () => {
    const list = vi.fn(async () => ({ status: true, data: { ...d(), totalRecords: 2 } }))
    const w = await montar({ api: { list }, config: { lazy: true, showFilterRow: true } })
    vi.useFakeTimers()
    await filtro(w).setValue('x')
    await w.find('button[title=Columnas]').trigger('click')
    await w.find('#te-cols-a').setValue(false)
    await vi.advanceTimersByTimeAsync(500)
    for (const [params] of list.mock.calls) expect(params.filters).toBeUndefined()
  })
})
