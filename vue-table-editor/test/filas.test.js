import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { ref, reactive, nextTick } from 'vue'
import { montar, datos, defs, filas, columna } from './util.js'

const dos = () => [{ id: 1, name: 'Ana' }, { id: 2, name: 'Bruno' }]

describe('las filas se refrescan', () => {
  it('ante la mutación de una fila', async () => {
    const rows = reactive(dos())
    const w = await montar({ data: datos(rows) })
    rows[1].name = 'Berta'
    await nextTick()
    expect(columna(w, 'name')).toEqual(['Ana', 'Berta'])
  })

  it('al reasignar data con los mismos objetos mutados fuera de la reactividad', async () => {
    const rows = dos()
    const w = await montar({ data: datos(rows) })
    rows[0].name = 'Alicia'
    await w.setProps({ data: datos(rows) })
    await flushPromises()
    expect(columna(w, 'name')).toEqual(['Alicia', 'Bruno'])
  })

  it('ante estado reactivo leído por isVisible, isDisabled, getLabel y valueFormatters', async () => {
    const e = ref({ ver: false, bloqueado: false, texto: 'Abrir', sufijo: '' })
    const w = await montar({
      data: datos(dos()),
      config: {
        valueFormatters: { name: (row) => row.name + e.value.sufijo },
        buttons: {
          rowActions: [{ key: 'a', isVisible: () => e.value.ver, isDisabled: () => e.value.bloqueado, getLabel: () => e.value.texto }],
        },
      },
    })
    const botones = () => w.findAll('tbody .te-actions-wrap button')
    expect(botones()).toHaveLength(0)
    e.value = { ver: true, bloqueado: true, texto: 'Ver', sufijo: '!' }
    await nextTick()
    expect(botones().map((b) => [b.text(), b.element.disabled])).toEqual([['Ver', true], ['Ver', true]])
    expect(columna(w, 'name')).toEqual(['Ana!', 'Bruno!'])
  })

  it('al cambiar los permisos, rowActions o los formateadores de config', async () => {
    const config = {
      permissionsCheck: () => false,
      buttons: { rowActions: [{ key: 'a', label: 'A', permissions: 'x' }] },
    }
    const w = await montar({ data: datos(dos()), config })
    const textos = () => w.findAll('tbody .te-actions-wrap button').map((b) => b.text())
    expect(textos()).toEqual([])
    const base = w.props('config')
    await w.setProps({ config: { ...base, permissionsCheck: () => true } })
    expect(textos()).toEqual(['A', 'A'])
    await w.setProps({
      config: { ...base, permissionsCheck: () => true, buttons: { rowActions: [{ key: 'b', label: 'B' }] }, valueFormatters: { name: () => 'z' } },
    })
    await flushPromises()
    expect(textos()).toEqual(['B', 'B'])
    expect(columna(w, 'name')).toEqual(['z', 'z'])
  })

  it('una interacción sólo vuelve a renderizar las filas que cambian', async () => {
    const formato = vi.fn((row) => row.name)
    const w = await montar({
      data: datos(dos()),
      config: { valueFormatters: { name: formato }, inlineEditing: { campos: { name: {} } } },
    })
    formato.mockClear()
    await filas(w)[0].trigger('click')
    expect(formato.mock.calls.map(([row]) => row.id)).toEqual([1])
    formato.mockClear()
    await w.find('tbody .te-inline-edit-btn').trigger('click')
    await w.find('.te-editing-input').setValue('x')
    await w.find('thead .te-th-label').trigger('mouseover')
    // Sólo la fila en edición (con su celda reemplazada por el editor, no se formatea).
    expect(formato).not.toHaveBeenCalled()
  })
})

