import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { TableEditor } from '@greenborn/vue-table-editor'
import { crearTiendaVue } from '../src/core/plugin.js'
import { configPrueba, ssoFalso } from './util.js'
import { httpGestion } from '../src/admin/componentes/gestion/httpGestion.js'
import TableroVista from '../src/admin/vistas/TableroVista.vue'
import PedidosVista from '../src/admin/vistas/PedidosVista.vue'
import PedidoAdminVista from '../src/admin/vistas/PedidoAdminVista.vue'
import ClientesVista from '../src/admin/vistas/ClientesVista.vue'
import ClienteVista from '../src/admin/vistas/ClienteVista.vue'
import SolicitudesVista from '../src/admin/vistas/SolicitudesVista.vue'
import AuditoriaVista from '../src/admin/vistas/AuditoriaVista.vue'
import EnviosVista from '../src/admin/vistas/EnviosVista.vue'
import MediosPagoVista from '../src/admin/vistas/MediosPagoVista.vue'
import PaginasVista from '../src/admin/vistas/PaginasVista.vue'
import BannersVista from '../src/admin/vistas/BannersVista.vue'
import ConfiguracionVista from '../src/admin/vistas/ConfiguracionVista.vue'

vi.mock('../src/core/avisos.js', () => ({
  useAvisos: () => ({
    info: vi.fn(), exito: vi.fn(), advertencia: vi.fn(), error: vi.fn(),
    confirmar: ({ alConfirmar }) => alConfirmar(),
  }),
}))

const PELIGRO = '<img src=x onerror=1>'
const esperar = async () => {
  for (let i = 0; i < 3; i += 1) {
    await flushPromises()
    await new Promise((r) => setTimeout(r, 20))
  }
}

async function montar(componente, { ruta = '/', permisos = [], http, config = configPrueba() }) {
  const nombres = ['admin-pedidos', 'admin-pedido', 'admin-clientes', 'admin-cliente', 'admin-stock', 'admin-solicitudes', 'ingresar']
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: {} },
      ...nombres.map((name) => ({ name, path: ['admin-pedido', 'admin-cliente'].includes(name) ? `/${name}/:id` : `/${name}`, component: {} })),
    ],
  })
  router.push(ruta)
  await router.isReady()
  const sso = { ...ssoFalso({ permisos }), permisos: ref(permisos) }
  const w = mount(componente, { global: { plugins: [createPinia(), router, crearTiendaVue({ http, sso, config })] } })
  await esperar()
  return w
}

const pagina = (items) => ({ items, total: items.length, pagina: 1, por_pagina: 25 })

const pedido = {
  id: 5, codigo: 'P-5', estado: 'a_confirmar', estado_pago: 'pendiente', total_cent: 1000, creado_en: '2027-01-02T12:00:00.000Z',
  nombre: PELIGRO, apellido: 'Pérez', email: 'a@b.com', items: [{ nombre: PELIGRO, cantidad: 1, total_cent: 1000, precio_unitario_cent: 1000, descuento_cent: 0 }],
  entrega: null, facturacion: null, pagos: [{ id: 1, proveedor: 'manual', intento: 1, estado: 'pendiente', monto_cent: 1000, reembolsado_cent: 0 }],
  eventos: [{ id: 1, tipo: 'nota', actor: 'admin', detalle: PELIGRO, visible_cliente: false, creado_en: '2027-01-02T12:00:00.000Z' }],
  transiciones: ['confirmado', 'cancelado'],
}

beforeEach(() => localStorage.clear())

describe('pedidos', () => {
  it('lista con escape y pagina en el servidor', async () => {
    const http = { get: vi.fn(async () => pagina([{ ...pedido, medio_pago_nombre: 'Efectivo' }])) }
    const w = await montar(PedidosVista, { http })
    expect(http.get).toHaveBeenCalledWith('/admin/pedidos', expect.objectContaining({ params: expect.objectContaining({ pagina: 1, por_pagina: 25 }) }))
    expect(w.findComponent(TableEditor).props('escaparHtml')).toBe(true)
    expect(w.text()).toContain(PELIGRO)
    expect(w.find('img[onerror]').exists()).toBe(false)
  })

  it('muestra solo las acciones permitidas y envía la transición', async () => {
    const http = { get: vi.fn(async () => pedido), post: vi.fn(async () => pedido) }
    const sinPermiso = await montar(PedidoAdminVista, { http, ruta: '/admin-pedido/5' })
    expect(sinPermiso.find('[data-hacia]').exists()).toBe(false)
    expect(sinPermiso.find('[data-accion="confirmar-pago"]').exists()).toBe(false)

    const w = await montar(PedidoAdminVista, { http, ruta: '/admin-pedido/5', permisos: ['tienda_pedidos.gestionar', 'tienda_pagos.confirmar'] })
    expect(w.findAll('[data-hacia]').map((b) => b.attributes('data-hacia'))).toEqual(['confirmado', 'cancelado'])
    expect(w.find('[data-lista="linea-tiempo"]').text()).toContain(PELIGRO)
    await w.find('[data-hacia="confirmado"]').trigger('click')
    await esperar()
    expect(http.post).toHaveBeenLastCalledWith('/admin/pedidos/5/transicion', { hacia: 'confirmado', detalle: null })
    await w.find('[data-accion="confirmar-pago"]').trigger('click')
    await esperar()
    expect(http.post).toHaveBeenLastCalledWith('/admin/pedidos/5/confirmar-pago', {})
  })
})

