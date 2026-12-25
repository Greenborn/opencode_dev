import { createPinia } from 'pinia'
import { computed, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { mount } from '@vue/test-utils'
import { crearTiendaVue } from '../src/core/plugin.js'

export const configPrueba = (cambios = {}) => ({
  marca: { nombre: 'Prueba', logoImagenId: null, contacto: { email: 'a@b.com', whatsapp: null } },
  tema: { colorPrimario: '#0d6efd', colorSecundario: '#6c757d', fuente: 'system-ui', radioBorde: '0.375rem' },
  textos: {},
  region: { moneda: 'ARS', locale: 'es-AR', zonaHoraria: 'America/Argentina/Buenos_Aires' },
  modulos: { promociones: true, cupones: true, paginas: true, banners: true, tablero: true },
  venta: { modo: 'online', mostrarPrecios: 'todos' },
  clientes: { registroLocal: true },
  precios: { mostrarSinImpuestos: true },
  envios: {},
  ...cambios,
})

export function ssoFalso({ token = null, permisos = [] } = {}) {
  const estado = ref(token)
  return {
    config: {},
    getToken: () => estado.value,
    getUniqueId: () => 'u-1',
    isAuthenticated: computed(() => estado.value !== null),
    tienePermiso: (p) => permisos.includes(p),
    bootstrap: async () => {},
    refreshState: () => {},
    client: { clearSession: () => { estado.value = null } },
  }
}

export const respuesta = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

export function montar(componente, { props, config = configPrueba(), sso = ssoFalso(), http = {} } = {}) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      ...['inicio', 'ingresar', 'producto', 'arrepentimiento', 'arco', 'privacidad', 'terminos-y-condiciones', 'derechos-arco']
        .map((name) => ({ name, path: name === 'producto' ? '/p/:slug' : `/${name}`, component: {} })),
      { path: '/solicitudes/:codigo', component: {} },
    ],
  })
  return mount(componente, {
    props,
    global: { plugins: [createPinia(), router, crearTiendaVue({ http, sso, config })] },
  })
}
