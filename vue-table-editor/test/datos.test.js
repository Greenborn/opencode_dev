import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { escaparHtml } from '../src/index.js'
import { montar, datos, defs, columna, filas, boton, ultimo, veces, capturarConsola, llegarAlFinal } from './util.js'

describe('orden de strings numéricos', () => {
  it('vacíos, números y texto, en ambos sentidos', async () => {
    const valores = ['10', '9', 2, '', 'abc', '-1.5', '100']
    const w = await montar({ data: datos(valores.map((n, i) => ({ id: i, n })), defs('n')) })
    const orden = () => w.find('th[data-field=n] .te-th-label').trigger('click')
    await orden()
    expect(columna(w, 'n')).toEqual(['-', '-1.5', '2', '9', '10', '100', 'abc'])
    await orden()
    expect(columna(w, 'n')).toEqual(['abc', '100', '10', '9', '2', '-1.5', '-'])
  })
})

describe('loaded', () => {
  it('se emite en cada actualización de data', async () => {
    const w = await montar({ data: datos([]) })
    const n = veces(w, 'loaded')
    expect(n).toBe(1)
    await w.setProps({ data: datos([]) })
    await flushPromises()
    await w.setProps({ data: datos([]) })
    await flushPromises()
    expect(veces(w, 'loaded')).toBe(n + 2)
  })
})

const ok = { status: true, data: { rows: [{ id: 1, a: 'x' }], totalRecords: 1, fields_def: defs('a') } }
const boom = () => { throw new Error('boom') }

describe.each([
  ['lazy', { lazy: true, infiniteScroll: false }],
  ['simple', {}],
])('error de carga (%s)', (_n, config) => {
  it.each([['status false', async () => ({ status: false }), 'response'], ['excepción', async () => boom(), 'error']])(
    'ante %s emite error, lo muestra y lo limpia al recargar', async (_m, falla, clave) => {
      const consola = capturarConsola()
      const list = vi.fn(falla)
      const w = await montar({ api: { list }, config })
      expect(ultimo(w, 'error').type).toBe('load')
      expect(ultimo(w, 'error')).toHaveProperty(clave)
      expect(w.find('.te-load-error').exists()).toBe(true)
      expect(w.find('.te-empty').text()).toBe('No se pudieron cargar los datos')
      expect(consola.error).toHaveBeenCalled()
      list.mockImplementation(async () => structuredClone(ok))
      await boton(w, w.findAll('.te-toolbar-start button')[0].attributes('title')).trigger('click')
      await flushPromises()
      expect(w.find('.te-load-error').exists()).toBe(false)
      expect(filas(w)).toHaveLength(1)
    })
})

describe('error al cargar más (scroll infinito)', () => {
  it('emite load-more, conserva las filas y lo muestra', async () => {
    capturarConsola()
    const pagina = { status: true, data: { rows: [{ id: 1, a: 'x' }], totalRecords: 2, fields_def: defs('a') } }
    const list = vi.fn(async (q) => (q.page === 1 ? structuredClone(pagina) : { status: false }))
    const w = await montar({ api: { list }, config: { lazy: true } })
    const n = veces(w, 'loaded')
    await llegarAlFinal()
    expect(ultimo(w, 'error').type).toBe('load-more')
    expect(w.find('.te-load-error').exists()).toBe(true)
    expect(filas(w)).toHaveLength(1)
    expect(veces(w, 'loaded')).toBe(n)
  })
})

describe('error de borrado', () => {
  it('se muestra, sobrevive al refresh y se puede cerrar', async () => {
    capturarConsola()
    const w = await montar({
      api: { list: async () => structuredClone(ok), delete: async () => ({ status: false }) },
      permisos: {}, config: { crud: { confirmDelete: () => true } },
    })
    await filas(w)[0].trigger('click')
    await boton(w, 'Borrar').trigger('click')
    await flushPromises()
    expect(ultimo(w, 'error')).toMatchObject({ type: 'delete', ids: [1] })
    expect(w.find('.te-delete-error').exists()).toBe(true)
    await w.find('.te-delete-error .te-error-close').trigger('click')
    expect(w.find('.te-delete-error').exists()).toBe(false)
  })
})

