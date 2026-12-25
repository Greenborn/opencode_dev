import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { flushPromises } from '@vue/test-utils'
import { crearTiendaVue } from '../src/core/plugin.js'
import { useDocumentoDeRutas } from '../src/core/documento.js'
import ProductoVista from '../src/tienda/vistas/ProductoVista.vue'
import { ErrorApi } from '../src/core/errores.js'
import { configPrueba, ssoFalso } from './util.js'

const canonicas = () => [...document.head.querySelectorAll('link[rel="canonical"]')].map((e) => e.getAttribute('href'))
let app
let elemento

async function arrancar({ ruta, titulo = '', canonica = null, http = {} }) {
  document.title = titulo
  if (canonica !== null) document.head.insertAdjacentHTML('beforeend', `<link rel="canonical" href="${canonica}">`)
  elemento = document.createElement('div')
  elemento.innerHTML = '<main class="tienda-estatico">cuerpo estático</main>'
  document.body.appendChild(elemento)
  const vacia = { render: () => h('p', 'app') }
  const marco = { setup() { useDocumentoDeRutas(); return () => h(RouterView) } }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{
      path: '/', component: marco, children: [
        { path: '', name: 'inicio', component: vacia },
        { path: 'productos', name: 'productos', component: vacia },
        { path: 'producto/:slug', name: 'producto', component: ProductoVista },
        { path: 'carrito', name: 'carrito', component: vacia },
        { path: 'categoria/:slug', name: 'categoria', component: vacia },
      ],
    }],
  })
  const config = configPrueba()
  config.marca.urlPublica = 'https://tienda.test/'
  app = createApp({ render: () => h(RouterView) })
  app.use(createPinia()).use(crearTiendaVue({ http, sso: ssoFalso(), config })).use(router)
  router.push(ruta)
  await router.isReady()
  app.mount(elemento)
  await flushPromises()
  return router
}

afterEach(() => {
  app.unmount()
  elemento.remove()
  document.head.querySelectorAll('link[rel="canonical"]').forEach((e) => e.remove())
})

describe('título y canónica', () => {
  it('conserva los del HTML estático y cambian al navegar', async () => {
    const router = await arrancar({ ruta: '/', titulo: 'Título del HTML', canonica: 'https://tienda.test/' })
    expect(document.title).toBe('Título del HTML')
    expect(elemento.querySelector('.tienda-estatico')).toBeNull()
    expect(elemento.textContent).toBe('app')
    await router.push('/productos?orden=nombre')
    await flushPromises()
    expect(document.title).toBe('Productos | Prueba')
    expect(canonicas()).toEqual(['https://tienda.test/productos'])
    await router.push('/carrito')
    await flushPromises()
    expect(document.title).toBe('Prueba')
    expect(canonicas()).toEqual([])
    await router.push('/')
    await flushPromises()
    expect(canonicas()).toEqual(['https://tienda.test/'])
  })

  it('sin título en el HTML lo pone desde el inicio', async () => {
    await arrancar({ ruta: '/productos' })
    expect(document.title).toBe('Productos | Prueba')
    expect(canonicas()).toEqual(['https://tienda.test/productos'])
  })

  it('un producto inexistente queda como no encontrado y sin canónica', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const get = vi.fn(async () => { throw Object.assign(new ErrorApi('NO_ENCONTRADO', 'no existe'), { http: 404 }) })
    const router = await arrancar({ ruta: '/', titulo: 'Inicio', http: { get } })
    await router.push('/producto/nada')
    await flushPromises()
    expect(document.title).toBe('Página no encontrada | Prueba')
    expect(canonicas()).toEqual([])
  })
})
