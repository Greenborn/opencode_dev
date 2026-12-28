// config.virtualScroll. jsdom no hace layout: se simulan el alto y la posición del contenedor.
import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, filas, columna, llegarAlFinal, capturarConsola, boton } from './util.js'

const gente = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `n${String(i + 1).padStart(4, '0')}` }))
const virtual = { rowHeight: 30, overscan: 2 }

async function dimensionar(w, alto = 300) {
  const wrap = w.find('.te-scroll-wrap').element
  let top = 0
  Object.defineProperty(wrap, 'clientHeight', { configurable: true, get: () => alto })
  Object.defineProperty(wrap, 'scrollTop', { configurable: true, get: () => top, set: (v) => { top = v } })
  await w.find('.te-scroll-wrap').trigger('scroll')
  return wrap
}
async function scrollear(w, top) {
  w.find('.te-scroll-wrap').element.scrollTop = top
  await w.find('.te-scroll-wrap').trigger('scroll')
}
const espaciado = (w) => w.findAll('tr.te-spacer > td').reduce((t, td) => t + parseFloat(td.element.style.height), 0)
// Posición de cada fila entre los hijos del tbody: de ella depende el rayado por nth-child.
const paridadCorrecta = (w) => filas(w).every((tr) => {
  const posicion = [...tr.element.parentElement.children].indexOf(tr.element)
  const indice = Number(tr.text().match(/n(\d{4})/)[1]) - 1
  return posicion % 2 === indice % 2
})

async function tabla(n = 1000, config = {}, props = {}) {
  const w = await montar({ data: datos(gente(n)), config: { pageSize: n, virtualScroll: virtual, ...config }, ...props })
  await dimensionar(w)
  return w
}

describe('apagado (por defecto)', () => {
  it('dibuja todas las filas, sin espaciadores, clases ni estilos propios', async () => {
    const w = await montar({ data: datos(gente(100)), config: { pageSize: 100 } })
    expect(filas(w)).toHaveLength(100)
    expect(w.find('.te-spacer').exists()).toBe(false)
    expect(w.find('.te-virtual, .te-virtual-wrap').exists()).toBe(false)
    expect(w.find('table').attributes('style')).toBeUndefined()
  })
})

describe('ventana', () => {
  it('dibuja sólo las filas visibles y completa el alto con espaciadores', async () => {
    const w = await tabla()
    expect(filas(w).length).toBe(15) // 10 visibles + 2 * 2 + 1
    expect(espaciado(w)).toBe((1000 - 15) * 30)
    expect(w.find('table').attributes('style')).toContain('--te-row-height: 30px')

    await scrollear(w, 30 * 501)
    expect(columna(w, 'name')[0]).toBe('n0500')
    expect(filas(w)).toHaveLength(15)
    expect(espaciado(w)).toBe((1000 - 15) * 30)

    await scrollear(w, 30 * 1000)
    expect(columna(w, 'name').at(-1)).toBe('n1000')
  })

  it('conserva la paridad del rayado en cualquier posición', async () => {
    const w = await tabla()
    for (const fila of [0, 7, 8, 333, 990]) {
      await scrollear(w, 30 * fila)
      expect(paridadCorrecta(w)).toBe(true)
    }
  })

  it('al achicarse los datos la ventana no queda fuera de rango', async () => {
    const w = await tabla()
    await scrollear(w, 30 * 900)
    await w.setProps({ data: datos(gente(20)) })
    await flushPromises()
    expect(columna(w, 'name').at(-1)).toBe('n0020')
  })
})

describe('selección', () => {
  it('las filas fuera de la ventana siguen contando como visibles', async () => {
    const borrar = vi.fn(async () => ({ status: true }))
    const w = await tabla(200, { selectionMode: 'multiple', crud: { confirmDelete: async () => true } }, { api: { delete: borrar } })
    await filas(w)[1].find('td:nth-child(2)').trigger('click')
    await scrollear(w, 30 * 150)
    await boton(w, 'Borrar').trigger('click')
    await flushPromises()
    expect(borrar).toHaveBeenCalledWith({ id: 2 })
  })

  it('marcar todo incluye las filas no dibujadas', async () => {
    const w = await tabla(200, { selectionMode: 'multiple' })
    await w.find('thead .te-checkbox').trigger('change')
    expect(w.emitted('rowSelected').at(-1)[0]).toHaveLength(200)
  })
})

