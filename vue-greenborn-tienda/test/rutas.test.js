import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createApp, h } from 'vue'
import { crearRutasTienda } from '../src/tienda/index.js'
import { crearRutasAdmin } from '../src/admin/index.js'
import { crearTiendaVue } from '../src/core/plugin.js'
import { configPrueba, ssoFalso } from './util.js'

const router = (config, sso = ssoFalso()) => {
  const r = createRouter({ history: createMemoryHistory(), routes: [...crearRutasTienda({ config }), ...crearRutasAdmin({ config })] })
  const app = createApp({ render: () => h('div') })
  app.use(crearTiendaVue({ http: {}, sso, config })).use(r)
  return r
}
const nombres = (r) => r.getRoutes().map((x) => x.name)

describe('rutas', () => {
  it('todas las vistas se pueden cargar', async () => {
    const vistas = router(configPrueba()).getRoutes().flatMap((r) => Object.values(r.components ?? {}))
    for (const cargar of vistas) expect((await cargar()).default).toBeTruthy()
  }, 30000)

  it('resuelve la tienda y el panel', () => {
    const r = router(configPrueba())
    expect(r.resolve('/producto/x').name).toBe('producto')
    expect(r.resolve('/admin/productos/3').name).toBe('admin-producto')
    expect(r.resolve('/no/existe').name).toBe('no-encontrada')
  })

  it('respeta modo catálogo, módulos y registro', () => {
    const config = configPrueba({
      venta: { modo: 'catalogo' }, clientes: { registroLocal: false },
      modulos: { promociones: false, cupones: false, paginas: false, banners: false, tablero: false },
    })
    const n = nombres(router(config))
    for (const x of ['carrito', 'checkout', 'pedido', 'registro', 'pagina', 'admin-pedidos', 'admin-cupones', 'admin-tablero']) expect(n).not.toContain(x)
  })

  it('las rutas protegidas mandan a ingresar', async () => {
    const r = router(configPrueba())
    await r.push('/admin/productos')
    expect(r.currentRoute.value.name).toBe('ingresar')
    expect(r.currentRoute.value.query.volver).toBe('/admin/productos')
    const conSesion = router(configPrueba(), ssoFalso({ token: 't' }))
    await conSesion.push('/cuenta/pedidos')
    expect(conSesion.currentRoute.value.name).toBe('cuenta-pedidos')
  })
})
