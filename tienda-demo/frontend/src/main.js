import 'bootstrap/dist/css/bootstrap.min.css'
import '@greenborn/vue-greenborn-tienda/style.css'
import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory, RouterView } from 'vue-router'
import { installSso, useAutoUpdatePwa } from '@greenborn/vue-greenborn-sso-front'
import { suscribirPush } from '@greenborn/vue-greenborn-notificaciones'
import * as Pwa from '@greenborn/vue-greenborn-pwa'
import { arrancarTienda, crearHttpTienda, crearTiendaVue } from '@greenborn/vue-greenborn-tienda'
import { crearRutasTienda } from '@greenborn/vue-greenborn-tienda/tienda'
import { crearRutasAdmin } from '@greenborn/vue-greenborn-tienda/admin'

const app = createApp({ render: () => h(RouterView) })
// La demo no usa el SSO de Greenborn (solo cuentas locales): la base apunta al propio origen.
const sso = installSso(app, {
  ssoBaseUrl: window.location.origin,
  ssoRedirect: '/login-redirect',
  nodeApiBaseUrl: '/api',
  loginEndpoint: '/user/login',
  meEndpoint: '/user/me',
  logoutEndpoint: '/user/logout',
})
const http = crearHttpTienda({ baseUrl: '/api/tienda', sso })

arrancarTienda({
  elemento: '#app',
  http,
  montar: async (config) => {
    app.use(createPinia())
    app.use(crearTiendaVue({
      http,
      sso,
      config,
      imagenes: { base: '/api/imagenes' },
      pwa: { ...Pwa, useAutoUpdatePwa, suscribirPush, version: { versionUrl: '/version.json', currentVersion: __VERSION__ } },
    }))
    const router = createRouter({
      history: createWebHistory(),
      routes: [...crearRutasTienda({ config }), ...crearRutasAdmin({ config, base: '/admin' })],
    })
    app.use(router)
    // Sin esperar, el cuerpo del HTML estático se borra antes de que haya algo que mostrar.
    await router.isReady()
    app.mount('#app')
  },
})
