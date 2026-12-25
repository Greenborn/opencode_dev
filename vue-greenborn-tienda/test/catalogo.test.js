import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { crearTiendaVue } from '../src/core/plugin.js'
import { useCarritoStore } from '../src/stores/carrito.js'
import { filtrosDeRuta, parametrosApi, rutaDeFiltros } from '../src/componentes/catalogo/filtros.js'
import ListadoVista from '../src/tienda/vistas/ListadoVista.vue'
import ProductoVista from '../src/tienda/vistas/ProductoVista.vue'
import InicioVista from '../src/tienda/vistas/InicioVista.vue'
import ArrepentimientoVista from '../src/tienda/vistas/ArrepentimientoVista.vue'
import BuscadorTienda from '../src/componentes/catalogo/BuscadorTienda.vue'
import CotizadorEnvio from '../src/componentes/catalogo/CotizadorEnvio.vue'
import { configPrueba, ssoFalso } from './util.js'

afterEach(() => vi.useRealTimers())

async function montar(componente, { ruta = '/productos', props, http = {}, config = configPrueba() } = {}) {
  const vacia = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      ['inicio', '/'], ['productos', '/productos'], ['categoria', '/categoria/:slug'], ['buscar', '/buscar'],
      ['producto', '/producto/:slug'], ['ingresar', '/ingresar'],
    ].map(([name, path]) => ({ name, path, component: vacia })),
  })
  router.push(ruta)
  await router.isReady()
  const pinia = createPinia()
  const w = mount(componente, { props, global: { plugins: [pinia, router, crearTiendaVue({ http, sso: ssoFalso(), config })] } })
  await flushPromises()
  return { w, router, pinia }
}

const listado = { items: [], total: 0, pagina: 1, por_pagina: 24 }
const precio = { precio_cent: 1000, precio_tachado_cent: null, precio_lista_cent: 1000, por_medio: [{ codigo: 't', nombre: 'Transferencia', precio_cent: 900 }] }
const ficha = {
  id: 1, nombre: 'Remera', slug: 'remera', descripcion_md: null, marca: null, migas: [], modo_venta: 'online',
  cantidad_minima: 1, cantidad_maxima: 5, multiplo: 1, seo_titulo: null, imagenes: [],
  atributos: [{ id: 1, nombre: 'Talle', valores: [{ id: 10, valor: 'S', color_hex: null }, { id: 11, valor: 'M', color_hex: null }] }],
  variantes: [
    { id: 100, sku: 'R-S', predeterminada: true, valor_ids: [10], disponibilidad: 'sin_stock', precio },
    { id: 101, sku: 'R-M', predeterminada: false, valor_ids: [11], disponibilidad: 'disponible', precio },
  ],
}

describe('filtros en la URL', () => {
  it('ignora valores inválidos y reconstruye la ruta', () => {
    const f = filtrosDeRuta({ name: 'categoria', params: { slug: 'ropa' }, query: { marca: 'a,b', atributos: '3,x', precio_min: '-1', precio_max: '500', orden: 'raro', pagina: '2' } })
    expect(f).toMatchObject({ categoria: 'ropa', marca: ['a', 'b'], atributos: [3], precio_min: null, precio_max: 500, orden: '', pagina: 2 })
    expect(rutaDeFiltros(f)).toEqual({ name: 'categoria', params: { slug: 'ropa' }, query: { marca: 'a,b', atributos: '3', precio_max: '500', pagina: '2' } })
    expect(parametrosApi(f, false).precio_max).toBeUndefined()
  })

  it('el listado muestra esqueletos y al paginar conserva la grilla anterior', async () => {
    let responder
    const get = vi.fn((ruta) => (ruta === '/productos' ? new Promise((r) => { responder = r }) : Promise.resolve([])))
    const { w, router } = await montar(ListadoVista, { http: { get } })
    expect(w.findAll('.tienda-grilla li')).toHaveLength(24)
    const item = { id: 1, nombre: 'Remera', slug: 'remera', modo_venta: 'online', variante_id: null, precio, disponibilidad: 'disponible', imagen_id: null }
    responder({ items: [item], total: 30, pagina: 1, por_pagina: 24 })
    await flushPromises()
    router.push('/productos?pagina=2')
    await flushPromises()
    expect(w.find('.tienda-grilla').attributes('aria-busy')).toBe('true')
    expect(w.text()).toContain('Remera')
    expect(w.find('[data-pagina="anterior"]').exists()).toBe(true)
  })

  it('el listado consulta la API con la URL y la actualiza al filtrar', async () => {
    const get = vi.fn(async (ruta) => (ruta === '/productos' ? listado : []))
    const { w, router } = await montar(ListadoVista, { ruta: '/productos?oferta=true&pagina=2', http: { get } })
    expect(get).toHaveBeenCalledWith('/productos', { params: { oferta: 'true', pagina: 2, por_pagina: 24 } })
    await w.find('[data-filtro="disponible"]').setValue(true)
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ oferta: 'true', disponible: 'true' })
    expect(get).toHaveBeenLastCalledWith('/productos', { params: { oferta: 'true', disponible: 'true', pagina: 1, por_pagina: 24 } })
  })
})

