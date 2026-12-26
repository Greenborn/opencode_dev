import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { crearTiendaVue } from '../src/core/plugin.js'
import { ErrorApi } from '../src/core/errores.js'
import { useCarritoStore } from '../src/stores/carrito.js'
import { useCheckoutStore } from '../src/stores/checkout.js'
import { leerAcceso, navegacion } from '../src/componentes/compra/acceso.js'
import CarritoVista from '../src/tienda/vistas/CarritoVista.vue'
import CheckoutVista from '../src/tienda/vistas/CheckoutVista.vue'
import PedidoVista from '../src/tienda/vistas/PedidoVista.vue'
import MiniCarrito from '../src/componentes/compra/MiniCarrito.vue'
import { configPrueba, ssoFalso } from './util.js'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  localStorage.setItem('tienda_carrito_token', 'tok-carrito')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

async function montar(componente, { ruta = '/', http, config } = {}) {
  const vacia = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      ['inicio', '/'], ['productos', '/productos'], ['producto', '/producto/:slug'], ['ingresar', '/ingresar'],
      ['carrito', '/carrito'], ['checkout', '/checkout'], ['pedido', '/pedido/:codigo'],
    ].map(([name, path]) => ({ name, path, component: vacia })),
  })
  router.push(ruta)
  await router.isReady()
  const pinia = createPinia()
  const w = mount(componente, {
    attachTo: document.body,
    global: { plugins: [pinia, router, crearTiendaVue({ http, sso: ssoFalso(), config })] },
  })
  await flushPromises()
  return { w, router, pinia }
}

const config = (cambios) => configPrueba({
  envios: { zona: false, retiro: false, convenir: false },
  facturacion: { solicitar: 'nunca', exigirDocumentoDesdeCent: 0 },
  medios_pago: [{ codigo: 'mp', proveedor: 'mercado_pago', nombre: 'Mercado Pago', ajuste_bp: 0, texto_cuotas: null }],
  ...cambios,
})

const item = {
  id: 7, variante_id: 3, nombre: '<img src=x>', slug: 'r', cantidad: 1, cantidad_minima: 1, cantidad_maxima: null, multiplo: 1,
  disponible: true, imagen_id: null, precio_unitario_cent: 1000, total_cent: 1000,
}
const totales = { subtotal_cent: 1000, total_cent: 1000, envio_cent: 0 }
const carritoApi = { items: [item], unidades: 1, totales, avisos: [], cupon_codigo: null }
const cotizacion = (total) => ({ ...totales, total_cent: total, lineas: [], avisos: [], envio: null, medio_pago: { codigo: 'mp' } })

function httpCompra(checkout) {
  return {
    get: vi.fn(async () => carritoApi),
    post: vi.fn(async (ruta, cuerpo, opciones) => (ruta === '/checkout/cotizar' ? cotizacion(1000) : checkout(cuerpo, opciones))),
  }
}

async function hastaRevision(w) {
  await w.find('input[name="email"]').setValue('a@b.com')
  await w.find('input[name="nombre"]').setValue('Ana')
  await w.find('form').trigger('submit')
  await flushPromises()
  await w.find('input[type="radio"]').trigger('change')
  await flushPromises()
  await w.find('form').trigger('submit')
  await flushPromises()
}

const confirmado = { pedido: { codigo: 'P1' }, token: 'secreto', pago: { url_pago: 'https://mp.test/pagar' }, whatsapp_url: null }

