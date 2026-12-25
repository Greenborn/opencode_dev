import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { h } from 'vue'
import TarjetaProducto from '../src/componentes/TarjetaProducto.vue'
import GrillaProductos from '../src/componentes/GrillaProductos.vue'
import { useCarritoStore } from '../src/stores/carrito.js'
import { configPrueba, montar } from './util.js'

const precio = {
  precio_cent: 1000000, precio_lista_cent: 1200000, precio_tachado_cent: null, promocion_nombre: 'Promo', sin_impuestos_cent: 826400,
  por_medio: [
    { codigo: 'mp', nombre: 'Mercado Pago', precio_cent: 1000000, texto_cuotas: '3 cuotas sin interés' },
    { codigo: 'tr', nombre: 'Transferencia', precio_cent: 900000, texto_cuotas: '' },
  ],
}
const producto = {
  id: 1, nombre: 'Remera', slug: 'remera', marca: { nombre: 'Marca' }, modo_venta: 'online', variante_id: 7, precio,
  precio_desde: false, disponibilidad: 'disponible', imagen_id: null, cantidad_minima: 1, multiplo: 1,
}
const tarjeta = (cambios = {}, opciones = {}) => montar(TarjetaProducto, { props: { producto: { ...producto, ...cambios } }, ...opciones })
const movil = (matches) => vi.stubGlobal('matchMedia', () => ({ matches }))
function espiar(w, resultado = Promise.resolve({})) {
  const carrito = useCarritoStore(w.vm.$pinia)
  return { carrito, agregar: vi.spyOn(carrito, 'agregar').mockReturnValue(resultado) }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('tarjeta: precios', () => {
  it('muestra anterior, final, mejor medio, cuotas, sin impuestos y promoción', () => {
    const w = tarjeta()
    expect(w.find('del').text()).toContain('12.000,00')
    expect(w.text()).toContain('Precio anterior')
    expect(w.text()).toContain('Precio actual')
    expect(w.find('[data-medio]').text()).toContain('9.000,00 con Transferencia')
    expect(w.find('[data-cuotas]').text()).toBe('3 cuotas sin interés')
    expect(w.find('[data-sin-impuestos]').text()).toContain('8.264,00')
    expect(w.find('[data-etiqueta]').text()).toBe('Promo')
    expect(w.text()).not.toContain('Desde')
  })

  it('no deja nada vacío cuando faltan los datos', () => {
    const w = tarjeta({ precio: { precio_cent: 1000, precio_lista_cent: 1000, precio_tachado_cent: null, por_medio: [] }, precio_desde: true })
    for (const s of ['del', '[data-medio]', '[data-cuotas]', '[data-sin-impuestos]', '[data-etiqueta]']) expect(w.find(s).exists()).toBe(false)
    expect(w.text()).toContain('Desde')
  })

  it('oculta el precio sin impuestos si la tienda lo desactiva', () => {
    const w = tarjeta({}, { config: configPrueba({ precios: { mostrarSinImpuestos: false } }) })
    expect(w.find('[data-sin-impuestos]').exists()).toBe(false)
  })

  it('sin precio visible no agrega un segundo enlace', () => {
    const config = configPrueba({ venta: { modo: 'online', mostrarPrecios: 'registrados' } })
    const w = tarjeta({ precio: null }, { config })
    expect(w.text()).toContain('Ingresá para ver precios')
    expect(w.findAll('a')).toHaveLength(1)
    expect(w.find('button').exists()).toBe(false)
  })
})

describe('tarjeta: acción según disponibilidad, variantes y modo', () => {
  it.each([
    ['compra directa', {}, 'online', 'Agregar'],
    ['modo whatsapp con compra en línea', {}, 'whatsapp', 'Agregar'],
    ['últimas unidades', { disponibilidad: 'ultimas_unidades' }, 'online', 'Agregar'],
    ['varias variantes', { variante_id: null }, 'online', 'Elegir opciones'],
    ['sin stock', { disponibilidad: 'sin_stock' }, 'online', 'Ver detalle'],
    ['sin stock con variantes', { disponibilidad: 'sin_stock', variante_id: null }, 'online', 'Ver detalle'],
    ['modo catálogo', {}, 'catalogo', 'Consultar'],
    ['producto a consultar', { modo_venta: 'consulta' }, 'online', 'Consultar'],
  ])('%s', (_nombre, cambios, modo, texto) => {
    const w = tarjeta(cambios, { config: configPrueba({ venta: { modo, mostrarPrecios: 'todos' } }) })
    expect(w.find('.tienda-tarjeta__accion, .tienda-tarjeta__ir').text()).toBe(texto)
    expect(w.findAll('a')).toHaveLength(1)
    expect(w.find('a').classes()).toContain('stretched-link')
    expect(w.findAll('button')).toHaveLength(texto === 'Agregar' ? 1 : 0)
    expect(w.text().includes('Últimas unidades')).toBe(cambios.disponibilidad === 'ultimas_unidades')
    if (cambios.disponibilidad === 'sin_stock') expect(w.find('[data-etiqueta]').text()).toBe('Sin stock')
  })
})

describe('tarjeta: botón', () => {
  it('nombra el producto, ignora el doble toque y en móvil no abre el carrito', async () => {
    movil(true)
    vi.useFakeTimers()
    let terminar
    const w = tarjeta()
    const { carrito, agregar } = espiar(w, new Promise((r) => { terminar = r }))
    const boton = w.find('button')
    expect(boton.attributes('aria-label')).toBe('Agregar Remera al carrito')
    await boton.trigger('click')
    await boton.trigger('click')
    expect(agregar).toHaveBeenCalledTimes(1)
    expect(boton.attributes('aria-disabled')).toBe('true')
    expect(boton.attributes('disabled')).toBeUndefined()
    terminar({})
    await flushPromises()
    expect(boton.text()).toBe('Agregado')
    expect(w.find('[role="status"]').text()).toBe('Remera agregado al carrito')
    expect(carrito.abierto).toBe(false)
    await vi.advanceTimersByTimeAsync(2000)
    expect(boton.text()).toBe('Agregar')
  })

  it('en escritorio abre el carrito', async () => {
    movil(false)
    const w = tarjeta()
    const { carrito } = espiar(w)
    await w.find('button').trigger('click')
    await flushPromises()
    expect(carrito.abierto).toBe(true)
  })

  it('conserva los slots imagen y pie', () => {
    const w = montar({ render: () => h(TarjetaProducto, { producto }, { imagen: () => h('i', 'foto'), pie: () => h('em', 'pie propio') }) })
    expect(w.find('i').text()).toBe('foto')
    expect(w.find('.tienda-tarjeta__pie em').text()).toBe('pie propio')
    expect(w.find('button').exists()).toBe(false)
  })
})

describe('grilla', () => {
  const lista = Array.from({ length: 6 }, (_, i) => ({ ...producto, id: i + 1 }))
  const grilla = (props) => montar(GrillaProductos, { props: { productos: lista, esperados: 6, ...props } })
  const prioritarias = (w) => w.findAllComponents(TarjetaProducto).filter((t) => t.props('prioritaria')).length

  it.each([[360, 2], [1366, 4]])('a %i px marca %i imágenes prioritarias, solo en la primera grilla', (ancho, cantidad) => {
    vi.stubGlobal('innerWidth', ancho)
    expect(prioritarias(grilla({ prioritaria: true }))).toBe(cantidad)
    expect(prioritarias(grilla({}))).toBe(0)
  })

  it('a 360 px cada imagen pide menos de media pantalla', () => {
    vi.stubGlobal('innerWidth', 360)
    expect(grilla({}).findComponent(TarjetaProducto).props('fraccion')).toBeCloseTo(164 / 360)
  })

  it('muestra esqueletos al cargar y conserva los datos al paginar', () => {
    const vacia = grilla({ productos: [], cargando: true })
    expect(vacia.findAll('li')).toHaveLength(6)
    expect(vacia.find('ul').attributes('aria-busy')).toBe('true')
    const paginando = grilla({ cargando: true })
    expect(paginando.findAllComponents(TarjetaProducto)).toHaveLength(6)
    expect(paginando.find('ul').classes()).toContain('tienda-grilla--atenuada')
    expect(paginando.find('ul').attributes('role')).toBe('list')
  })
})
