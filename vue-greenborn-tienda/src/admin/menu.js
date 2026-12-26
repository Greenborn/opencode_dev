/** Secciones del panel: ruta, permiso y cuándo existen. Lo usan las rutas y el menú. */
export function seccionesAdmin(config) {
  const conPedidos = config.venta.modo !== 'catalogo'
  return [
    { path: '', name: 'admin-tablero', label: 'Tablero', permiso: 'tienda_tablero.ver', si: config.modulos.tablero, vista: () => import('./vistas/TableroVista.vue') },
    { path: 'pedidos', name: 'admin-pedidos', label: 'Pedidos', permiso: 'tienda_pedidos.ver', si: conPedidos, vista: () => import('./vistas/PedidosVista.vue') },
    { path: 'productos', name: 'admin-productos', label: 'Productos', permiso: 'tienda_productos.listar', si: true, vista: () => import('./vistas/ProductosVista.vue') },
    { path: 'categorias', name: 'admin-categorias', label: 'Categorías', permiso: 'tienda_categorias.listar', si: true, vista: () => import('./vistas/CategoriasVista.vue') },
    { path: 'marcas', name: 'admin-marcas', label: 'Marcas', permiso: 'tienda_marcas.listar', si: true, vista: () => import('./vistas/MarcasVista.vue') },
    { path: 'atributos', name: 'admin-atributos', label: 'Atributos', permiso: 'tienda_atributos.listar', si: true, vista: () => import('./vistas/AtributosVista.vue') },
    { path: 'stock', name: 'admin-stock', label: 'Stock', permiso: 'tienda_stock.ver', si: true, vista: () => import('./vistas/StockVista.vue') },
    { path: 'precios', name: 'admin-precios', label: 'Precios', permiso: 'tienda_precios.ver', si: true, vista: () => import('./vistas/PreciosVista.vue') },
    { path: 'listas-precios', name: 'admin-listas-precios', label: 'Listas de precios', permiso: 'tienda_precios.ver', si: true, vista: () => import('./vistas/ListasPreciosVista.vue') },
    { path: 'promociones', name: 'admin-promociones', label: 'Promociones', permiso: 'tienda_promociones.listar', si: config.modulos.promociones, vista: () => import('./vistas/PromocionesVista.vue') },
    { path: 'cupones', name: 'admin-cupones', label: 'Cupones', permiso: 'tienda_cupones.listar', si: config.modulos.cupones, vista: () => import('./vistas/CuponesVista.vue') },
    { path: 'importar', name: 'admin-importar', label: 'Importar', permiso: 'tienda_productos.importar', si: true, vista: () => import('./vistas/ImportarVista.vue') },
    { path: 'clientes', name: 'admin-clientes', label: 'Clientes', permiso: 'tienda_clientes.ver', si: true, vista: () => import('./vistas/ClientesVista.vue') },
    { path: 'solicitudes', name: 'admin-solicitudes', label: 'Solicitudes', permiso: 'tienda_solicitudes.listar', si: true, vista: () => import('./vistas/SolicitudesVista.vue') },
    { path: 'envios', name: 'admin-envios', label: 'Envíos', permiso: 'tienda_envios.listar', si: true, vista: () => import('./vistas/EnviosVista.vue') },
    { path: 'medios-pago', name: 'admin-medios-pago', label: 'Medios de pago', permiso: 'tienda_medios_pago.listar', si: conPedidos, vista: () => import('./vistas/MediosPagoVista.vue') },
    { path: 'paginas', name: 'admin-paginas', label: 'Páginas', permiso: 'tienda_contenidos.listar', si: config.modulos.paginas, vista: () => import('./vistas/PaginasVista.vue') },
    { path: 'banners', name: 'admin-banners', label: 'Banners', permiso: 'tienda_contenidos.listar', si: config.modulos.banners, vista: () => import('./vistas/BannersVista.vue') },
    { path: 'configuracion', name: 'admin-configuracion', label: 'Configuración', permiso: 'tienda_configuracion.ver', si: true, vista: () => import('./vistas/ConfiguracionVista.vue') },
    { path: 'avisos', name: 'admin-avisos', label: 'Avisos fallidos', permiso: 'tienda_avisos.ver', si: true, vista: () => import('./vistas/AvisosVista.vue') },
    { path: 'auditoria', name: 'admin-auditoria', label: 'Auditoría', permiso: 'tienda_auditoria.ver', si: true, vista: () => import('./vistas/AuditoriaVista.vue') },
  ].filter((s) => s.si)
}