describe('edición inline abierta', () => {
  const edicion = (api) => ({ inlineEditing: { campos: { name: {} }, api, debounce_ms: 0 } })
  async function abrir(w, fila, texto) {
    await filas(w)[fila].find('.te-cell-wrap > span').trigger('dblclick')
    const input = w.find('.te-editing-input')
    await input.setValue(texto)
    return input.element
  }

  it('la fila sigue montada al scrollear en ambos sentidos y guarda en ella', async () => {
    const api = vi.fn(async () => ({ status: true }))
    const w = await tabla(500, edicion(api))
    await scrollear(w, 30 * 100)
    const input = await abrir(w, 3, 'cambiado')
    const id = 100 - 2 + 3 + 1

    for (const fila of [400, 0, 250]) {
      await scrollear(w, 30 * fila)
      expect(w.find('.te-editing-input').element).toBe(input)
      expect(input.value).toBe('cambiado')
      expect(api).not.toHaveBeenCalled()
    }
    expect(espaciado(w)).toBe((500 - filas(w).length) * 30)

    await w.find('.te-editing-input').trigger('keydown.enter')
    await new Promise((r) => setTimeout(r, 5))
    expect(api).toHaveBeenCalledWith({ id, field: 'name', value: 'cambiado' })
  })

  it('una actualización en vivo con la fila fuera de la ventana conserva editor y texto', async () => {
    const api = vi.fn(async () => ({ status: true }))
    const w = await tabla(500, edicion(api))
    await abrir(w, 2, 'cambiado')
    await scrollear(w, 30 * 300)
    await w.setProps({ data: datos(gente(500)) })
    await flushPromises()
    expect(w.find('.te-editing-input').element.value).toBe('cambiado')
    await w.find('.te-editing-input').trigger('keydown.enter')
    await new Promise((r) => setTimeout(r, 5))
    expect(api).toHaveBeenCalledWith({ id: 3, field: 'name', value: 'cambiado' })
  })
})

describe('scroll infinito lazy', () => {
  it('acumula páginas y sólo dibuja la ventana', async () => {
    const todas = gente(200)
    const api = { list: vi.fn(async (p) => ({ status: true, data: { rows: todas.slice((p.page - 1) * 50, p.page * 50), totalRecords: 200, fields_def: datos([]).fields_def } })) }
    const w = await montar({ api, config: { lazy: true, pageSize: 50, virtualScroll: virtual } })
    await dimensionar(w)
    await llegarAlFinal()
    expect(api.list).toHaveBeenCalledTimes(2)
    expect(filas(w)).toHaveLength(15)
    expect(espaciado(w)).toBe((100 - 15) * 30)
  })
})

describe('degradación', () => {
  it('sin altura acotada dibuja todo y avisa una sola vez', async () => {
    const consola = capturarConsola()
    const w = await montar({ data: datos(gente(200)), config: { pageSize: 200, virtualScroll: virtual } })
    // El contenedor mide lo mismo que su contenido (mayor que la ventana).
    const alto = 200 * 30
    const wrap = w.find('.te-scroll-wrap').element
    Object.defineProperty(wrap, 'scrollHeight', { configurable: true, get: () => alto })
    await dimensionar(w, alto)
    await w.setProps({ data: datos(gente(200)) })
    await flushPromises()
    await w.setProps({ data: datos(gente(200)) })
    await flushPromises()
    expect(filas(w)).toHaveLength(200)
    expect(consola.warn.mock.calls.filter((c) => /altura acotada/.test(c[0]))).toHaveLength(1)
  })

  it('en la vista móvil no virtualiza', async () => {
    const consola = capturarConsola()
    window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} })
    const w = await montar({ data: datos(gente(100)), config: { pageSize: 100, virtualScroll: virtual, mobileListView: true } })
    expect(w.findAll('.te-mobile-card')).toHaveLength(100)
    expect(w.find('.te-virtual-wrap').exists()).toBe(false)
    expect(consola.log).toHaveBeenCalledWith(expect.stringMatching(/vista móvil/))
    delete window.matchMedia
  })
})

describe('config regenerada', () => {
  it('no descarta los altos medidos si las columnas y los botones son los mismos', async () => {
    let alto = 46
    vi.spyOn(HTMLTableRowElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ height: alto }))
    const config = () => ({ pageSize: 1000, virtualScroll: true, columnOrder: ['name'], buttons: { rowActions: [{ key: 'ver' }] } })
    const w = await montar({ data: datos(gente(1000)), config: config() })
    await dimensionar(w)
    await scrollear(w, 46 * 500)
    const antes = [columna(w, 'name')[0], espaciado(w)]
    // Sin poder volver a medir, lo ya medido no se puede haber borrado.
    alto = 0
    await w.setProps({ config: { ...config(), preferencesStore: w.props('config').preferencesStore } })
    await flushPromises()
    await w.find('.te-scroll-wrap').trigger('scroll')
    expect([columna(w, 'name')[0], espaciado(w)]).toEqual(antes)
  })
})
