# @greenborn/vue-greenborn-pwa

PWA reusable para Vue 3 + Vite: manifest completo, service worker base (precache, `SKIP_WAITING`, Web Share Target, cache de `/api/`), composables de registro/instalación/contenido compartido y CLI de íconos. Agnóstico de Pinia, SSO y modal-manager. El push (Web Push) va aparte en `@greenborn/vue-greenborn-notificaciones` y se compone con la opción `extender`.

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
- `iniciarSw(self, { manifest (self.__WB_MANIFEST, obligatorio), shareTarget, apiCache: false | {prefix, cacheName}, extender })`.
- `registrarSW({ onActualizacion, onRecargar })` -> `{ actualizar() }`.
- `useInstalacionPwa()` -> `{ puedeInstalar, instalada, instalar }` (refs).
- `instalarPwa({ confirmarNoChrome })`: si el navegador es Android distinto de Chrome, llama `confirmarNoChrome({ texto })` antes del prompt (el proyecto muestra su modal; devolver `true` para seguir, `false` para cancelar). `TEXTO_AVISO_NO_CHROME` trae el texto recomendado.
- `esAndroidNoChrome()` -> boolean (heurística por user agent / `userAgentData`).
- `leerCompartido({ action })` -> `{ texto, archivos: [{blob, nombre, url}] }`; `limpiarCompartido()`.
- `GbPwaBanner` (props `visible, texto, boton`; evento `accion`).

## Íconos

Defaults esperados en `public/`: `pwa-192x192.png`, `pwa-512x512.png`, `pwa-192x192-maskable.png`, `pwa-512x512-maskable.png`. Generarlos: `npm i -D sharp && npx greenborn-pwa-icons icono.svg public --bg=#212529` (maskable = ícono al 80% sobre fondo sólido).

## Checklist: la PWA no aparece en "Compartir" de Android

- Íconos PNG 192 y 512 (purpose any) en el manifest: sin ellos Chrome no genera la WebAPK.
- Reinstalar la app (el share target se registra al instalar/actualizar la WebAPK).
- HTTPS (o localhost) y service worker activo.
- `share_target` con `method POST`, `enctype multipart/form-data` y `accept` que incluya el tipo compartido.
- El SW debe atender el POST a `action` y responder con redirect 303.
