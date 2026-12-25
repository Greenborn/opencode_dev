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

`excluirPanelDelPrecache` recorre el grafo de la compilación sin seguir los `import()` de las rutas del panel; lo compartido con la tienda se mantiene. Si no encuentra esas rutas avisa y no excluye nada (`{ entradaPanel: /regex/ }` si el paquete está en otra ruta). Los pocos estilos propios del panel que van en `style.css` siguen en el precache.

`version` es opcional (sin él las actualizaciones se detectan solo por el service worker). `config.pwa` llega de `GET /config`: con `activa: true` se registra `/sw.js` y se ofrece instalar; con `false` se desregistra y se borran sus cachés.

```js
// vite.config.js: el manifest y los íconos los sirve el back (`tienda.pwa()`)
import { excluirPanelDelPrecache } from '@greenborn/vue-greenborn-tienda/vite'
const panel = excluirPanelDelPrecache()
plugins: [
  panel.plugin,
  greenbornPwa({ name: 'Tienda', pwa: { manifest: false, injectManifest: {
    globPatterns: ['**/*.{js,css,woff2}'],   // nunca HTML
    manifestTransforms: [panel.transformar], // sin el JS ni el CSS que solo usa el panel
  } } }),
]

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

## Privacidad, términos, ARCO y arrepentimiento

**BORRADOR:** las plantillas y los plazos del back no fueron revisados por un abogado.

| Ruta | Vista |
|---|---|
| `/privacidad`, `/terminos-y-condiciones`, `/derechos-arco` | Texto vigente, con versión, fecha y aviso de borrador |
| `/arco` | Solicitud de acceso, rectificación, cancelación u oposición |
| `/arrepentimiento` (`?pedido=CODIGO`) | Arrepentimiento; el código de pedido es obligatorio |
| `/solicitudes/:codigo` | Seguimiento, verificación del email y reenvío del código |

El pie (`PieLegal`) trae los dos botones, los textos y el enlace a `/terminos-de-uso-de-datos` (página estática del back, no una ruta de la SPA: el servidor debe entregarla). Un marco propio debe incluir `PieLegal`, o `BotonArco` y `BotonArrepentimiento` (exportados desde `./tienda`). Las fichas de pedido tienen el botón de arrepentimiento, y el registro y el checkout enlazan los términos y la política.

En el panel, Solicitudes muestra plazos, cambia estados y avisa si la tienda no puede enviar emails; Configuración edita los textos y los datos del responsable.

## Recorte de imágenes

El panel muestra, antes de cada subida, un recorte opcional (`GbImageCropper`) y envía el archivo original con `?x&y&ancho&alto`. Proporción por destino: producto, categoría e ícono 1:1; banner 3:1; banner móvil 4:5; imagen para compartir 1200:630; marca y logo libre. Se puede reemplazar con `app.provide(Symbol.for('tienda:prepararImagen'), async (archivo, { relacion }) => archivo | { archivo, recorte } | null)`.

## HTML estático, SEO y redes

El HTML por URL lo genera el back (`tienda.estatico()` de `express-greenborn-tienda`). El `index.html` del proyecto debe traer una vez `<!--tienda:head-->` (en `<head>`) y `<!--tienda:cuerpo-->` (dentro de `#app`), sin `title` ni metatags propios.

La SPA conserva el título y la canónica del HTML en la primera vista y los actualiza al navegar; no genera otras etiquetas. Un marco propio (`layout`) debe llamar `useDocumentoDeRutas()` en su `setup`.

En el panel, Configuración tiene la sección "SEO y redes sociales" (título, descripción, usuario de X, redes, imagen para compartir con recorte 1200x630 y vista previa) y el estado de la generación con el botón "Regenerar".

Desarrollo: `npm install`, `npm test`, `npm run build`. Los paquetes `file:` deben tener `dist/` compilado.