describe('checkout', () => {
  it('ante TOTAL_CAMBIO muestra el total nuevo y usa otra clave; guarda el token antes de ir a pagar', async () => {
    const envios = []
    const http = httpCompra(async (cuerpo, opciones) => {
      envios.push({ cuerpo, cabeceras: opciones.cabeceras })
      if (envios.length === 1) throw new ErrorApi('TOTAL_CAMBIO', 'cambió', { http: 409, datos: cotizacion(1500) })
      return confirmado
    })
    const tokenAlRedirigir = []
    const ir = vi.spyOn(navegacion, 'ir').mockImplementation(() => tokenAlRedirigir.push(leerAcceso('P1')))
    const { w, router } = await montar(CheckoutVista, { ruta: '/checkout', http, config: config() })
    await hastaRevision(w)
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('El total cambió')
    expect(w.find('[data-total]').text()).toContain('15,00')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(envios[0].cuerpo).toEqual({ comprador: { email: 'a@b.com', nombre: 'Ana' }, medio_pago_codigo: 'mp', total_esperado_cent: 1000 })
    expect(envios[1].cuerpo.total_esperado_cent).toBe(1500)
    expect(envios[0].cabeceras['X-Carrito-Token']).toBe('tok-carrito')
    expect(envios[1].cabeceras['Idempotency-Key']).not.toBe(envios[0].cabeceras['Idempotency-Key'])
    expect(router.currentRoute.value.fullPath).toBe('/pedido/P1#t=secreto')
    expect(ir).toHaveBeenCalledWith('https://mp.test/pagar')
    expect(tokenAlRedirigir).toEqual(['secreto'])
  })

  it('reintenta con la misma clave tras un corte y detalla SIN_STOCK y CUPON_INVALIDO', async () => {
    const claves = []
    const fallos = [
      new ErrorApi('SIN_CONEXION', 'sin red'),
      new ErrorApi('SIN_STOCK', 'No hay stock suficiente', { http: 409, errores: [{ variante_id: 3, pedido: 1 }] }),
      new ErrorApi('CUPON_INVALIDO', 'Cupón vencido', { http: 409 }),
    ]
    const http = httpCompra(async (_cuerpo, opciones) => {
      claves.push(opciones.cabeceras['Idempotency-Key'])
      throw fallos.shift()
    })
    const { w } = await montar(CheckoutVista, { ruta: '/checkout', http, config: config() })
    await hastaRevision(w)
    for (const texto of ['sin red', '<img src=x> (pediste 1)', 'Cupón vencido']) {
      await w.find('form').trigger('submit')
      await flushPromises()
      expect(w.text()).toContain(texto)
    }
    expect(new Set(claves).size).toBe(1)
    expect(w.find('[data-quitar-cupon]').exists()).toBe(true)
    expect(w.find('img[src="x"]').exists()).toBe(false)
  })

  it('exige entrega elegida y no guarda datos fiscales en el borrador', async () => {
    const opcion = { metodo_codigo: 'ret', metodo_nombre: 'Retiro', tipo: 'retiro', costo_cent: 0 }
    const http = { get: async () => carritoApi, post: vi.fn(async (ruta) => (ruta === '/envios/cotizar' ? [opcion] : cotizacion(1000))) }
    const { w, pinia } = await montar(CheckoutVista, {
      http,
      config: config({ envios: { zona: false, retiro: true, convenir: false }, facturacion: { solicitar: 'siempre', exigirDocumentoDesdeCent: 0 } }),
    })
    await w.find('input[name="email"]').setValue('a@b.com')
    await w.find('input[name="nombre"]').setValue('Ana')
    await w.find('form').trigger('submit')
    await flushPromises()
    await w.find('form').trigger('submit')
    expect(w.text()).toContain('elegí una forma de entrega')
    await w.find('.tienda-cotizador input').setValue('7600')
    await w.find('.tienda-cotizador button').trigger('click')
    await flushPromises()
    await w.find('input[type="radio"]').trigger('change')
    await w.find('form').trigger('submit')
    await flushPromises()
    await w.find('input[name="numero_documento"]').setValue('30111222')
    await flushPromises()
    expect(useCheckoutStore(pinia).facturacion.numero_documento).toBe('30111222')
    expect(sessionStorage.getItem('tienda_checkout_borrador')).not.toMatch(/30111222|documento|razon/)
  })
})

describe('carrito', () => {
  it('muestra ítems como texto, quita y aplica cupón', async () => {
    const http = {
      get: async () => carritoApi,
      delete: vi.fn(async () => carritoApi),
      put: vi.fn(async () => { throw new ErrorApi('CUPON_INVALIDO', 'El cupón no existe', { http: 409 }) }),
    }
    const { w } = await montar(CarritoVista, { http, config: config() })
    expect(w.text()).toContain('<img src=x>')
    await w.find('[data-quitar]').trigger('click')
    expect(http.delete.mock.calls[0][0]).toBe('/carrito/items/7')
    await w.find('#cupon').setValue('NADA')
    await w.find('[data-cupon]').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('El cupón no existe')
  })

  it('el mini carrito toma el foco y cierra con Escape', async () => {
    const { w, pinia } = await montar(MiniCarrito, { http: {}, config: config() })
    const carrito = useCarritoStore(pinia)
    carrito.abierto = true
    await flushPromises()
    expect(document.activeElement.getAttribute('aria-label')).toBe('Cerrar')
    await w.find('aside').trigger('keydown', { key: 'Escape' })
    expect(carrito.abierto).toBe(false)
    w.unmount()
  })
})

const pedido = (cambios) => ({
  codigo: 'P1', estado: 'pendiente_pago', estado_pago: 'pendiente', creado_en: '2026-01-01T00:00:00.000Z', ...totales,
  items: [{ nombre: 'Remera', cantidad: 1, total_cent: 1000 }], entrega: null, eventos: [], medio_pago_nombre: 'MP',
  medio_pago: { proveedor: 'mercado_pago', instrucciones_md: null }, ...cambios,
})

