import { exigirSesion } from '../core/guardas.js'
import { seccionesAdmin } from './menu.js'

/** Rutas del panel; el marco y las vistas se cargan con import dinámico. */
export function crearRutasAdmin({ config, base = '/admin', layout = () => import('./LayoutAdmin.vue') } = {}) {
  if (!config) throw new Error('crearRutasAdmin: config es obligatorio')
  const ruta = (path, name, component, permiso) => ({
    path, name, component, meta: { requiereSesion: true, permiso }, beforeEnter: exigirSesion,
  })
  const secciones = seccionesAdmin(config)
  const hijas = secciones.map((s) => ruta(s.path, s.name, s.vista, s.permiso))
  if (!config.modulos.tablero) hijas.push({ path: '', redirect: { name: secciones[0].name } })
  hijas.push(
    ruta('productos/:id', 'admin-producto', () => import('./vistas/ProductoEditorVista.vue'), 'tienda_productos.ver'),
    ruta('clientes/:id', 'admin-cliente', () => import('./vistas/ClienteVista.vue'), 'tienda_clientes.ver'),
  )
  if (config.venta.modo !== 'catalogo') {
    hijas.push(ruta('pedidos/:id', 'admin-pedido', () => import('./vistas/PedidoAdminVista.vue'), 'tienda_pedidos.ver'))
  }
  return [{ path: base, component: layout, children: hijas }]
}
