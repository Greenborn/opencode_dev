import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, boton, veces, filtrar, simularDescarga, textoDe, capturarConsola, ultimo } from './util.js'

const todas = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, name: 'n' + (i + 1) }))
function servidor({ limite = Infinity, hasta = Infinity } = {}) {
  return vi.fn(async ({ page, pageSize, search }) => {
    const filtradas = search ? todas.slice(0, 1) : todas
    const tam = Math.min(pageSize, limite)
    const rows = filtradas.slice(0, hasta).slice((page - 1) * tam, page * tam)
    return { status: true, data: { ...datos(rows), totalRecords: filtradas.length } }
  })
}
const config = { lazy: true, infiniteScroll: false, pageSize: 10, csvFetchAll: true }
async function exportar(list) {
  const blobs = simularDescarga()
  const w = await montar({ api: { list }, config })
  await boton(w, 'CSV').trigger('click')
  await flushPromises()
  return { w, blobs }
}
const lineas = async (blob) => (await textoDe(blob)).trim().split('\n').length - 1

describe('T04: csvFetchAll exporta todo o avisa', () => {
  it('con un total viejo de una búsqueda recién borrada', async () => {
    const blobs = simularDescarga()
    const list = servidor()
    const w = await montar({ api: { list }, config })
    await filtrar(w, '.te-search-input', 'x')
    await flushPromises()
    await w.find('.te-search-input').setValue('')
    await boton(w, 'CSV').trigger('click')
    await flushPromises()
    expect(await lineas(blobs[0])).toBe(100)
  })

  it('un servidor que limita a 30', async () => {
    const { blobs } = await exportar(servidor({ limite: 30 }))
    expect(await lineas(blobs[0])).toBe(100)
  })

  it('si no entrega todo, avisa y no descarga', async () => {
    capturarConsola()
    const { w, blobs } = await exportar(servidor({ limite: 30, hasta: 60 }))
    expect(blobs).toHaveLength(0)
    expect(ultimo(w, 'error')).toMatchObject({ type: 'csv' })
    expect(w.find('.te-csv-error').exists()).toBe(true)
  })

  it('el caso normal hace un solo pedido', async () => {
    const list = servidor()
    await exportar(list)
    expect(list).toHaveBeenCalledTimes(2) // montaje y exportación
  })

  it('un fallo en un pedido posterior se informa', async () => {
    capturarConsola()
    const list = servidor({ limite: 30 })
    const original = list.getMockImplementation()
    list.mockImplementation(async (p) => (p.page === 2 ? { status: false } : original(p)))
    const { w, blobs } = await exportar(list)
    expect(blobs).toHaveLength(0)
    expect(ultimo(w, 'error')).toMatchObject({ type: 'csv', response: { status: false } })
  })
})
