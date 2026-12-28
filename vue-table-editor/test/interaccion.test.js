// Acciones de fila y toolbar, filtro, orden, paginación, scroll infinito y actualización en vivo.
import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, defs, columna, filas, boton, ultimo, veces, llegarAlFinal, filtrar } from './util.js'

const cinco = () => [1, 2, 3, 4, 5].map((id) => ({ id, name: `f${id}`, tipo: id % 2 ? 'impar' : 'par' }))
const campos = defs('name', 'tipo')
const rango = (desde, hasta) => Array.from({ length: hasta - desde + 1 }, (_, i) => ({ id: desde + i, name: `f${desde + i}` }))
const pagina = (w) => w.find('.te-page-current').text()

describe('acciones de fila y toolbar', () => {
  it('la acción de fila recibe su fila y no la selecciona; isDisabled la bloquea', async () => {
    const ver = vi.fn()
    const no = vi.fn()
    const w = await montar({
      data: datos(cinco(), campos),
      config: { buttons: { rowActions: [{ key: 'ver', label: 'Ver', onClick: ver }, { key: 'no', label: 'No', onClick: no, isDisabled: () => true }] } },
    })
    await filas(w)[1].find('button[title=Ver]').trigger('click')
    await filas(w)[1].find('button[title=No]').trigger('click')
    expect(ver.mock.calls[0][0]).toMatchObject({ id: 2 })
    expect(no).not.toHaveBeenCalled()
    expect(veces(w, 'rowSelected')).toBe(1) // solo el de la carga
  })

  it('rowActionsMode toolbar: sin columna de acciones y opera sobre la selección', async () => {
    const ver = vi.fn()
    const w = await montar({
      data: datos(cinco(), campos),
      config: { selectionMode: 'multiple', rowActionsMode: 'toolbar', buttons: { rowActions: [{ key: 'ver', label: 'Ver', onClick: ver }] } },
    })
    expect(w.find('.te-td-acts').exists()).toBe(false)
    expect(boton(w, 'Ver').element.disabled).toBe(true)
    await filas(w)[0].trigger('click')
    await boton(w, 'Ver').trigger('click')
    expect(ver.mock.calls[0][0]).toMatchObject({ id: 1 })
    await filas(w)[2].trigger('click')
    await boton(w, 'Ver').trigger('click')
    expect(ver.mock.calls[1][0].map((r) => r.id)).toEqual([1, 3])
  })

  it('el botón propio de toolbar ejecuta onClick', async () => {
    const onClick = vi.fn()
    const w = await montar({ data: datos(cinco(), campos), config: { buttons: { toolbar: [{ key: 'x', label: 'X', onClick }] } } })
    await boton(w, 'X').trigger('click')
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})

describe('filtro, orden y paginación en cliente', () => {
  const tabla = () => montar({
    data: datos(cinco(), campos),
    config: { pageSize: 2, showFilterRow: true, columnFilterDefs: { name: { type: 'text' }, tipo: { type: 'select', options: [{ value: 'par', label: 'Par' }] } } },
  })

  it('búsqueda global y filtros por columna (texto parcial, select exacto)', async () => {
    const w = await tabla()
    await filtrar(w, '.te-search-input', 'F3')
    expect(columna(w, 'name')).toEqual(['f3'])
    await filtrar(w, '.te-search-input', '')
    await w.find('select.te-filter-select').setValue('par')
    expect(columna(w, 'name')).toEqual(['f2', 'f4'])
    await filtrar(w, 'input.te-filter-input', '4')
    expect(columna(w, 'name')).toEqual(['f4'])
    await filtrar(w, 'input.te-filter-input', 'zzz')
    expect(w.find('.te-empty').exists()).toBe(true)
  })

  it('navega entre páginas y vuelve a la primera al ordenar', async () => {
    const w = await tabla()
    const botones = () => w.findAll('.te-page-btn')
    await botones()[3].trigger('click')
    expect(pagina(w)).toBe('3 / 3')
    expect(columna(w, 'name')).toEqual(['f5'])
    await botones()[1].trigger('click')
    expect(columna(w, 'name')).toEqual(['f3', 'f4'])
    await w.find('th[data-field=name] .te-th-label').trigger('click')
    await w.find('th[data-field=name] .te-th-label').trigger('click')
    expect(pagina(w)).toBe('1 / 3')
    expect(columna(w, 'name')).toEqual(['f5', 'f4'])
  })

  it('cambiar el tamaño de página', async () => {
    const w = await montar({ data: datos(rango(1, 30)), config: { pageSizeOptions: [25, 50] } })
    expect(filas(w)).toHaveLength(25)
    await w.find('.te-select').setValue(50)
    expect(filas(w)).toHaveLength(30)
    expect(pagina(w)).toBe('1 / 1')
  })
})

describe('modo lazy: parámetros al servidor', () => {
  it('pide página, orden, búsqueda (tras el debounce) y filtros', async () => {
    const list = vi.fn(async () => ({ status: true, data: { rows: rango(1, 2), totalRecords: 6, fields_def: defs('name') } }))
    const w = await montar({ api: { list }, config: { lazy: true, infiniteScroll: false, pageSize: 2, showFilterRow: true } })
    await w.findAll('.te-page-btn')[2].trigger('click')
    expect(list.mock.lastCall[0]).toMatchObject({ page: 2, pageSize: 2 })
    await w.find('th[data-field=name] .te-th-label').trigger('click')
    expect(list.mock.lastCall[0]).toMatchObject({ page: 1, sortField: 'name', sortOrder: 'asc' })
    await flushPromises()
    vi.useFakeTimers()
    const n = list.mock.calls.length
    await w.find('.te-search-input').setValue('ab')
    expect(list).toHaveBeenCalledTimes(n)
    await vi.advanceTimersByTimeAsync(300)
    expect(list.mock.lastCall[0]).toMatchObject({ page: 1, search: 'ab' })
    await w.find('input.te-filter-input').setValue('x')
    await vi.advanceTimersByTimeAsync(400)
    expect(JSON.parse(list.mock.lastCall[0].filters)).toEqual({ name: 'x' })
  })
})

describe('scroll infinito', () => {
  it('cliente: agrega filas al llegar al final y ordenar vuelve a la primera tanda', async () => {
    const w = await montar({ data: datos(rango(1, 7)), config: { infiniteScroll: true, pageSize: 3 } })
    expect(filas(w)).toHaveLength(3)
    await llegarAlFinal()
    expect(filas(w)).toHaveLength(6)
    await llegarAlFinal()
    expect(filas(w)).toHaveLength(7)
    await w.find('th[data-field=name] .te-th-label').trigger('click')
    expect(filas(w)).toHaveLength(3)
  })

  it('lazy: acumula páginas, conserva la selección y frena en el total', async () => {
    const list = vi.fn(async ({ page }) => ({
      status: true,
      data: { rows: rango(page * 2 - 1, Math.min(page * 2, 5)), totalRecords: 5, fields_def: defs('name') },
    }))
    const w = await montar({ api: { list }, config: { lazy: true, pageSize: 2 } })
    await filas(w)[0].trigger('click')
    await llegarAlFinal()
    await llegarAlFinal()
    await llegarAlFinal()
    expect(columna(w, 'name')).toEqual(['f1', 'f2', 'f3', 'f4', 'f5'])
    expect(list).toHaveBeenCalledTimes(3)
    expect(filas(w)[0].classes()).toContain('te-tr-selected')
  })
})

describe('actualización en vivo', () => {
  it('refleja filas nuevas conservando orden, filtro, página y selección', async () => {
    const w = await montar({ data: datos(rango(1, 4)), config: { pageSize: 2 } })
    await w.find('th[data-field=name] .te-th-label').trigger('click')
    await w.find('th[data-field=name] .te-th-label').trigger('click') // desc: f4 f3 | f2 f1
    await w.findAll('.te-page-btn')[2].trigger('click')
    await filas(w)[0].trigger('click')
    await w.setProps({ data: datos(rango(1, 4).map((r) => (r.id === 2 ? { ...r, name: 'f2b' } : r))) })
    await flushPromises()
    expect(pagina(w)).toBe('2 / 2')
    expect(columna(w, 'name')).toEqual(['f2b', 'f1'])
    expect(filas(w)[0].classes()).toContain('te-tr-selected')
    expect(ultimo(w, 'rowSelected')).toMatchObject({ name: 'f2b' })
  })
})
