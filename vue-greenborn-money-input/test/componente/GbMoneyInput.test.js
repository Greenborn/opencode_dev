import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { h, nextTick, ref } from 'vue'
import GbMoneyInput from '../../src/components/GbMoneyInput.vue'

const montados = []
afterEach(() => {
  montados.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

// Monta con v-model real: el padre guarda lo emitido
function montar(props = {}, attrs = {}) {
  const emitidos = []
  let wrapper = null
  wrapper = mount(GbMoneyInput, {
    attachTo: document.body,
    attrs,
    props: {
      ...props,
      'onUpdate:modelValue': (v) => {
        emitidos.push(v)
        // La primera emisión puede ocurrir durante el montaje
        if (wrapper) wrapper.setProps({ modelValue: v })
      },
    },
  })
  montados.push(wrapper)
  if (emitidos.length) wrapper.setProps({ modelValue: emitidos.at(-1) })
  const el = wrapper.find('input').element
  return { wrapper, el, emitidos, modelo: () => emitidos.at(-1) }
}

// Reproduce lo que hace el navegador: cambia value y selección, y despacha input
async function insertar(el, texto, inputType = 'insertText', extra = { data: texto }) {
  const a = el.selectionStart
  el.value = el.value.slice(0, a) + texto + el.value.slice(el.selectionEnd)
  if (inputType === 'insertFromDrop') el.setSelectionRange(a, a + texto.length)
  else el.setSelectionRange(a + texto.length, a + texto.length)
  el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType, ...extra }))
  await nextTick()
}

async function tipear(el, texto) {
  for (const c of texto) await insertar(el, c)
}

async function borrar(el, adelante = false) {
  let a = el.selectionStart
  let b = el.selectionEnd
  if (a === b) adelante ? b++ : a--
  el.value = el.value.slice(0, a) + el.value.slice(b)
  el.setSelectionRange(a, a)
  el.dispatchEvent(new InputEvent('input', {
    bubbles: true,
    inputType: adelante ? 'deleteContentForward' : 'deleteContentBackward',
  }))
  await nextTick()
}

async function pegar(el, texto) {
  const evento = new Event('paste', { bubbles: true, cancelable: true })
  evento.clipboardData = { getData: () => texto }
  el.dispatchEvent(evento)
  await nextTick()
}

const seleccion = (el) => [el.selectionStart, el.selectionEnd]

describe('punto tipeado (1)', () => {
  it('1.500 es mil quinientos', async () => {
    const { el, modelo } = montar()
    await tipear(el, '1.500')
    expect(el.value).toBe('1.500')
    expect(modelo()).toBe(1500)
  })

  it('1.500.000 y 1.500,50', async () => {
    const a = montar()
    await tipear(a.el, '1.500.000')
    expect(a.modelo()).toBe(1500000)
    const b = montar()
    await tipear(b.el, '1.500,50')
    expect(b.modelo()).toBe(1500.5)
  })

  it('el punto sigue sirviendo de coma decimal', async () => {
    const { el, modelo } = montar()
    await tipear(el, '15.5')
    expect(el.value).toBe('15,5')
    expect(modelo()).toBe(15.5)
  })

  it('la coma tipeada no se reinterpreta, ni el punto tras 0', async () => {
    const a = montar()
    await tipear(a.el, '1,500')
    expect(a.el.value).toBe('1,50')
    const b = montar()
    await tipear(b.el, '0.125')
    expect(b.el.value).toBe('0,12')
  })
})