describe('otras vistas', () => {
  it('tablero, clientes, solicitudes y auditoría usan TableEditor', async () => {
    const tablero = {
      ventas: Object.fromEntries(['ultimas_24h', 'ultimos_7_dias', 'ultimos_30_dias'].map((k) => [k, { cantidad: 2, total_cent: 500 }])),
      pedidos_por_estado: { confirmado: 2 }, comprobantes_por_revisar: 1, stock_bajo: 3, solicitudes_nuevas: 0,
      avisos_fallidos: 0, notificaciones_mp_fallidas: 0, ultimos_pedidos: [pedido],
    }
    const t = await montar(TableroVista, { http: { get: vi.fn(async () => tablero) } })
    expect(t.find('[data-card-valor="stock"]').text()).toContain('3')
    expect(t.findComponent(TableEditor).exists()).toBe(true)

    const http = { get: vi.fn(async () => pagina([{ id: 1, nombre: 'Ana', codigo: 'S1', email: 'a@b.com' }])) }
    for (const vista of [ClientesVista, SolicitudesVista, AuditoriaVista]) {
      const w = await montar(vista, { http })
      expect(w.findComponent(TableEditor).props('escaparHtml')).toBe(true)
    }
  })

  it('el detalle de cliente guarda sin tocar la lista si no puede verla', async () => {
    const cliente = { id: 2, email: 'a@b.com', nombre: 'Ana', apellido: null, telefono: null, lista_precio_id: 3, notas_internas: null, domicilios: [], pedidos: [] }
    const http = { get: vi.fn(async () => cliente), put: vi.fn(async () => cliente) }
    const w = await montar(ClienteVista, { http, ruta: '/admin-cliente/2', permisos: ['tienda_clientes.editar'] })
    await w.find('form').trigger('submit')
    await esperar()
    expect(http.put).toHaveBeenCalledWith('/admin/clientes/2', { nombre: 'Ana', apellido: null, telefono: null, notas_internas: null })
  })

  it('envíos, medios de pago, páginas y banners listan con TableEditor', async () => {
    const vacio = { status: true, data: { rows: [], totalRecords: 0, fields_def: [] } }
    const http = {
      get: vi.fn(async (ruta) => (ruta.endsWith('zonas') ? [] : vacio.data)),
      crud: { get: vi.fn(async () => vacio) },
    }
    const permisos = ['tienda_envios.listar', 'tienda_medios_pago.listar', 'tienda_contenidos.listar']
    for (const vista of [EnviosVista, MediosPagoVista, PaginasVista, BannersVista]) {
      const w = await montar(vista, { http, permisos })
      expect(w.findComponent(TableEditor).exists()).toBe(true)
    }
  })

  it('guarda una clave de configuración', async () => {
    const http = {
      get: vi.fn(async (ruta) => (ruta === '/admin/configuracion'
        ? { claves: [{ clave: 'textos.aviso', valor: null, guardado: false, version: 0 }] }
        : configPrueba())),
      put: vi.fn(async () => ({})),
    }
    const w = await montar(ConfiguracionVista, { http, permisos: ['tienda_configuracion.editar'] })
    await w.find('textarea').setValue('Hola')
    await w.find('form[data-clave="textos.aviso"]').trigger('submit')
    await esperar()
    expect(http.put).toHaveBeenCalledWith('/admin/configuracion/textos.aviso', { valor: 'Hola' })
  })
})

describe('adaptador de ABM', () => {
  it('convierte unidades y fechas y conserva los errores por campo', async () => {
    const http = { crud: { put: vi.fn(async () => ({})), post: vi.fn(async () => { throw Object.assign(new Error('Datos inválidos'), { errores: { codigo: 'mal' } }) }) } }
    const api = httpGestion(http, { centesimos: ['ajuste_bp'], fechas: ['hasta'], omitirNulos: ['orden'], zona: () => 'America/Argentina/Buenos_Aires' })
    await api.put('/x/1', { ajuste_bp: -10, hasta: '2027-02-01', orden: null })
    expect(http.crud.put).toHaveBeenCalledWith('/x/1', { ajuste_bp: -1000, hasta: '2027-02-02T02:59:00.000Z' })
    await expect(api.post('/x', {})).rejects.toEqual({ status: false, message: 'Datos inválidos', errors: { codigo: 'mal' } })
  })
})
