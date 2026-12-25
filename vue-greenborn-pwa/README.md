# @greenborn/vue-greenborn-pwa

PWA reusable para Vue 3 + Vite: manifest completo, service worker base (precache, `SKIP_WAITING`, Web Share Target, cache de `/api/`), composables de registro/instalación/contenido compartido, baja del service worker y generación de íconos (Node y CLI). Agnóstico de Pinia, SSO y modal-manager. El push (Web Push) va aparte en `@greenborn/vue-greenborn-notificaciones` y se compone con la opción `extender`.

## Instalación

```bash
npm i @greenborn/vue-greenborn-pwa vite-plugin-pwa
```

## Uso mínimo (3 pasos)

1. `vite.config.js`
```js
import { greenbornPwa } from '@greenborn/vue-greenborn-pwa/vite'
export default defineConfig({ plugins: [vue(), greenbornPwa({
  name: 'Mi App', shortName: 'App', themeColor: '#212529',
  shareTarget: { action: '/share-target', accept: ['image/*'] }, // opcional
})] })
```
2. `src/sw.js`
```js
import { iniciarSw } from '@greenborn/vue-greenborn-pwa/sw'
import { registrarPushListener } from '@greenborn/vue-greenborn-notificaciones/sw' // opcional
iniciarSw(self, {
  manifest: self.__WB_MANIFEST, // obligatorio: workbox necesita el literal en tu sw.js
  shareTarget: { action: '/share-target', redirect: '/#/compartir' }, // false/omitido = sin share target
  extender: (sw) => registrarPushListener(sw),
})
```
3. `main.js`
```js
import { registrarSW, useInstalacionPwa } from '@greenborn/vue-greenborn-pwa'
useInstalacionPwa() // capturar temprano beforeinstallprompt
const { actualizar } = await registrarSW({ onActualizacion: () => { /* mostrar aviso; llamar actualizar() */ } })
```
Agregá `<link rel="apple-touch-icon" href="/pwa-192x192.png">` en `index.html`.

## API

- `greenbornPwa(opts)`: `name, shortName, description, themeColor, backgroundColor, lang('es'), id('/'), scope('/'), startUrl('/'), icons` (reemplaza los 4 PNG default), `extraIcons`, `shareTarget {action, accept, fileField('archivos')}`, `includeAssets`, `globPatterns`, `manifest` (merge), `pwa` (opciones extra de VitePWA).
- `iniciarSw(self, { manifest (self.__WB_MANIFEST, obligatorio), shareTarget, apiCache: false | {prefix, cacheName}, sinConexion: {url, cacheName}, extender })`. Sin `apiCache`, todo `/api/` del mismo origen se guarda con `NetworkFirst`.
- `registrarSW({ onActualizacion, onRecargar })` -> `{ actualizar() }`.
- `useInstalacionPwa()` -> `{ puedeInstalar, instalada, instalar }` (refs).
- `instalarPwa({ confirmarNoChrome })`: si el navegador es Android distinto de Chrome, llama `confirmarNoChrome({ texto })` antes del prompt (el proyecto muestra su modal; devolver `true` para seguir, `false` para cancelar). `TEXTO_AVISO_NO_CHROME` trae el texto recomendado.
- `esAndroidNoChrome()` -> boolean (heurística por user agent / `userAgentData`).
- `leerCompartido({ action })` -> `{ texto, archivos: [{blob, nombre, url}] }`; `limpiarCompartido()`.
- `GbPwaBanner` (props `visible, texto, boton`; evento `accion`).
- `useOfertaInstalacion({ dias, clave, almacen, ahora })` -> `{ modo, disponible, visible, instalar, rechazar }`. `modo`: `'prompt' | 'ios' | null`. `instalar()` -> `'aceptada' | 'rechazada' | 'instrucciones' | 'no-disponible'`.
- `crearRechazoInstalacion({ dias, clave, almacen, ahora })` -> `{ vigente, registrar, limpiar }`. `CLAVE_RECHAZO`.
- `esIos()`, `esNavegadorInterno()`, `estaInstalada()`.
- `desactivarPwa({ swUrl: '/sw.js', prefijos })` -> `{ desregistrados, cachesBorradas, suscripcionesAnuladas, errores }`.
- `recargarSiFallaChunk({ ventanaMs, clave })` -> función para dejar de escuchar.
- `@greenborn/vue-greenborn-pwa/iconos` (Node): `generarIcono`, `generarIconos`, `guardarIconos`, `TIPOS_ICONO_BASE`, `TIPOS_ICONO`.
- `@greenborn/vue-greenborn-pwa/sw-baja`: `iniciarSwBaja(self, { prefijos })`, `codigoSwBaja({ prefijos })`, `CACHES_BAJA`.

