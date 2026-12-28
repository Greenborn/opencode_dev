import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, desmontar, almacen, datos, defs, encabezados } from './util.js'

const d = datos([{ id: 1, a: '1', b: '2', c: '3', d: '4' }], defs('a', 'b', 'c', 'd'))
const guardado = (store) => JSON.parse(store.valores.te_cfg_t)
const tabla = (store, config = {}, data = d) => montar({ id: 't', data, config: { preferencesStore: store, columnOrder: ['c', 'a'], ...config } })
const previo = (obj) => almacen({ te_cfg_t: JSON.stringify({ columnWidths: {}, hiddenFields: [], ...obj }) })

async function alternar(w, field) {
  if (!w.find('.te-dropdown-menu').exists()) await w.find('button[title=Columnas]').trigger('click')
  const check = w.find(`#te-cols-${field}`)
  await check.setValue(!check.element.checked)
}

async function arrastrar(w, desde, hasta, clientX = -1) {
  const th = (f) => w.find(`thead th[data-field=${f}]`)
  await th(desde).trigger('dragstart')
  await th(hasta).trigger('dragover', { clientX })
  await th(hasta).trigger('drop')
}

describe('orden y preferencias', () => {
  it('config.columnOrder rige y ocultar/mostrar devuelve la columna a su lugar', async () => {
    const w = await tabla(almacen())
    expect(encabezados(w)).toEqual(['c', 'a', 'b', 'd'])
    await alternar(w, 'a')
    expect(encabezados(w)).toEqual(['c', 'b', 'd'])
    await alternar(w, 'a')
    expect(encabezados(w)).toEqual(['c', 'a', 'b', 'd'])
  })

  it('sin reordenar no guarda columnOrder y conserva las ocultas', async () => {
    const store = almacen()
    let w = await tabla(store)
    await alternar(w, 'b')
    desmontar(w)
    expect(guardado(store)).toMatchObject({ hiddenFields: ['b'] })
    expect(guardado(store)).not.toHaveProperty('columnOrder')
    w = await tabla(store)
    expect(encabezados(w)).toEqual(['c', 'a', 'd'])
  })

  it('guarda el orden del usuario (incluidas ocultas) y lo restaura', async () => {
    const store = almacen()
    let w = await tabla(store)
    await alternar(w, 'b')
    await arrastrar(w, 'd', 'c')
    expect(encabezados(w)).toEqual(['d', 'c', 'a'])
    desmontar(w)
    expect(guardado(store)).toMatchObject({ userOrder: true, columnOrder: ['d', 'c', 'a', 'b'] })
    w = await tabla(store)
    expect(encabezados(w)).toEqual(['d', 'c', 'a'])
    await alternar(w, 'b')
    await arrastrar(w, 'b', 'd')
    expect(encabezados(w)).toEqual(['b', 'd', 'c', 'a'])
  })

  it('una columna nueva se puede arrastrar', async () => {
    const w = await tabla(previo({ userOrder: true, columnOrder: ['d', 'c', 'b', 'a'] }), {}, datos(d.rows, defs('a', 'b', 'c', 'd', 'e')))
    expect(encabezados(w)).toContain('e')
    await arrastrar(w, 'e', 'd')
    expect(encabezados(w)[0]).toBe('e')
  })

  it('ignora el orden natural guardado por 2.0.0', async () => {
    const w = await tabla(previo({ columnOrder: ['a', 'b', 'c', 'd'] }))
    expect(encabezados(w)).toEqual(['c', 'a', 'b', 'd'])
  })

  it('respeta un orden reordenado guardado sin userOrder', async () => {
    const w = await tabla(previo({ columnOrder: ['d', 'a', 'b', 'c'] }))
    expect(encabezados(w)).toEqual(['d', 'a', 'b', 'c'])
  })

  it('mismos campos: aplica headerName y opciones de filtro nuevos sin perder las ocultas', async () => {
    const store = almacen()
    const w = await tabla(store, { showFilterRow: true })
    await alternar(w, 'b')
    await w.setProps({ data: datos(d.rows, defs('a', 'b', 'c', 'd').map((f) => (f.field === 'a' ? { ...f, headerName: 'Nuevo' } : f))) })
    await flushPromises()
    expect(encabezados(w)).toEqual(['c', 'a', 'd'])
    expect(w.find('thead th[data-field=a]').text()).toContain('Nuevo')
    await w.setProps({ config: { ...w.props('config'), columnFilterDefs: { a: { type: 'select', options: [{ value: '1', label: 'Uno' }] } } } })
    await flushPromises()
    expect(w.findAll('select.te-filter-select option')).toHaveLength(2)
  })
})

describe('grupos', () => {
  const columnGroups = [{ headerName: 'G', fields: ['b', 'c'] }]
  const grupos = (w) => w.findAll('.te-th-group').map((g) => `${g.text()}:${g.attributes('colspan')}`)

  it('el grupo sigue unido tras ocultar y mostrar', async () => {
    const w = await tabla(almacen(), { columnGroups, columnOrder: undefined })
    await alternar(w, 'b')
    expect(grupos(w)).toEqual(['G:1'])
    await alternar(w, 'b')
    expect(grupos(w)).toEqual(['G:2'])
    expect(encabezados(w)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('un grupo partido por el orden no genera claves duplicadas', async () => {
    const warn = vi.spyOn(console, 'warn')
    const w = await tabla(almacen(), { columnGroups, columnOrder: ['b', 'a', 'c', 'd'] })
    expect(grupos(w)).toEqual(['G:1', 'G:1'])
    expect(warn.mock.calls.flat().join(' ')).not.toMatch(/Duplicate/)
  })
})
