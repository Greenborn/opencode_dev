# @greenborn/vue-greenborn-tienda

Front genérico de tienda para Vue 3, contraparte de `@greenborn/express-greenborn-tienda`. Sin publicar.

Entradas: `.` (configuración, cliente HTTP, stores), `./tienda` (tienda pública), `./admin` (panel, con carga diferida) y `./style.css`. El proyecto carga además el CSS de Bootstrap 5.

```js
import 'bootstrap/dist/css/bootstrap.min.css'
import '@greenborn/vue-greenborn-tienda/style.css'
import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory, RouterView } from 'vue-router'
import { installSso } from '@greenborn/vue-greenborn-sso-front'
import { arrancarTienda, crearHttpTienda, crearTiendaVue } from '@greenborn/vue-greenborn-tienda'
import { crearRutasTienda } from '@greenborn/vue-greenborn-tienda/tienda'
import { crearRutasAdmin } from '@greenborn/vue-greenborn-tienda/admin'

const app = createApp({ render: () => h(RouterView) })
const sso = installSso(app, {
  ssoBaseUrl: 'https://auth.greenborn.com.ar',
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
    app.use(crearTiendaVue({ http, sso, config, imagenes: { base: '/api/imagenes' } }))
    app.use(createRouter({
      history: createWebHistory(),
      routes: [...crearRutasTienda({ config }), ...crearRutasAdmin({ config, base: '/admin' })],
    }))
    app.mount('#app')
  },
})
```

En Vite del proyecto: `resolve.dedupe: ['vue', 'vue-router', 'pinia']`. No montar otro `<ModalContainer />`: ya lo montan los marcos de la tienda y del panel.

## PWA (opcional)

El paquete no importa el módulo virtual de Vite: el proyecto pasa las funciones en `pwa`. Sin `pwa` no hay avisos, service worker ni push.

```js
import * as Pwa from '@greenborn/vue-greenborn-pwa'
import { useAutoUpdatePwa } from '@greenborn/vue-greenborn-sso-front'
import { suscribirPush } from '@greenborn/vue-greenborn-notificaciones' // solo con push

app.use(crearTiendaVue({
  http, sso, config,
  pwa: { ...Pwa, useAutoUpdatePwa, suscribirPush, version: { versionUrl: '/version.json', currentVersion: __VERSION__ } },
}))
```

`version` es opcional (sin él las actualizaciones se detectan solo por el service worker). `config.pwa` llega de `GET /config`: con `activa: true` se registra `/sw.js` y se ofrece instalar; con `false` se desregistra y se borran sus cachés.

```js
// vite.config.js: el manifest y los íconos los sirve el back (`tienda.pwa()`)
greenbornPwa({ name: 'Tienda', pwa: { manifest: false, injectManifest: {
  globPatterns: ['**/*.{js,css,woff2}'],   // nunca HTML
  globIgnores: [/* chunks del panel */],
} } })

// src/sw.js
import { iniciarSw } from '@greenborn/vue-greenborn-pwa/sw'
import { registrarPushListener } from '@greenborn/vue-greenborn-notificaciones/sw'
iniciarSw(self, {
  manifest: self.__WB_MANIFEST,
  apiCache: false,
  sinConexion: { url: '/offline.html' },
  extender: (sw) => registrarPushListener(sw, {
    urlAlEnfocar: '/cuenta/pedidos', icon: '/pwa/icono-192.png', badge: '/pwa/icono-192.png',
  }),
})
```

## Recorte de imágenes

El panel muestra, antes de cada subida, un recorte opcional (`GbImageCropper`) y envía el archivo original con `?x&y&ancho&alto`. Proporción por destino: producto, categoría e ícono 1:1; banner 3:1; banner móvil 4:5; marca y logo libre. Se puede reemplazar con `app.provide(Symbol.for('tienda:prepararImagen'), async (archivo, { relacion }) => archivo | { archivo, recorte } | null)`.

Desarrollo: `npm install`, `npm test`, `npm run build`. Los paquetes `file:` deben tener `dist/` compilado.