describe('CSV', () => {
  const config = { lazy: true, infiniteScroll: false, csvFetchAll: true }

  it('un fallo usa su propio aviso y evento; un éxito posterior lo limpia sin tocar el de carga', async () => {
    capturarConsola()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const list = vi.fn(async () => structuredClone(ok))
    const w = await montar({ api: { list }, config })
    list.mockResolvedValueOnce({ status: false })
    await boton(w, 'CSV').trigger('click')
    await flushPromises()
    expect(ultimo(w, 'error').type).toBe('csv')
    expect(w.find('.te-csv-error').exists()).toBe(true)
    expect(w.find('.te-load-error').exists()).toBe(false)
    expect(click).not.toHaveBeenCalled()

    list.mockResolvedValueOnce({ status: false })
    await w.find('th[data-field=a] .te-th-label').trigger('click')
    await flushPromises()
    await boton(w, 'CSV').trigger('click')
    await flushPromises()
    expect(w.find('.te-csv-error').exists()).toBe(false)
    expect(w.find('.te-load-error').exists()).toBe(true)
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('exporta encabezados y valores escapados de las filas', async () => {
    let href
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { href = this.href })
    const w = await montar({ data: datos([{ id: 1, a: 'x,"y"' }], defs('a')) })
    await boton(w, 'CSV').trigger('click')
    await flushPromises()
    expect(decodeURIComponent(href.split(',')[1])).toBe('\uFEFFA\n"x,""y"""\n')
  })
})

describe('isVisible', () => {
  it('oculta botones propios de toolbar y de fila, y respeta permisos', async () => {
    const b = (key, extra) => ({ key, label: key, ...extra })
    const w = await montar({
      data: datos([{ id: 1, name: 'a' }]),
      config: {
        permissionsCheck: (p) => p === 'si',
        buttons: {
          toolbar: [b('visible'), b('oculto', { isVisible: () => false }), b('negado', { permissions: 'no' })],
          rowActions: [b('fila'), b('filaoculta', { isVisible: () => false })],
        },
      },
    })
    for (const t of ['visible', 'fila']) expect(boton(w, t).exists()).toBe(true)
    for (const t of ['oculto', 'negado', 'filaoculta']) expect(boton(w, t).exists()).toBe(false)
  })
})

describe('escape de HTML', () => {
  const mal = '<img src=x onerror=alert(1)>'
  const fila = { id: 1, a: mal, b: 'x & <y>' }
  const base = (props = {}, config = {}) => montar({
    data: datos([fila], defs('a', 'b')),
    ...props,
    config: { valueFormatters: { b: (r) => `<b>${escaparHtml(r.b)}</b>` }, ...config },
  })

  it('escaparHtml exportado', () => {
    expect(escaparHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;')
    expect(escaparHtml(null)).toBe('')
    expect(escaparHtml(undefined)).toBe('')
    expect(escaparHtml(0)).toBe('0')
  })

  it('por defecto todo es texto, incluido lo que devuelve un formateador', async () => {
    const w = await base()
    expect(filas(w)[0].find('img').exists()).toBe(false)
    expect(filas(w)[0].find('b').exists()).toBe(false)
    expect(columna(w, 'a')).toEqual([mal])
  })

  it('columnasHtml habilita HTML solo en esa columna', async () => {
    const w = await base({}, { columnasHtml: ['b'] })
    expect(filas(w)[0].find('b').text()).toBe('x & <y>')
    expect(filas(w)[0].find('img').exists()).toBe(false)
  })

  it('columnasHtml sin formateador sigue escapando', async () => {
    const w = await base({}, { columnasHtml: ['a'] })
    expect(filas(w)[0].find('img').exists()).toBe(false)
  })
})
