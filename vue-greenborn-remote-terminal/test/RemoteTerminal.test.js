// @vitest-environment jsdom
// xterm real (parser, modos, paste); solo FitAddon se simula porque jsdom no mide.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

const fake = vi.hoisted(() => ({ cols: 100, rows: 30, term: null }))
vi.mock('@xterm/addon-fit', () => ({
  FitAddon: class {
    activate(term) { fake.term = term }
    dispose() {}
    fit() { fake.term.resize(fake.cols, fake.rows) }
  },
}))

let RemoteTerminal
let wrapper

beforeAll(async () => {
  window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class { observe() {} disconnect() {} }
  HTMLCanvasElement.prototype.getContext = () => null
  RemoteTerminal = (await import('../src/components/RemoteTerminal.vue')).default
})

const size = { w: 800, h: 380 }
beforeEach(() => {
  Object.assign(fake, { cols: 100, rows: 30 })
  Object.assign(size, { w: 800, h: 380 })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => size.w })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => size.h })
  vi.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => {
  wrapper.unmount()
  vi.restoreAllMocks()
  delete navigator.clipboard
})

// Espera a que xterm procese su cola de escritura.
const flush = () => new Promise((r) => fake.term.write('', r))
async function montar(props) {
  wrapper = mount(RemoteTerminal, { props, attachTo: document.body })
  await nextTick()
  await flush()
  return wrapper.vm
}
const inputs = () => (wrapper.emitted('input') || []).map((a) => a[0])
const resizes = () => wrapper.emitted('resize') || []
const screen = () => {
  const b = fake.term.buffer.active
  return Array.from({ length: b.length }, (_, i) => b.getLine(i).translateToString(true)).join('\n').trimEnd()
}
const setClipboard = (value) => Object.defineProperty(navigator, 'clipboard', { configurable: true, value })
const boton = (texto) => wrapper.findAll('button').find((b) => b.text() === texto)

describe('pegar (1, 24)', () => {
  it('emite input una sola vez, con saltos normalizados', async () => {
    const vm = await montar()
    setClipboard({ readText: async () => 'a\nb' })
    await vm.paste()
    expect(inputs()).toEqual(['a\rb'])
  })
  it('respeta bracketed paste', async () => {
    const vm = await montar()
    vm.write('\x1b[?2004h')
    await flush()
    setClipboard({ readText: async () => 'hola' })
    await vm.paste()
    expect(inputs()).toEqual(['\x1b[200~hola\x1b[201~'])
  })
  it('avisa si no puede leer el portapapeles', async () => {
    const vm = await montar()
    document.execCommand = vi.fn(() => false)
    await vm.paste()
    await nextTick()
    expect(inputs()).toEqual([])
    expect(wrapper.find('.rt-aviso').exists()).toBe(true)
    expect(console.log).toHaveBeenCalled()
  })
})

describe('copiar (2)', () => {
  it('usa execCommand sin navigator.clipboard y cierra el menú', async () => {
    const vm = await montar()
    vm.write('texto')
    await flush()
    fake.term.selectAll()
    let copiado
    document.execCommand = vi.fn(() => { copiado = document.activeElement.value; return true })
    await wrapper.find('.rt-wrapper').trigger('contextmenu')
    await wrapper.find('.rt-ctx-btn').trigger('click')
    expect(copiado).toContain('texto')
    expect(wrapper.find('.rt-ctx-menu').exists()).toBe(false)
    expect(wrapper.findAll('textarea.xterm-helper-textarea, textarea').length).toBe(1)
  })
  it('registra el fallo sin lanzar', async () => {
    const vm = await montar()
    vm.write('texto')
    await flush()
    fake.term.selectAll()
    setClipboard({ writeText: async () => { throw new Error('denegado') } })
    document.execCommand = vi.fn(() => false)
    await wrapper.find('.rt-wrapper').trigger('contextmenu')
    await expect(vm.copySelection()).resolves.toBeUndefined()
    expect(console.log).toHaveBeenCalledWith('[RemoteTerminal] Error al copiar: execCommand devolvió false')
  })
})

describe('convertEol (4)', () => {
  it('es true por defecto y reactiva', async () => {
    await montar()
    expect(fake.term.options.convertEol).toBe(true)
    await wrapper.setProps({ convertEol: false })
    expect(fake.term.options.convertEol).toBe(false)
  })
})

