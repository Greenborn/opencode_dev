import { exigirSesion } from '../core/guardas.js'

/** Rutas de la tienda pública según la configuración. `layout` permite reemplazar el marco. */
export function crearRutasTienda({ config, layout = () => import('./LayoutTienda.vue') } = {}) {
  if (!config) throw new Error('crearRutasTienda: config es obligatorio')
  const ruta = (path, name, component, extra = {}) => ({ path, name, component, ...extra })
  const conSesion = (path, name, component) => ruta(path, name, component, { meta: { requiereSesion: true }, beforeEnter: exigirSesion })

  const hijas = [
    ruta('', 'inicio', () => import('./vistas/InicioVista.vue')),
    ruta('productos', 'productos', () => import('./vistas/ListadoVista.vue')),
    ruta('categoria/:slug', 'categoria', () => import('./vistas/ListadoVista.vue')),
    ruta('buscar', 'buscar', () => import('./vistas/ListadoVista.vue')),
    ruta('producto/:slug', 'producto', () => import('./vistas/ProductoVista.vue')),
    ruta('arrepentimiento', 'arrepentimiento', () => import('./vistas/ArrepentimientoVista.vue')),
    ruta('arco', 'arco', () => import('./vistas/ArcoVista.vue')),
    ruta('solicitudes/:codigo', 'solicitud', () => import('./vistas/SeguimientoSolicitudVista.vue')),
    ruta('privacidad', 'privacidad', () => import('./vistas/LegalVista.vue'), { meta: { documento: 'privacidad' } }),
    ruta('terminos-y-condiciones', 'terminos', () => import('./vistas/LegalVista.vue'), { meta: { documento: 'terminos-y-condiciones' } }),
    ruta('derechos-arco', 'derechos-arco', () => import('./vistas/LegalVista.vue'), { meta: { documento: 'derechos-arco' } }),
    ruta('login-redirect', 'login-redirect', () => import('./vistas/LoginRedirectVista.vue')),
    ruta('cuenta/ingresar', 'ingresar', () => import('./vistas/cuenta/IngresarVista.vue'), { alias: '/login' }),
    conSesion('cuenta', 'cuenta', () => import('./vistas/cuenta/PerfilVista.vue')),
    conSesion('cuenta/password', 'cuenta-password', () => import('./vistas/cuenta/PasswordVista.vue')),
    conSesion('cuenta/pedidos', 'cuenta-pedidos', () => import('./vistas/cuenta/PedidosVista.vue')),
    conSesion('cuenta/pedidos/:codigo', 'cuenta-pedido', () => import('./vistas/cuenta/PedidoCuentaVista.vue')),
    conSesion('cuenta/domicilios', 'cuenta-domicilios', () => import('./vistas/cuenta/DomiciliosVista.vue')),
    conSesion('cuenta/facturacion', 'cuenta-facturacion', () => import('./vistas/cuenta/FacturacionVista.vue')),
  ]
  if (config.clientes.registroLocal) {
    hijas.push(
      ruta('cuenta/registro', 'registro', () => import('./vistas/cuenta/RegistroVista.vue'), { alias: '/registro' }),
      ruta('cuenta/verificar', 'verificar', () => import('./vistas/cuenta/VerificarVista.vue')),
      ruta('cuenta/recuperar', 'recuperar', () => import('./vistas/cuenta/RecuperarVista.vue')),
      ruta('cuenta/restablecer', 'restablecer', () => import('./vistas/cuenta/RestablecerVista.vue')),
    )
  }
  if (config.venta.modo !== 'catalogo') {
    hijas.push(
      ruta('carrito', 'carrito', () => import('./vistas/CarritoVista.vue')),
      ruta('checkout', 'checkout', () => import('./vistas/CheckoutVista.vue')),
      ruta('pedido/:codigo', 'pedido', () => import('./vistas/PedidoVista.vue')),
    )
  }
  if (config.modulos.paginas) hijas.push(ruta('paginas/:slug', 'pagina', () => import('./vistas/PaginaVista.vue')))
  hijas.push(ruta(':resto(.*)*', 'no-encontrada', () => import('./vistas/NoEncontradaVista.vue')))

  return [{ path: '/', component: layout, children: hijas }]
}