describe('pedido', () => {
  it('usa el token del fragmento, lo recuerda sin fragmento y reintenta el pago', async () => {
    const http = { get: vi.fn(async () => pedido()), post: vi.fn(async () => ({ url_pago: 'https://mp.test/otra' })) }
    const ir = vi.spyOn(navegacion, 'ir').mockImplementation(() => {})
    await montar(PedidoVista, { ruta: '/pedido/P1#t=abc', http, config: config() })
    const { w } = await montar(PedidoVista, { ruta: '/pedido/P1?status=approved', http, config: config() })
    expect(http.get.mock.calls[1]).toEqual(['/pedidos/P1', { cabeceras: { 'X-Pedido-Token': 'abc' } }])
    await w.find('[data-pagar]').trigger('click')
    await flushPromises()
    expect(http.post.mock.calls[0][2].cabeceras['Idempotency-Key']).toHaveLength(32)
    expect(ir).toHaveBeenCalledWith('https://mp.test/otra')
  })

  it('envía el comprobante y arma el WhatsApp sin datos personales', async () => {
    let actual = pedido({ medio_pago: { proveedor: 'manual', instrucciones_md: 'CBU 123' } })
    const http = { get: vi.fn(async () => actual), post: vi.fn(async () => ({ estado_pago: 'informado' })) }
    const { w } = await montar(PedidoVista, { ruta: '/pedido/P1#t=abc', http, config: config() })
    const archivo = new File(['x'], 'c.png', { type: 'image/png' })
    Object.defineProperty(w.find('input[type="file"]').element, 'files', { value: [archivo] })
    await w.find('input[type="file"]').trigger('change')
    await w.find('[data-comprobante]').trigger('submit')
    await flushPromises()
    expect(http.post).toHaveBeenCalledWith('/pedidos/P1/comprobante', archivo,
      { cabeceras: { 'X-Pedido-Token': 'abc', 'Content-Type': 'image/png' } })

    actual = pedido({ estado: 'a_confirmar', email: 'a@b.com', medio_pago: { proveedor: 'whatsapp', instrucciones_md: null } })
    const marca = { nombre: 'Prueba', contacto: { whatsapp: '5491100000000' } }
    const otra = await montar(PedidoVista, { ruta: '/pedido/P1', http, config: config({ marca }) })
    const href = decodeURIComponent(otra.w.find('[data-whatsapp]').attributes('href'))
    expect(href).toContain('pedido P1')
    expect(href).not.toContain('a@b.com')
  })
})

describe('cambio de medio de pago', () => {
  it('muestra el nuevo total y aplica solo al confirmar', async () => {
    const medios = [
      { codigo: 'mp', proveedor: 'mercado_pago', nombre: 'Mercado Pago', ajuste_bp: 0, texto_cuotas: null },
      { codigo: 'transferencia', proveedor: 'manual', nombre: 'Transferencia', ajuste_bp: -1000, texto_cuotas: null },
    ]
    const pedido = {
      codigo: 'P1', estado: 'pendiente_pago', estado_pago: 'pendiente', puede_cambiar_medio: true, medio_pago: medios[0],
      items: [], eventos: [], entrega: null, creado_en: '2027-01-01T10:00:00.000Z', reserva_vence_en: null, ...totales,
    }
    const nuevo = { ...pedido, medio_pago: medios[1], medio_pago_nombre: 'Transferencia', total_cent: 900 }
    const http = {
      get: vi.fn(async () => pedido),
      post: vi.fn(async (ruta) => (ruta.endsWith('/cotizar') ? { total_cent: 900, total_actual_cent: 1000 } : { pedido: nuevo })),
    }
    const { w } = await montar(PedidoVista, { ruta: '/pedido/P1', http, config: config({ medios_pago: medios }) })
    await w.find('[data-cambiar-medio]').trigger('click')
    expect(w.findAll('input[type="radio"]')).toHaveLength(1)
    await w.find('input[type="radio"]').trigger('change')
    await flushPromises()
    expect(w.find('[data-nuevo-total]').text()).toContain('9,00')
    expect(http.post).toHaveBeenCalledTimes(1)
    await w.find('[data-confirmar-medio]').trigger('click')
    await flushPromises()
    expect(http.post.mock.calls[1][1]).toEqual({ medio_pago_codigo: 'transferencia', total_esperado_cent: 900 })
    expect(w.text()).toContain('Medio de pago: Transferencia')
    w.unmount()
  })
})
