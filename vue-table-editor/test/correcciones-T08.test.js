import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, columna, boton } from './util.js'

const inicial = () => ({ ...datos([{ id: 1, name: 'a' }, { id: 2, name: 'b' }]), totalRecords: 12 })
const servidor = () => vi.fn(async () => ({ status: true, data: { ...datos([{ id: 3, name: 'srv' }]), totalRecords: 12 } }))
const config = { lazy: true, infiniteScroll: false, pageSize: 2 }

describe('T08: lazy con data inicial', () => {
  it('usa data.totalRecords y permite avanzar; refresh() pide a api.list', async () => {
    const list = servidor()
    const w = await montar({ api: { list }, data: inicial(), config })
    expect(list).not.toHaveBeenCalled()
    expect(w.find('.te-page-info').text()).toContain('1 a 2 de 12')
    w.vm.refresh()
    await flushPromises()
    expect(list).toHaveBeenCalledTimes(1)
    expect(columna(w, 'name')).toEqual(['srv'])
    w.vm.loadData()
    await flushPromises()
    expect(list).toHaveBeenCalledTimes(2)
    await w.findAll('.te-page-btn')[2].trigger('click')
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }), expect.any(AbortSignal))
  })

  it('sin lazy, refresh() sigue usando data', async () => {
    const list = servidor()
    const w = await montar({ api: { list }, data: inicial() })
    w.vm.refresh()
    await flushPromises()
    expect(list).not.toHaveBeenCalled()
    expect(columna(w, 'name')).toEqual(['a', 'b'])
  })
})