## PWA que no guarda la API, con pantalla sin conexión

```js
iniciarSw(self, {
  manifest: self.__WB_MANIFEST,
  apiCache: false,                          // nada de /api/ queda en cachés del SW
  sinConexion: { url: '/offline.html' },    // la sirve tu servidor; se guarda al instalar el SW
})
```

El precache no debe incluir `*.html` (`pwa: { injectManifest: { globPatterns: ['**/*.{js,css,woff2}'] } }`): un HTML precacheado se serviría sin pasar por la red. `pwa` reemplaza todo `injectManifest`, así que repetí ahí `globPatterns`.

## Oferta de instalación

```js
const { visible, disponible, modo, instalar, rechazar } = useOfertaInstalacion({ dias: 30 })
// "Instalar": if (await instalar() === 'instrucciones') mostrar "Compartir -> Agregar a inicio"
// "Ahora no": rechazar()
```

`visible` controla el aviso; `disponible`, una entrada permanente. En iOS no hay forma de saber si el usuario completó la instalación. Las rutas donde no ofrecer las decide el proyecto.

## Desactivar una PWA ya instalada

1. El servidor entrega en la misma URL (`/sw.js`, con `Cache-Control: no-cache`) el texto de `codigoSwBaja({ prefijos })`: reemplaza al anterior, borra las cachés y se desregistra.
2. La app, al saber que está apagada, llama `await desactivarPwa({ prefijos })` y no llama `registrarSW`.

`prefijos` reemplaza la lista por defecto (`CACHES_BAJA`: `workbox-precache`, `api-cache`, `share-target`, `greenborn-sin-conexion`); incluí los tuyos. El SW de baja no recarga las páginas; una pestaña abierta que ya mostraba el aviso de actualización puede recargarse una vez (comportamiento de `vite-plugin-pwa`). El ícono instalado no se puede quitar desde la web.

## Actualización

`registrarSW` avisa con `onActualizacion` y `actualizar()` aplica. Sumá `recargarSiFallaChunk()` en `main.js` para las pestañas que piden chunks de un despliegue anterior.

## Íconos

Defaults esperados en `public/`: `pwa-192x192.png`, `pwa-512x512.png`, `pwa-192x192-maskable.png`, `pwa-512x512-maskable.png`. Generarlos: `npm i -D sharp && npx greenborn-pwa-icons icono.svg public --bg=#212529` (maskable = ícono al 80% sobre fondo sólido).

Desde el servidor (`sharp` es peer opcional; también se puede inyectar con la opción `sharp`):

```js
import { generarIconos, TIPOS_ICONO } from '@greenborn/vue-greenborn-pwa/iconos'
const iconos = await generarIconos({ entrada: bufferLogo, fondo: '#212529', tipos: TIPOS_ICONO })
// [{ tipo: '192', archivo: 'pwa-192x192.png', tamano: 192, proposito: 'any', buffer }, ...]
```

Tipos: `192`, `512`, `192-maskable`, `512-maskable` (los 4 por defecto) y `apple-180` (opaco, para iOS).

## Checklist: la PWA no aparece en "Compartir" de Android

- Íconos PNG 192 y 512 (purpose any) en el manifest: sin ellos Chrome no genera la WebAPK.
- Reinstalar la app (el share target se registra al instalar/actualizar la WebAPK).
- HTTPS (o localhost) y service worker activo.
- `share_target` con `method POST`, `enctype multipart/form-data` y `accept` que incluya el tipo compartido.
- El SW debe atender el POST a `action` y responder con redirect 303.