describe('ficha', () => {
  it('elige la variante con stock, muestra precio por medio y agrega al carrito', async () => {
    const { w, pinia } = await montar(ProductoVista, { ruta: '/producto/remera', http: { get: async () => ficha } })
    expect(w.text()).toContain('R-M')
    expect(w.text()).toContain('con Transferencia')
    const carrito = useCarritoStore(pinia)
    const agregar = vi.spyOn(carrito, 'agregar').mockResolvedValue({})
    await w.find('[aria-label="Sumar Cantidad"]').trigger('click')
    await w.find('[data-agregar]').trigger('click')
    expect(agregar).toHaveBeenCalledWith(101, 2)
    expect(carrito.abierto).toBe(true)
    await w.find('input[type="radio"][value="10"]').trigger('change')
    expect(w.text()).toContain('R-S')
    expect(w.find('[data-agregar]').exists()).toBe(false)
  })

  it('muestra el error y permite reintentar', async () => {
    const mudo = vi.spyOn(console, 'error').mockImplementation(() => {})
    const get = vi.fn().mockRejectedValueOnce(Object.assign(new Error('El producto no existe'), { name: 'ErrorApi' })).mockResolvedValue(ficha)
    const { w } = await montar(ProductoVista, { ruta: '/producto/remera', http: { get } })
    expect(w.text()).toContain('El producto no existe')
    await w.find('button').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Remera')
    mudo.mockRestore()
  })
})

describe('inicio, buscador, envío y arrepentimiento', () => {
  it('pide destacados, ofertas y banners; descarta enlaces peligrosos', async () => {
    const get = vi.fn(async (ruta) => (ruta === '/banners'
      ? [{ id: 1, titulo: 'Promo', imagen_id: null, imagen_movil_id: null, enlace: 'javascript:alert(1)' }]
      : listado))
    const { w } = await montar(InicioVista, { ruta: '/', http: { get } })
    expect(get).toHaveBeenCalledWith('/productos', { params: { destacado: true, por_pagina: 8 } })
    expect(get).toHaveBeenCalledWith('/productos', { params: { oferta: true, por_pagina: 8 } })
    expect(w.text()).toContain('Promo')
    expect(w.html()).not.toContain('javascript:')
  })

  it('sugiere y navega con el teclado', async () => {
    const get = vi.fn(async () => [{ nombre: 'Remera', slug: 'remera', imagen_id: null }])
    const { w, router } = await montar(BuscadorTienda, { http: { get } })
    vi.useFakeTimers()
    const campo = w.find('input')
    await campo.setValue('rem')
    await vi.advanceTimersByTimeAsync(300)
    vi.useRealTimers()
    await flushPromises()
    expect(get).toHaveBeenCalledWith('/productos/sugerencias', { params: { q: 'rem' } })
    await campo.trigger('keydown', { key: 'ArrowDown' })
    await campo.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/producto/remera')
  })

  it('cotiza el envío y emite la opción elegida', async () => {
    const opcion = { metodo_codigo: 'zona', metodo_nombre: 'Envío', costo_cent: 50000 }
    const post = vi.fn(async () => [opcion])
    const { w } = await montar(CotizadorEnvio, { props: { items: [{ variante_id: 1, cantidad: 2, extra: 'x' }] }, http: { post } })
    await w.find('input').setValue('7000')
    await w.find('button').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/envios/cotizar', { codigo_postal: '7000', items: [{ variante_id: 1, cantidad: 2 }] })
    await w.find('input[type="radio"]').trigger('change')
    expect(w.emitted('seleccionar')[0]).toEqual([opcion])
    expect(w.emitted('update:codigoPostal')[0]).toEqual(['7000'])
  })

  it('valida y envía el arrepentimiento', async () => {
    const post = vi.fn(async () => ({ codigo: 'SABC' }))
    const { w } = await montar(ArrepentimientoVista, { http: { post } })
    await w.find('form').trigger('submit')
    expect(post).not.toHaveBeenCalled()
    await w.find('#arr-nombre').setValue('Ana')
    await w.find('#arr-email').setValue('ana@b.com')
    await w.find('form').trigger('submit')
    expect(post).not.toHaveBeenCalled()
    await w.find('#arr-pedido_codigo').setValue('P-1')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/solicitudes', { tipo: 'arrepentimiento', nombre: 'Ana', email: 'ana@b.com', pedido_codigo: 'P-1' })
    expect(w.find('[data-codigo]').text()).toBe('SABC')
  })
})
