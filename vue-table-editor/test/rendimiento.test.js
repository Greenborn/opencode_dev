// Fase F1 de rendimiento: debounce de filtros, orden, medición de acciones, íconos, CSV y desmontaje.
import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, desmontar, almacen, datos, defs, columna, filas, boton, simularDescarga, textoDe, capturarConsola } from './util.js'
import { iconSvg } from '../src/core/icons.js'
import { cellStyle, unwrapCell } from '../src/core/styling.js'

const rango = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `f${i + 1}`, tipo: i % 2 ? 'par' : 'impar' }))
const campos = defs('name', 'tipo')
const pagina = (w) => w.find('.te-page-current').text()

describe('debounce de filtros en cliente', () => {
  it('no filtra ni cambia de página hasta que vence; un select se aplica de inmediato', async () => {
    const w = await montar({
      data: datos(rango(6), campos),
      config: { pageSize: 2, showFilterRow: true, columnFilterDefs: { name: { type: 'text' }, tipo: { type: 'select', options: [{ value: 'par', label: 'Par' }] } } },
    })
    await w.findAll('.te-page-btn')[2].trigger('click')
    vi.useFakeTimers()
    await w.find('.te-search-input').setValue('f5')
    await vi.advanceTimersByTimeAsync(299)
    expect(columna(w, 'name')).toEqual(['f3', 'f4'])
    expect(pagina(w)).toBe('2 / 3')
    await vi.advanceTimersByTimeAsync(1)
    expect(columna(w, 'name')).toEqual(['f5'])
    expect(pagina(w)).toBe('1 / 1')
    await w.find('.te-search-input').setValue('')
    await vi.advanceTimersByTimeAsync(300)
    await w.find('input.te-filter-input').setValue('f4')
    await vi.advanceTimersByTimeAsync(399)
    expect(filas(w)).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(columna(w, 'name')).toEqual(['f4'])
    await w.find('select.te-filter-select').setValue('par')
    expect(columna(w, 'name')).toEqual(['f4'])
    expect(w.find('.te-empty').exists()).toBe(false)
  })

  it('ordenar aplica lo pendiente', async () => {
    const w = await montar({ data: datos(rango(12), campos) })
    await w.find('.te-search-input').setValue('f1')
    await w.find('th[data-field=name] .te-th-label').trigger('click')
    expect(columna(w, 'name')).toEqual(['f1', 'f10', 'f11', 'f12'])
  })

  it('exportar aplica lo pendiente', async () => {
    const blobs = simularDescarga()
    const w = await montar({ data: datos(rango(3), defs('name')) })
    await w.find('.te-search-input').setValue('f2')
    await boton(w, 'CSV').trigger('click')
    expect(await textoDe(blobs[0])).toBe('\uFEFFNAME\nf2\n')
  })
})

describe('debounce de filtros en lazy', () => {
  const api = () => vi.fn(async () => ({ status: true, data: { rows: rango(2), totalRecords: 6, fields_def: campos } }))

  it('antes de vencer, cargar más usa el filtro aplicado; ordenar manda el nuevo una sola vez', async () => {
    const list = api()
    const w = await montar({ api: { list }, config: { lazy: true, infiniteScroll: false, pageSize: 2 } })
    vi.useFakeTimers()
    await w.find('.te-search-input').setValue('ab')
    const n = list.mock.calls.length
    await w.find('th[data-field=name] .te-th-label').trigger('click')
    await vi.advanceTimersByTimeAsync(1000)
    expect(list).toHaveBeenCalledTimes(n + 1)
    expect(list.mock.lastCall[0]).toMatchObject({ page: 1, search: 'ab', sortField: 'name' })
  })

  it('paginar con un filtro pendiente muestra la primera página filtrada', async () => {
    const list = api()
    const w = await montar({ api: { list }, config: { lazy: true, infiniteScroll: false, pageSize: 2 } })
    await w.find('.te-search-input').setValue('ab')
    await w.findAll('.te-page-btn')[2].trigger('click')
    await flushPromises()
    expect(list.mock.lastCall[0]).toMatchObject({ page: 1, search: 'ab' })
  })
})

describe('orden', () => {
  it('vacíos, números y texto; descendente invierte y los empates conservan el orden', async () => {
    const valores = ['b', 10, '', 'A', '9', null, 'b']
    const w = await montar({ data: datos(valores.map((v, i) => ({ id: i, v, n: `${i}` })), defs('v', 'n')) })
    const th = () => w.find('th[data-field=v] .te-th-label').trigger('click')
    await th()
    expect(columna(w, 'n')).toEqual(['2', '5', '4', '1', '3', '0', '6'])
    await th()
    expect(columna(w, 'n')).toEqual(['0', '6', '3', '1', '4', '2', '5'])
  })
})

describe('medición de la columna de acciones', () => {
  it('mide una fila y no repite mientras los botones no cambien', async () => {
    const leer = vi.fn(() => 100)
    Object.defineProperty(HTMLDivElement.prototype, 'scrollWidth', { configurable: true, get: leer })
    try {
      const boton = (label) => ({ key: label, label })
      const w = await montar({ data: datos(rango(5), campos), config: { buttons: { rowActions: [boton('Ver')] } } })
      expect(leer).toHaveBeenCalledTimes(1)
      expect(w.findAll('colgroup col')[1].attributes('style')).toContain('124px')
      await w.find('th[data-field=name] .te-th-label').trigger('click')
      await flushPromises()
      expect(leer).toHaveBeenCalledTimes(1)
      leer.mockReturnValue(200)
      await w.setProps({ config: { preferencesStore: almacen(), buttons: { rowActions: [boton('Ver'), boton('Editar')] } } })
      await flushPromises()
      expect(leer).toHaveBeenCalledTimes(2)
      expect(w.findAll('colgroup col')[1].attributes('style')).toContain('224px')
    } finally {
      delete HTMLDivElement.prototype.scrollWidth
    }
  })
})

describe('auxiliares', () => {
  it('iconSvg devuelve lo mismo con la caché y con alias', () => {
    expect(iconSvg('bi-plus-lg')).toBe(iconSvg('plus'))
    expect(iconSvg('plus')).toBe(iconSvg('plus'))
    expect(iconSvg('inexistente')).toBe('')
    expect(iconSvg('toString')).toBe(iconSvg('toString'))
  })

  it('cellStyle coincide con unwrapCell', () => {
    const row = { a: { value: 1, __style: 's' }, b: 2, c: 3, __field_styles: { b: 'f' } }
    for (const field of ['a', 'b', 'c']) expect(cellStyle(row, { field })).toBe(unwrapCell(row, { field }).style)
  })
})

describe('desmontar durante un redimensionado', () => {
  it('limpia <body>, los listeners y guarda el ancho', async () => {
    capturarConsola()
    const prefs = almacen()
    const w = await montar({ data: datos(rango(2), campos), id: 'r', config: { preferencesStore: prefs } })
    const asa = w.find('th[data-field=name] .te-resize-handle')
    asa.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 0 }))
    expect(document.body.classList.contains('te-resizing')).toBe(true)
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 150 }))
    const quitar = vi.spyOn(document, 'removeEventListener')
    desmontar(w)
    await flushPromises()
    expect(document.body.classList.contains('te-resizing')).toBe(false)
    expect(document.body.style.cursor).toBe('')
    expect(quitar.mock.calls.map((c) => c[0])).toContain('pointermove')
    expect(JSON.parse(prefs.valores.te_cfg_r).columnWidths.name).toBe('150px')
  })
})