describe('terminalId, clear y reset (5)', () => {
  it('limpia al cambiar de id antes de lo que se escribe después, incluso con escrituras pendientes', async () => {
    const vm = await montar({ terminalId: 'a' })
    vm.write('viejo')
    await wrapper.setProps({ terminalId: 'b' })
    vm.write('nuevo')
    await flush()
    expect(screen()).toBe('nuevo')
  })
  it('no limpia la primera asignación ni al volver al mismo id', async () => {
    const vm = await montar()
    vm.write('bienvenida')
    await wrapper.setProps({ terminalId: 'a' })
    await wrapper.setProps({ terminalId: null })
    await wrapper.setProps({ terminalId: 'a' })
    await flush()
    expect(screen()).toBe('bienvenida')
  })
  it('reset() y clear() respetan el orden de escritura', async () => {
    const vm = await montar()
    vm.write('uno')
    vm.reset()
    vm.write('dos\r\ntres')
    vm.clear()
    await flush()
    await flush()
    expect(screen()).toBe('tres')
  })
})

describe('resize (6, 7)', () => {
  it('no repite en automático y fitTerminal() siempre emite una vez', async () => {
    const vm = await montar()
    expect(resizes()).toHaveLength(1)
    await wrapper.setProps({ fontSize: 14 })
    expect(resizes()).toHaveLength(1)
    vm.fitTerminal()
    vm.fitTerminal()
    expect(resizes()).toHaveLength(3)
    fake.cols = 90
    await wrapper.setProps({ fontSize: 15 })
    expect(resizes()).toHaveLength(4)
    expect(resizes()[3][0]).toEqual({ cols: 90, rows: 30 })
    fake.cols = 80
    vm.fitTerminal()
    expect(resizes()).toHaveLength(5)
  })
  it('vuelve a informar el tamaño al cambiar de terminalId', async () => {
    await montar({ terminalId: 'a' })
    const antes = resizes().length
    await wrapper.setProps({ terminalId: 'b' })
    await nextTick()
    expect(resizes()).toHaveLength(antes + 1)
  })
  it('no ajusta ni emite con el contenedor sin tamaño', async () => {
    size.h = 0
    const vm = await montar()
    vm.fitTerminal()
    expect(resizes()).toHaveLength(0)
    expect(fake.term.cols).toBe(80)
  })
})

describe('flechas (8)', () => {
  it('respeta el modo aplicación', async () => {
    const vm = await montar()
    await boton('↑').trigger('click')
    vm.write('\x1b[?1h')
    await flush()
    await boton('↑').trigger('click')
    await boton('↓').trigger('click')
    expect(inputs()).toEqual(['\x1b[A', '\x1bOA', '\x1bOB'])
  })
})

describe('write binario (11)', () => {
  it('acepta Uint8Array con UTF-8', async () => {
    const vm = await montar()
    const bytes = new TextEncoder().encode('ñandú')
    const spy = vi.spyOn(fake.term, 'write')
    vm.write(bytes)
    expect(spy).toHaveBeenCalledWith(bytes)
    await flush()
    expect(screen()).toBe('ñandú')
  })
})

describe('writeHistory (13)', () => {
  const consultas = '\x1b[c\x1b[>c\x1b[6n\x1b[5n\x1b[?2004$p\x1bP$qm\x1b\\'
  it('no emite respuestas automáticas; write() sí', async () => {
    const vm = await montar()
    vm.writeHistory('viejo' + consultas)
    await flush()
    await flush()
    expect(inputs()).toEqual([])
    expect(screen()).toContain('viejo')
    vm.write('\x1b[5n')
    await flush()
    expect(inputs()).toEqual(['\x1b[0n'])
  })
  it('no descarta lo que escribe el usuario mientras se procesa', async () => {
    const vm = await montar()
    fake.term.write('', () => {})
    vm.writeHistory('x')
    fake.term.write('', () => fake.term.input('ls\r'))
    vm.writeHistory('y')
    await flush()
    expect(inputs()).toEqual(['ls\r'])
  })
})

describe('menú contextual (21, 22)', () => {
  it('se ubica dentro del wrapper y quita el listener de click al cerrar', async () => {
    await montar()
    const quitar = vi.spyOn(document, 'removeEventListener')
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 120 })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 40 })
    await wrapper.find('.rt-container').trigger('contextmenu', { clientX: 5000, clientY: 5000 })
    await nextTick()
    const menu = wrapper.find('.rt-ctx-menu').element
    expect([menu.style.left, menu.style.top]).toEqual(['680px', '340px'])
    await new Promise((r) => setTimeout(r, 5))
    document.body.click()
    await nextTick()
    expect(wrapper.find('.rt-ctx-menu').exists()).toBe(false)
    expect(quitar).toHaveBeenCalledWith('click', expect.any(Function))
  })
})