describe('pegar y soltar (2, 3, 4, 10)', () => {
  it.each([['1,234.56', 1234.56], ['USD 1,234', 1234], ['1.234,56', 1234.56]])('pega %s', async (texto, valor) => {
    const { el, modelo } = montar()
    await pegar(el, texto)
    expect(modelo()).toBe(valor)
  })

  it.each([
    ['insertFromDrop', { data: null, dataTransfer: { getData: () => '15.50' } }],
    ['insertFromDrop', { data: '15.50' }],
    ['insertText', { data: '15.50' }],
    ['insertReplacementText', { data: null }],
  ])('%s usa la lógica de pegado', async (tipo, extra) => {
    const { el, modelo } = montar()
    // InputEvent de jsdom sólo acepta DataTransfer reales: se define la propiedad a mano
    const { dataTransfer, ...init } = extra
    el.value = '15.50'
    el.setSelectionRange(tipo === 'insertFromDrop' ? 0 : 5, 5)
    const evento = new InputEvent('input', { bubbles: true, inputType: tipo, ...init })
    if (dataTransfer) Object.defineProperty(evento, 'dataTransfer', { value: dataTransfer })
    el.dispatchEvent(evento)
    await nextTick()
    expect(el.value).toBe('15,50')
    expect(modelo()).toBe(15.5)
  })

  it('autocompletado sin inputType', async () => {
    const { wrapper, el, modelo } = montar()
    await wrapper.find('input').setValue('15.50')
    expect(el.value).toBe('15,50')
    expect(modelo()).toBe(15.5)
  })

  it.each(['1.5000', '-500'])('rechaza %s', async (texto) => {
    const { el, emitidos } = montar({ modelValue: 7 })
    el.setSelectionRange(0, 1)
    await pegar(el, texto)
    expect(el.value).toBe('7')
    expect(emitidos).toEqual([])
    expect(seleccion(el)).toEqual([0, 1])
  })

  it('rechaza un pegado que deja dos comas', async () => {
    const { el, emitidos } = montar({ modelValue: 3.5 })
    el.setSelectionRange(0, 0)
    await pegar(el, '12,5')
    expect(el.value).toBe('3,50')
    expect(emitidos).toEqual([])
  })

  it('pegar y soltar disparan @input una vez', async () => {
    const onInput = vi.fn((e) => e.target.value)
    const { el } = montar({}, { onInput })
    await pegar(el, '1500')
    expect(onInput).toHaveBeenCalledTimes(1)
    expect(onInput.mock.results[0].value).toBe('1.500')
    await insertar(el, '00', 'insertFromDrop')
    expect(onInput).toHaveBeenCalledTimes(2)
  })

  it('pegar dispara @change una sola vez al salir del campo', async () => {
    const onChange = vi.fn()
    const { el } = montar({}, { onChange })
    await pegar(el, '99')
    el.dispatchEvent(new Event('blur'))
    el.dispatchEvent(new Event('blur'))
    expect(onChange).toHaveBeenCalledTimes(1)
    await pegar(el, '1')
    el.dispatchEvent(new Event('change'))
    el.dispatchEvent(new Event('blur'))
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('un pegado rechazado no dispara @input, y readonly no se modifica', async () => {
    const onInput = vi.fn()
    const a = montar({}, { onInput })
    await pegar(a.el, '-500')
    expect(onInput).not.toHaveBeenCalled()
    const b = montar({ modelValue: 5 }, { readonly: true })
    await pegar(b.el, '9')
    expect(b.el.value).toBe('5')
  })
})

describe('edición (5, 6, 13, 14)', () => {
  it('a un valor externo entero se le pueden agregar dígitos', async () => {
    const { el, modelo } = montar({ modelValue: 150 })
    el.setSelectionRange(el.value.length, el.value.length)
    await tipear(el, '0')
    expect(el.value).toBe('1.500')
    expect(modelo()).toBe(1500)
  })

  it('backspace sobre el punto de miles borra el dígito anterior', async () => {
    const { el, modelo } = montar({ modelValue: 1234 })
    el.setSelectionRange(2, 2)
    await borrar(el)
    expect(el.value).toBe('234')
    expect(modelo()).toBe(234)
    expect(seleccion(el)).toEqual([0, 0])
  })

  it('delete sobre el punto de miles borra el dígito siguiente', async () => {
    const { el, modelo } = montar({ modelValue: 1234 })
    el.setSelectionRange(1, 1)
    await borrar(el, true)
    expect(el.value).toBe('134')
    expect(modelo()).toBe(134)
    expect(seleccion(el)).toEqual([1, 1])
  })

  it('una letra sobre una selección no borra ni mueve la selección', async () => {
    const { el, emitidos } = montar({ modelValue: 1234 })
    el.setSelectionRange(0, 5)
    await insertar(el, 'a')
    expect(el.value).toBe('1.234')
    expect(seleccion(el)).toEqual([0, 5])
    expect(emitidos).toEqual([])
  })

  it('un rechazo por maxEnteros con selección conserva la selección', async () => {
    const { el } = montar({ modelValue: 123, maxEnteros: 3 })
    el.setSelectionRange(1, 2)
    await insertar(el, '45')
    expect(el.value).toBe('123')
    expect(seleccion(el)).toEqual([1, 2])
  })

  it('un separador que truncaría decimales se rechaza sin mover el cursor', async () => {
    const { el } = montar({ modelValue: 1500 })
    el.setSelectionRange(1, 1)
    await tipear(el, ',')
    expect(el.value).toBe('1.500')
    expect(seleccion(el)).toEqual([1, 1])
  })

  it('un cero a la izquierda no corre el cursor', async () => {
    const { el } = montar({ modelValue: 5 })
    el.setSelectionRange(0, 0)
    await tipear(el, '0')
    expect(seleccion(el)).toEqual([0, 0])
  })

  it('reemplazar una selección deja el cursor detrás de lo escrito', async () => {
    const { el } = montar({ modelValue: 123456 })
    el.setSelectionRange(1, 5)
    await tipear(el, '9')
    expect(el.value).toBe('1.956')
    expect(seleccion(el)).toEqual([3, 3])
  })
})

describe('valores externos (7, 8, 9)', () => {
  it.each([
    [-5, null, ''], [1.239, 1.24, '1,24'], [1e-7, 0, '0'], [1e21, null, ''],
    ['', null, ''], ['1234.5', 1234.5, '1.234,50'], ['abc', null, ''], [NaN, null, ''],
  ])('modelValue %s se emite como %s', async (entrada, emitido, visible) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { el, emitidos } = montar({ modelValue: entrada })
    await nextTick()
    expect(emitidos).toEqual([emitido])
    expect(el.value).toBe(visible)
  })

  it.each([null, 0, 12.5])('modelValue válido %s no emite', async (valor) => {
    const { emitidos } = montar({ modelValue: valor })
    await nextTick()
    expect(emitidos).toEqual([])
  })

  it('no entra en bucle si el padre devuelve strings', async () => {
    const emitidos = []
    const Padre = {
      setup() {
        const m = ref('12.345')
        return () => h(GbMoneyInput, {
          modelValue: m.value,
          'onUpdate:modelValue': (v) => { emitidos.push(v); m.value = String(v) },
        })
      },
    }
    montados.push(mount(Padre))
    await nextTick()
    await nextTick()
    expect(emitidos.length).toBeLessThanOrEqual(2)
  })

  it('limita la magnitud', async () => {
    const { el, modelo } = montar()
    await tipear(el, '9'.repeat(20))
    expect(modelo()).toBe(9999999999999)
    await pegar(el, '9'.repeat(400))
    expect(modelo()).toBe(9999999999999)
  })

  it('con maxEnteros excedido se puede borrar pero no agregar', async () => {
    const { el, modelo } = montar({ modelValue: 12345, maxEnteros: 3 })
    el.setSelectionRange(el.value.length, el.value.length)
    await tipear(el, '6')
    expect(el.value).toBe('12.345')
    await borrar(el)
    expect(modelo()).toBe(1234)
  })
})

describe('atributos y accesibilidad (11, 12)', () => {
  it('atributos y eventos llegan al input; class y style al contenedor', async () => {
    const eventos = { onBlur: vi.fn(), onChange: vi.fn(), onFocus: vi.fn(), onKeyup: vi.fn() }
    const { wrapper, el } = montar({}, {
      required: true, name: 'monto', 'data-x': '1', 'aria-invalid': 'true',
      class: 'mi-clase', style: 'width: 10px', ...eventos,
    })
    expect(el.required).toBe(true)
    expect(el.name).toBe('monto')
    expect(el.dataset.x).toBe('1')
    expect(el.getAttribute('aria-invalid')).toBe('true')
    expect(el.classList.contains('mi-clase')).toBe(false)
    expect(wrapper.element.classList.contains('mi-clase')).toBe(true)
    expect(wrapper.element.getAttribute('style')).toContain('width: 10px')
    expect(wrapper.element.hasAttribute('name')).toBe(false)
    for (const tipo of ['focus', 'change', 'keyup', 'blur']) el.dispatchEvent(new Event(tipo))
    for (const espia of Object.values(eventos)) {
      expect(espia).toHaveBeenCalledTimes(1)
      expect(espia.mock.calls[0][0].target).toBe(el)
    }
  })

  it('keyup.enter llega al input', async () => {
    const onKeyupEnter = vi.fn()
    const { wrapper } = montar({}, { onKeyup: (e) => e.key === 'Enter' && onKeyupEnter(e.target.tagName) })
    await wrapper.find('input').trigger('keyup', { key: 'Enter' })
    expect(onKeyupEnter).toHaveBeenCalledWith('INPUT')
  })

  it('aria-label por defecto sólo sin <label>', async () => {
    const sin = montar()
    expect(sin.el.getAttribute('aria-label')).toBe('Monto')
    const contenedor = document.createElement('div')
    contenedor.innerHTML = '<label for="precio">Precio</label><div></div>'
    document.body.appendChild(contenedor)
    const w = mount(GbMoneyInput, { attachTo: contenedor.lastChild, props: { id: 'precio' } })
    montados.push(w)
    await nextTick()
    expect(w.find('input').element.hasAttribute('aria-label')).toBe(false)
    const explicito = montar({ ariaLabel: 'Total' })
    expect(explicito.el.getAttribute('aria-label')).toBe('Total')
  })

  it('sin id="" y con el prefijo como descripción', () => {
    const { wrapper, el } = montar({}, { 'aria-describedby': 'ayuda' })
    expect(el.hasAttribute('id')).toBe(false)
    const prefijo = wrapper.find('.gb-money-input__prefijo')
    expect(prefijo.attributes('aria-hidden')).toBeUndefined()
    expect(el.getAttribute('aria-describedby')).toBe(`${prefijo.attributes('id')} ayuda`)
  })

  it('focus() expuesto', () => {
    const { wrapper, el } = montar()
    wrapper.vm.focus()
    expect(document.activeElement).toBe(el)
  })
})

describe('localización', () => {
  it('es-AR por defecto', async () => {
    const { el } = montar({ modelValue: 1234567.5 })
    expect(el.value).toBe('1.234.567,50')
  })

  it('en-US: formato, tipeo, separador convertido y pegado', async () => {
    const { el, modelo } = montar({ locale: 'en-US', modelValue: 1234567.5 })
    expect(el.value).toBe('1,234,567.50')
    el.setSelectionRange(0, el.value.length)
    await tipear(el, '1,500')
    expect(el.value).toBe('1,500')
    expect(modelo()).toBe(1500)
    await tipear(el, '.25')
    expect(modelo()).toBe(1500.25)
    el.setSelectionRange(0, el.value.length)
    await pegar(el, '1,234.56')
    expect(modelo()).toBe(1234.56)
    el.setSelectionRange(0, el.value.length)
    await tipear(el, '15,5')
    expect(el.value).toBe('15.5')
    el.setSelectionRange(0, el.value.length)
    await tipear(el, '1.500')
    expect(el.value).toBe('1.50')
  })

  it('en-US: backspace sobre la coma de miles y soltar', async () => {
    const { el, modelo } = montar({ locale: 'en-US', modelValue: 1234 })
    el.setSelectionRange(2, 2)
    await borrar(el)
    expect(modelo()).toBe(234)
    el.setSelectionRange(0, el.value.length)
    await insertar(el, '2,500.75', 'insertFromDrop')
    expect(modelo()).toBe(2500.75)
  })

  it('fr-FR: miles con espacio', async () => {
    const { el, modelo } = montar({ locale: 'fr-FR' })
    await tipear(el, '1234.5')
    expect(el.value).toMatch(/^1\s234,5$/)
    expect(modelo()).toBe(1234.5)
    el.setSelectionRange(2, 2)
    await borrar(el)
    expect(modelo()).toBe(234.5)
    el.setSelectionRange(0, el.value.length)
    await pegar(el, '12 345,67')
    expect(modelo()).toBe(12345.67)
  })

  it('sin decimales', async () => {
    const { el, modelo } = montar({ locale: 'es-CL', decimales: 0 })
    await tipear(el, '1.500')
    expect(el.value).toBe('1.500')
    await tipear(el, ',')
    expect(el.value).toBe('1.500')
    expect(modelo()).toBe(1500)
  })

  it('cambiar locale y decimales en caliente', async () => {
    const { wrapper, el, modelo } = montar({ modelValue: 1234.56 })
    await wrapper.setProps({ locale: 'en-US' })
    expect(el.value).toBe('1,234.56')
    await wrapper.setProps({ decimales: 0 })
    await nextTick()
    expect(el.value).toBe('1,235')
    expect(modelo()).toBe(1235)
  })

  it('un locale inválido se registra y usa es-AR', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { el } = montar({ locale: '!!', modelValue: 1500.5 })
    expect(el.value).toBe('1.500,50')
    expect(error).toHaveBeenCalled()
  })
})
