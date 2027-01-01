import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import GbCanvasRecorder from '../src/components/GbCanvasRecorder.vue'

const json = (data, status = 200) => new Response(JSON.stringify(data), { status })
let pedidos
let trabajo
let wrapper

beforeEach(() => {
  pedidos = []
  trabajo = { id: 'a1', estado: 'lista', progreso: 1, nombre: 'a.mp4', formato: 'mp4', ancho: 2, alto: 2, duracion: 1 }
  vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    const metodo = init.method ?? 'GET'
    pedidos.push({ metodo, url, init })
    if (metodo === 'POST') return json({ data: { id: 'a1', estado: 'en_cola', progreso: 0 } }, 202)
    if (metodo === 'DELETE') return json({ data: { id: 'a1' } })
    if (url.endsWith('/archivo')) return new Response('video')
    return json({ data: trabajo })
  }))
  URL.createObjectURL = vi.fn(() => 'blob:video')
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  wrapper.unmount()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const montar = (props) => {
  wrapper = mount(GbCanvasRecorder, { props: { path: 'a.html', apiBase: '/api', duracion: 1, ...props } })
  return wrapper
}
const cargar = () => wrapper.find('iframe').trigger('load')
// El progreso se consulta cada 500 ms.
const terminar = () => vi.waitFor(() => expect(wrapper.emitted('lista') ?? wrapper.emitted('error')).toBeTruthy(), 3000)
const creaciones = () => pedidos.filter((p) => p.metodo === 'POST')
const cuerpo = () => JSON.parse(creaciones().at(-1).init.body)

describe('GbCanvasRecorder', () => {
  test('graba al cargar, descarga y reproduce sin sonido', async () => {
    montar()
    expect(creaciones()).toHaveLength(0)
    await cargar()
    await terminar()
    await flushPromises()
    expect(cuerpo().modo).toBe('cuadros')
    expect(wrapper.emitted('descargada')).toHaveLength(1)
    const video = wrapper.find('video').element
    expect(video.muted).toBe(true)
    expect(video.autoplay).toBe(true)
  })

  test('en modo captura el video no queda mudo ni arranca solo', async () => {
    montar({ modo: 'captura' })
    await cargar()
    await terminar()
    await flushPromises()
    expect(cuerpo().modo).toBe('captura')
    const video = wrapper.find('video').element
    expect(video.muted).toBe(false)
    expect(video.autoplay).toBe(false)
    await wrapper.setProps({ modo: 'cuadros' })
    expect(wrapper.find('video').element.muted).toBe(false)
  })

  test('autoGrabar false espera el botón y no descarga si autoDescargar es false', async () => {
    montar({ autoGrabar: false, autoDescargar: false })
    await cargar()
    expect(creaciones()).toHaveLength(0)
    await wrapper.find('button').trigger('click')
    await terminar()
    expect(creaciones()).toHaveLength(1)
    expect(wrapper.emitted('descargada')).toBeUndefined()
  })

  test.each([
    ['path con urlVista fija', { urlVista: '/vista' }, { path: 'b.html' }],
    ['apiBase con urlVista fija', { urlVista: '/vista' }, { apiBase: '/otra' }],
    ['apiBase', {}, { apiBase: '/otra' }],
  ])('al cambiar %s recarga la vista previa y usa los valores nuevos', async (_nombre, inicial, cambio) => {
    montar({ ...inicial, autoGrabar: false })
    await cargar()
    const anterior = wrapper.find('iframe').element
    await wrapper.setProps(cambio)
    expect(wrapper.find('iframe').element).not.toBe(anterior)
    expect(wrapper.find('button').element.disabled).toBe(true)
    await cargar()
    expect(wrapper.find('button').element.disabled).toBe(false)
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(creaciones()[0].url).toBe(`${cambio.apiBase ?? '/api'}/grabaciones`)
    expect(cuerpo().path).toBe(cambio.path ?? 'a.html')
  })

  test('muestra el error y lo emite', async () => {
    trabajo = { id: 'a1', estado: 'error', progreso: 0, error: { codigo: 'ANIMACION_NAVEGO', mensaje: 'navegó' } }
    montar()
    await cargar()
    await terminar()
    await flushPromises()
    expect(wrapper.find('[role="status"]').text()).toBe('navegó')
    expect(wrapper.emitted('error')[0][0].codigo).toBe('ANIMACION_NAVEGO')
  })

  test('cancelar borra en el servidor y lo informa', async () => {
    trabajo = { id: 'a1', estado: 'grabando', progreso: 0.5 }
    montar()
    await cargar()
    await flushPromises()
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(wrapper.emitted('cancelada')).toHaveLength(1)
    expect(wrapper.find('[role="status"]').text()).toBe('Grabación cancelada')
    expect(pedidos.filter((p) => p.metodo === 'DELETE')).toHaveLength(1)
  })

  test('al desmontar se quita el oyente de pagehide', async () => {
    const quitar = vi.spyOn(window, 'removeEventListener')
    const agregar = vi.spyOn(window, 'addEventListener')
    trabajo = { id: 'a1', estado: 'grabando', progreso: 0.5 }
    montar()
    await cargar()
    await flushPromises()
    const oyente = agregar.mock.calls.find(([tipo]) => tipo === 'pagehide')[1]
    quitar.mockClear()
    wrapper.unmount()
    expect(quitar).toHaveBeenCalledWith('pagehide', oyente)
  })
})