describe('celdas sin HTML', () => {
  const valor = '<b>&amp;"\'</b>'

  it('muestran el dato literal, sin escape doble', async () => {
    const w = await montar({ data: datos([{ id: 1, name: valor }]) })
    expect(columna(w, 'name')).toEqual([valor])
    expect(w.find('tbody td b').exists()).toBe(false)
  })

  it('el formateador sólo inserta HTML en columnasHtml o con escaparHtml=false', async () => {
    const props = { data: datos([{ id: 1, name: 'x' }]), config: { valueFormatters: { name: () => '<b>y</b>' } } }
    expect(columna(await montar(props), 'name')).toEqual(['<b>y</b>'])
    const html = await montar({ ...props, config: { ...props.config, columnasHtml: ['name'] } })
    expect(html.find('tbody td b').text()).toBe('y')
    expect((await montar({ ...props, escaparHtml: false })).find('tbody td b').text()).toBe('y')
  })

  it('un color inválido se muestra como texto y uno válido como distintivo', async () => {
    const campos = [{ field: 'c', headerName: 'C', form_type: 'color' }]
    const w = await montar({ data: datos([{ id: 1, c: '"><img>' }, { id: 2, c: 'ff0000' }], campos) })
    expect(columna(w, 'c')).toEqual(['"><img>', 'ff0000'])
    expect(w.find('tbody img').exists()).toBe(false)
    expect(w.findAll('.te-color-badge')).toHaveLength(1)
  })
})

describe('redimensionar desde las celdas de datos', () => {
  const puntero = (tipo, el, x) => el.dispatchEvent(new MouseEvent(tipo, { bubbles: true, button: 0, clientX: x, detail: tipo === 'click' ? 1 : 0 }))
  async function preparar() {
    const w = await montar({ data: datos(dos(), defs('name')), id: 't' })
    const td = w.findAll('tbody td')[1].element
    // jsdom no calcula posiciones: la celda va de 0 a 200.
    td.getBoundingClientRect = () => ({ left: 0, right: 200, width: 200, top: 0, bottom: 20, height: 20 })
    Object.defineProperty(td, 'offsetWidth', { value: 200 })
    const ancho = () => w.find('col[data-field=name]').element.style.width
    return { w, td, ancho }
  }

  it('las celdas no tienen elementos extra', async () => {
    const { w } = await preparar()
    expect(w.findAll('tbody .te-resize-handle')).toHaveLength(0)
    expect(w.findAll('thead .te-resize-handle')).toHaveLength(1)
  })

  it('aplica una vez por cuadro, no selecciona la fila y conserva el último movimiento', async () => {
    const { w, td, ancho } = await preparar()
    const cuadros = []
    vi.stubGlobal('requestAnimationFrame', (fn) => cuadros.push(fn))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    puntero('pointerdown', td, 195)
    puntero('pointermove', document, 215)
    puntero('pointermove', document, 225)
    expect(cuadros).toHaveLength(1)
    cuadros.shift()()
    await nextTick()
    expect(ancho()).toBe('230px')
    puntero('pointermove', document, 245)
    puntero('pointerup', document, 245)
    puntero('click', td, 245)
    await nextTick()
    expect(ancho()).toBe('250px')
    expect(w.findAll('.te-tr-selected, .te-tr-highlight')).toHaveLength(0)
    expect(document.body.classList.contains('te-resizing')).toBe(false)
    vi.unstubAllGlobals()
    // Un click posterior fuera del borde vuelve a seleccionar.
    puntero('pointerdown', td, 50)
    puntero('click', td, 50)
    await nextTick()
    expect(w.findAll('.te-tr-highlight')).toHaveLength(1)
  })

  it('el click y el doble click sobre el borde no llegan a la fila', async () => {
    const { w, td } = await preparar()
    puntero('click', td, 195)
    puntero('dblclick', td, 195)
    await nextTick()
    expect(w.findAll('.te-tr-highlight')).toHaveLength(0)
    expect(w.emitted('rowDoubleClick')).toBeUndefined()
    expect(document.body.classList.contains('te-resizing')).toBe(false)
  })
})

describe('vista móvil', () => {
  it('la tarjeta refleja selección y cambios de la fila', async () => {
    window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} })
    const rows = reactive(dos())
    const w = await montar({ data: datos(rows), config: { mobileListView: true } })
    const tarjetas = () => w.findAll('.te-mobile-card')
    await tarjetas()[1].trigger('click')
    rows[1].name = 'Berta'
    await nextTick()
    expect(tarjetas()[1].classes()).toContain('te-tr-highlight')
    expect(tarjetas()[1].find('.te-mobile-card-title').text()).toBe('Berta')
    delete window.matchMedia
  })
})
