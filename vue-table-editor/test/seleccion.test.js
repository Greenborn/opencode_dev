import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, defs, filas, boton, ultimo, veces, capturarConsola, filtrar } from './util.js'

const cuatro = () => [{ id: 1, name: 'd' }, { id: 2, name: 'c' }, { id: 3, name: 'b' }, { id: 4, name: 'a' }]
const cliente = (extra = {}) => ({
  data: datos(cuatro()),
  api: { delete: vi.fn(async () => ({ status: true })) },
  permisos: {},
  ...extra,
  config: { pageSize: 2, crud: { confirmDelete: vi.fn(() => true) }, ...extra.config },
})

describe('selección en modo cliente', () => {
  it('paginar quita la fila oculta y avisa; Borrar queda deshabilitado', async () => {
    const w = await montar(cliente())
    await filas(w)[0].trigger('click')
    expect(boton(w, 'Borrar').element.disabled).toBe(false)
    await w.findAll('.te-page-btn')[2].trigger('click')
    expect(ultimo(w, 'rowSelected')).toBe(null)
    expect(boton(w, 'Borrar').element.disabled).toBe(true)
  })

  it('filtrar quita la selección oculta', async () => {
    vi.useFakeTimers()
    const w = await montar(cliente())
    await filas(w)[0].trigger('click')
    await filtrar(w, '.te-search-input', 'c')
    expect(ultimo(w, 'rowSelected')).toBe(null)
  })

  it('ordenar quita la fila que sale de la página y conserva la que sigue', async () => {
    const w = await montar(cliente({ config: { pageSize: 2, selectionMode: 'multiple' } }))
    await filas(w)[0].trigger('click')
    await filas(w)[1].trigger('click')
    await w.setProps({ data: datos([...cuatro(), { id: 5, name: 'bb' }]) })
    await flushPromises()
    await w.find('th[data-field=name] .te-th-label').trigger('click') // a, b
    expect(ultimo(w, 'rowSelected')).toEqual([])
  })

  it('borrar usa solo filas visibles', async () => {
    const p = cliente({ config: { pageSize: 2, selectionMode: 'multiple' } })
    const w = await montar(p)
    await filas(w)[0].trigger('click')
    await w.findAll('.te-page-btn')[2].trigger('click')
    await filas(w)[0].trigger('click')
    await boton(w, 'Borrar').trigger('click')
    await flushPromises()
    expect(p.api.delete.mock.calls).toEqual([[{ id: 3 }]])
  })
})

describe('rowSelected ante cambios de datos', () => {
  async function seleccionada(rows, config) {
    const w = await montar({ data: datos(rows), config })
    await filas(w)[0].trigger('click')
    return w
  }

  it('solo emite si cambiaron los datos', async () => {
    const w = await seleccionada([{ id: 1, name: 'a' }])
    const n = veces(w, 'rowSelected')
    await w.setProps({ data: datos([{ id: 1, name: 'a', __raw: {} }]) })
    await flushPromises()
    expect(veces(w, 'rowSelected')).toBe(n)
    expect(filas(w)[0].classes()).toContain('te-tr-selected')
    await w.setProps({ data: datos([{ id: 1, name: 'b' }]) })
    await flushPromises()
    expect(veces(w, 'rowSelected')).toBe(n + 1)
    expect(ultimo(w, 'rowSelected')).toMatchObject({ id: 1, name: 'b' })
  })

  it('emite null si la fila desaparece', async () => {
    const w = await seleccionada([{ id: 1, name: 'a' }])
    await w.setProps({ data: datos([{ id: 2, name: 'a' }]) })
    await flushPromises()
    expect(ultimo(w, 'rowSelected')).toBe(null)
  })

  it.each([
    ['campo', 'pid'],
    ['función', (r) => r.pid],
  ])('reconoce la fila por trackBy (%s)', async (_n, trackBy) => {
    const w = await seleccionada([{ pid: 7, name: 'a' }], { trackBy })
    await w.setProps({ data: datos([{ pid: 8, name: 'z' }, { pid: 7, name: 'a' }]) })
    await flushPromises()
    expect(filas(w)[1].classes()).toContain('te-tr-selected')
  })

  it.each([
    ['sin clave', [{ name: 'a' }], [{ name: 'a' }]],
    ['clave repetida', [{ id: 1, name: 'a' }], [{ id: 1, name: 'a' }, { id: 1, name: 'a' }]],
  ])('descarta la selección %s', async (_n, antes, despues) => {
    const w = await seleccionada(antes)
    await w.setProps({ data: datos(despues) })
    await flushPromises()
    expect(ultimo(w, 'rowSelected')).toBe(null)
  })
})

describe('selección y edición en modo lazy', () => {
  function servidor() {
    const estado = { retener: false, filas: [{ id: 1, name: 'a' }], pendientes: [] }
    estado.api = {
      edit: () => {},
      list: vi.fn(() => {
        const res = () => ({ status: true, data: { rows: estado.filas.map((r) => ({ ...r })), totalRecords: estado.filas.length, fields_def: defs('name') } })
        if (!estado.retener) return Promise.resolve(res())
        return new Promise((ok) => estado.pendientes.push(() => ok(res())))
      }),
    }
    return estado
  }
  const config = (abrir) => ({ lazy: true, infiniteScroll: false, crud: { openModal: abrir } })

  it('conserva la fila que sigue a la vista y quita la que no vuelve', async () => {
    const s = servidor()
    const w = await montar({ api: s.api, config: config() })
    await filas(w)[0].trigger('click')
    const n = veces(w, 'rowSelected')
    await w.find('th[data-field=name] .te-th-label').trigger('click')
    await flushPromises()
    expect(veces(w, 'rowSelected')).toBe(n)
    expect(filas(w)[0].classes()).toContain('te-tr-selected')
    s.filas = [{ id: 2, name: 'b' }]
    await w.find('th[data-field=name] .te-th-label').trigger('click')
    await flushPromises()
    expect(ultimo(w, 'rowSelected')).toBe(null)
  })

  it('openCrud edit sin fila visible no abre modal ni emite editRequest', async () => {
    const consola = capturarConsola()
    const s = servidor()
    const abrir = vi.fn()
    const w = await montar({ api: s.api, config: { lazy: true, crud: { openModal: abrir } } })
    await filas(w)[0].trigger('click')
    s.retener = true
    // Scroll infinito: ordenar vacía la tabla hasta que responde el servidor.
    await w.find('th[data-field=name] .te-th-label').trigger('click')
    expect(filas(w)).toHaveLength(0)
    await boton(w, 'Editar').trigger('click')
    expect(abrir).not.toHaveBeenCalled()
    expect(veces(w, 'editRequest')).toBe(0)
    expect(consola.log).toHaveBeenCalled()
  })

  it('con fila visible abre el modal con el modelo', async () => {
    const s = servidor()
    const abrir = vi.fn()
    const w = await montar({ api: s.api, config: config(abrir) })
    await filas(w)[0].trigger('click')
    await boton(w, 'Editar').trigger('click')
    expect(abrir.mock.calls[0][0].modelo).toMatchObject({ id: 1 })
  })
})
