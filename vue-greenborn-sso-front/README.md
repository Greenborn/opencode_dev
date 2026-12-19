# @greenborn/vue-greenborn-sso-front

Cliente de **SSO (Single Sign-On)** para aplicaciones **Vue 3** que se integra con el servidor de autenticación de Greenborn (`https://auth.greenborn.com.ar`).

Replica el flujo de autenticación SSO del frontend de referencia (`GFC-Front`, Angular) y lo expone de forma idiomática para Vue:

- **Login con Google (OAuth)**
- Intercambio de token temporal por **bearer token**
- Verificación de sesión activa (`verify`)
- Cierre de sesión (`logout`)
- Componente **callback** reutilizable para `vue-router`
- **WebSocket complementario** (socket.io) con mensajes genéricos y callbacks por función

Sin dependencias de UI. JS plano (sin TypeScript), estados reactivos con `ref`/`computed`.

---

## Instalación

```bash
npm install @greenborn/vue-greenborn-sso-front
```

Requiere `vue@^3.3` y, si usas el componente `SsoCallback`, también `vue-router@^4`.

## Configuración

Crea un cliente y exponlo a la app mediante `installSso` (un solo punto de configuración):

```js
// main.js
import { createApp } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import { installSso } from '@greenborn/vue-greenborn-sso-front'
import App from './App.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: Home },
    { path: '/login-redirect', component: SsoCallbackPage },
  ],
})

const app = createApp(App)

installSso(app, {
  ssoBaseUrl: 'https://auth.greenborn.com.ar',
  ssoRedirect: '/login-redirect',
  nodeApiBaseUrl: 'https://gfc.api2.greenborn.com.ar/api/',
  wsUrl: 'http://localhost:5175',   // opcional: base del servidor para WebSocket
  wsPath: '/socket.io',             // opcional
})

app.use(router)
app.mount('#app')
```

| Opción            | Tipo   | Obligatoria | Descripción                                                            |
| ----------------- | ------ | ----------- | ---------------------------------------------------------------------- |
| `ssoBaseUrl`      | string | sí          | Base del servidor SSO, ej. `https://auth.greenborn.com.ar`              |
| `ssoRedirect`     | string | sí          | Ruta de la app que procesa el callback, ej. `/login-redirect`           |
| `nodeApiBaseUrl`  | string | no          | Base del API Node local, para verificar el perfil local (`user/sso-profile`) |
| `meEndpoint`      | string | no          | Ruta del perfil local para `fetchMe`, default `/user/me`                  |
| `loginEndpoint`   | string | no          | Ruta del login local para `loginLocal`, default `/login`                  |
| `wsUrl`           | string | no          | Base del servidor WebSocket (solo si se quiere la conexión complementaria) |
| `wsPath`          | string | no          | Ruta del socket, default `/socket.io`                                    |
| `storagePrefix`   | string | no          | Prefijo que reemplaza a `sso_` en las claves de `localStorage`. Si no se define, se usan las claves por defecto (`sso_bearer_token`, `sso_user_data`, ...). |
| `keyMap`          | object | no          | Nomenclatura personalizada por clave. `{ token?, user?, redirectUrl?, uniqueId? }`. Tiene prioridad sobre `storagePrefix`. |

### Claves de `localStorage` personalizadas

Por defecto el paquete usa las claves `sso_bearer_token`, `sso_user_data`, `sso_redirect_url` y `sso_client_unique_id`. Si tu aplicación ya maneja sesiones con otras claves, puedes adaptarlas sin perder sesiones activas:

```js
installSso(app, {
  ssoBaseUrl: 'https://auth.greenborn.com.ar',
  ssoRedirect: '/login-redirect',
  storagePrefix: 'app_mascotas_',          // reemplaza el prefijo sso_
  keyMap: {                                // anula clave por clave (prioridad sobre el prefijo)
    user: 'app_mascotas_user',
    uniqueId: 'app_mascotas_unique_id',
    redirectUrl: 'app_mascota_url_login_redirect',
  },
})
```

- Con `storagePrefix: 'app_mascotas_'`, la clave del token pasa a ser `app_mascotas_bearer_token`, la de usuario `app_mascotas_user_data`, etc. (reemplaza `sso_` por el prefijo).
- `keyMap` permite fijar el nombre exacto de cualquier clave individual.
- Sin ninguna de las dos opciones, el comportamiento es idéntico al de versiones previas (retrocompatible).

## Uso básico

### Iniciar sesión (login con Google)

```js
import { useSsoAuth } from '@greenborn/vue-greenborn-sso-front'

const sso = useSsoAuth()

function loginWithGoogle() {
  sso.login()
}
```

`login()` guarda la URL actual para redirigir de vuelta tras el callback y envía al usuario a `{ssoBaseUrl}/auth/google?...`.

> El login con **Google es opcional**. Si tu backend expone un login local (usuario/contraseña), puedes usarlo con `loginLocal()` en lugar de Google — ver más abajo.

### Iniciar sesión local (usuario/contraseña) — opcional

Requiere que el backend exponga el endpoint de login local (en `@greenborn/express-greenborn-sso-back`, la opción `localLogin`):

```js
const sso = useSsoAuth()

const result = await sso.loginLocal('miusuario', 'miclave')
// result: { success, user, bearer_token }
```

El front envía `POST {nodeApiBaseUrl}{loginEndpoint}` (default `/login`) con `{ username, password }`, guarda el bearer token y el usuario, y dispara el estado reactivo. A partir de ahí `sso.isAuthenticated`, `sso.user`, `sso.roles`, `sso.permisos`, etc. funcionan igual que con Google.

```vue
<template>
  <form @submit.prevent="submit">
    <input v-model="username" placeholder="Usuario" />
    <input v-model="password" type="password" placeholder="Contraseña" />
    <button>Entrar</button>
  </form>
</template>

<script setup>
import { ref } from 'vue'
import { useSsoAuth } from '@greenborn/vue-greenborn-sso-front'
const sso = useSsoAuth()
const username = ref('')
const password = ref('')
async function submit() {
  try {
    await sso.loginLocal(username.value, password.value)
  } catch (e) {
    alert(e.message)
  }
}
</script>
```

Si el login falla, el `Error` lanzado incluye `status` (HTTP), `code` (campo `code` de la respuesta, ej. `'ACCOUNT_SUSPENDED'` cuando el backend usa la opción `suspension` de `@greenborn/express-greenborn-sso-back`) y `data` (cuerpo completo de la respuesta, con los datos extra que devuelva el backend).

### Página callback

`SsoCallback` lee automáticamente `token` y `unique_id` de la query, intercambia el token temporal por el bearer token y verifica el perfil local. Emite `success`, `error` y `no-params`.

```vue
<template>
  <SsoCallback @success="onSuccess" @error="onError" />
</template>

<script setup>
import { SsoCallback } from '@greenborn/vue-greenborn-sso-front'

function onSuccess(result) {
  // result.exists: boolean
  // result.localUser / result.ssoEmail / result.bearer_token
  // Si exists es false, el usuario debe registrarse (se redirige a registerPath con ?email=, solo si el SSO entregó email).
}
</script>
```

Propiedades del componente:

| Prop             | Tipo    | Default       | Descripción                                                        |
| ---------------- | ------- | ------------- | ------------------------------------------------------------------ |
| `registerPath`   | string  | `/registro`   | Ruta a la que ir si el usuario no existe localmente (usuario nuevo) |
| `fallbackPath`   | string  | `/`           | Ruta por defecto tras un callback exitoso                           |
| `autoRedirect`   | boolean | `true`        | Si `false`, no redirige y deja que tu código maneje el resultado     |
| `config`         | object  | `{}`          | Config local (si no se usó `installSso`)                            |

### Verificar sesión

```js
const result = await sso.verifySession()
// result: { authenticated, user?, extended?, requireReauth? }
```

Si el token es inválido o requiere reautenticación, se limpia la sesión.

### Bootstrap de sesión (verificación al arrancar)

`bootstrap()` verifica la sesión contra el servidor **una única vez** al arrancar la app, para evitar mostrar el dashboard con datos cacheados de `localStorage` cuando el token ya está vencido:

```js
// En el guard del router, antes del primer render:
router.beforeEach(async (to) => {
  const sso = getSso()
  if (!verificada) {
    verificada = true
    await sso.bootstrap() // resuelve fetchMe() si hay token
  }
  if (to.meta.requiereAuth !== false && !sso.isAuthenticated.value) {
    return { name: 'login' }
  }
})

// En main.js, montar recién cuando la navegación inicial resolvió:
router.isReady().then(() => app.mount('#app'))
```

- Sin token: no hace red, marca `'invalid'` al instante.
- Con token: hace `fetchMe()`; si falla, limpia la sesión local.
- Es idempotente: llamadas concurrentes comparten la misma promesa.

```js
sso.sessionStatus.value // 'unknown' | 'verifying' | 'verified' | 'invalid'
sso.isReady.value       // true cuando la sesión ya fue verificada (o invalidada)
```

### Pantalla de carga (splash)

Componente exportado para cubrir el tiempo de verificación (evita el "flash" del dashboard antes del redirect a login):

```vue
<SsoSplash v-if="!sso.isReady.value" />
```

Props opcionales: `texto` (string, default `''`) y `fondo` (color CSS, default `'#212529'`). Spinner minimalista centrado, fullscreen, CSS puro sin dependencias. Para cubrir también la carga inicial de JS, puede agregarse un splash estático dentro de `<div id="app">` en `index.html` (Vue lo reemplaza al montar).

### Cerrar sesión

```js
await sso.logout()
```

Con `nodeApiBaseUrl` configurado, primero llama a `POST {nodeApiBaseUrl}{logoutEndpoint}?unique_id=...` con el bearer (opción `logoutEndpoint`, por defecto `/user/logout`; `false` o `''` la desactiva). El back desactiva el token local y, si la sesión es SSO, la revoca en el servidor SSO. Solo si la sesión no es de login local y el back no confirmó la revocación (`data.sso !== true`), falló o no existe, llama directamente a `{ssoBaseUrl}/auth/logout`. Un token de login local nunca se envía al SSO. Cada llamada tiene un máximo de 5 s y la sesión del navegador se limpia siempre; los errores se registran con `console.error` sin el token.

### Estado reactivo

```js
const sso = useSsoAuth()

sso.isAuthenticated.value // booleano reactivo
sso.currentUser.value     // objeto usuario reactivo (o null)
sso.accessToken.value     // bearer token reactivo (o null)
```

## RBAC (roles y permisos)

Si el backend local usa el esquema de roles/permisos (por ejemplo, `@greenborn/express-greenborn-sso-back` con `rbac: true`, o el RBAC de `sistema-gestion-interno`), el front expone helpers reactivos derivados de `user.roles`/`user.permisos`:

```js
const sso = useSsoAuth()

sso.roles.value                    // string[] — p. ej. ['USUARIO']
sso.permisos.value                 // string[] — p. ej. ['proyectos.ver']
sso.esAdmin.value                  // boolean — true si 'ADMIN' está en roles
sso.tienePermiso('proyectos.ver')  // boolean — comprueba un permiso
```

Los roles/permisos se capturan en el callback (vía `user/sso-profile`) y también puedes **refrescar** el perfil local para actualizarlos:

```js
await sso.fetchMe()
// o, si el backend no usa la ruta default:
await sso.fetchMe('https://api.ejemplo.com/api/')
```

`fetchMe` hace `GET {nodeApiBaseUrl}{meEndpoint}` con el bearer token y el `unique_id` en la query (default `/user/me`), actualiza `sso.user` y dispara `refreshState()`.

## Helpers

```js
sso.getToken()                // string | null
sso.getUser()                 // object | null
sso.isSSOSession()            // boolean
sso.getUniqueId()             // id de cliente persistido en localStorage
sso.getAndClearRedirectUrl()  // URL guardada antes del login (y la limpia)

// RBAC
sso.roles.value               // string[]
sso.permisos.value            // string[]
sso.esAdmin.value             // boolean
sso.tienePermiso('x.ver')     // boolean
sso.fetchMe(baseUrl?)         // Promise<result> — refresca el perfil local

// Login local (opcional, alternativa a Google)
sso.loginLocal(username, password) // Promise<result>
```

## WebSocket complementario (socket.io)

Conexión persistente y autenticada con el bearer token SSO, con mensajes genéricos y callbacks por función (Pub/Sub + ACK). Es **opcional**: si no se define `wsUrl`, no se establece ninguna conexión.

### Uso

```js
const sso = useSsoAuth();
// o, más directo:
import { useSsoSocket } from '@greenborn/vue-greenborn-sso-front';
const socket = useSsoSocket();
```

- **Auto conectar/desconectar**: se conecta al autenticarse y se desconecta al hacer logout/expirar sesión. También puedes llamar `connectSocket()` / `disconnectSocket()` manualmente.
- Estado reactivo: `socket.connected` (ref booleana) y `socket.socketError`.
- **Emitir con ack** (invoca una función en el back y espera respuesta):

```js
const res = await sso.socket.emit('echo', { hola: 'mundo' });
// con callback explícito:
sso.socket.emit('echo', { hola: 'mundo' }, (res) => console.log(res));
```

- **Recibir** (handler por función):

```js
sso.socket.on('ping', (data) => console.log('ping', data));
```

- API del composable: `emit`, `on`, `off`, `once`, `connect`, `disconnect`, `client`.
- Contraparte de backend: `@greenborn/express-greenborn-sso-back` → `sso.attachSocket(server)`.

## Autoactualización PWA

`useAutoUpdatePwa` detecta y aplica una build nueva cuando la app corre como PWA con `vite-plugin-pwa` (`registerType: 'prompt'`, estrategia `generateSW` **o** `injectManifest`). El paquete **no registra el service worker**: solo coordina el aviso de actualización y la recarga sin quedarse en una versión vieja cacheada.

Requisitos en el proyecto consumidor:

- Con `injectManifest`, el `sw.js` propio debe escuchar `SKIP_WAITING` (con `generateSW` ya viene incluido):
  ```js
  self.addEventListener('message', (event) => {
    if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
  })
  ```
- (Recomendado) `public/version.json` con `{ "version": "x.y.z" }` regenerado en cada build (p. ej. `node scripts/generate-version.js && vite build`), para detectar versiones nuevas aunque el SW todavía no las haya descargado.
- Servidor: `index.html`, `sw.js` y `version.json` con `Cache-Control: no-store`; `/assets/` con `immutable`.

Uso:

```js
// main.js
import { registerSW } from 'virtual:pwa-register'
import { useAutoUpdatePwa } from '@greenborn/vue-greenborn-sso-front'
import { version as buildVersion } from '../package.json'

const autoUpdate = useAutoUpdatePwa({
  versionUrl: '/version.json',   // null para desactivar el polling por versión
  currentVersion: buildVersion,
  checkIntervalMs: 5 * 60 * 1000, // default: 5 minutos
  autoApplyOnHidden: false,       // true: aplica sola al pasar la pestaña a 2do plano
})

registerSW({
  immediate: true,
  onNeedRefresh: autoUpdate.marcarActualizacionDisponible,
  onNeedReload: autoUpdate.recargar, // una sola recarga, con ?v=
})
autoUpdate.iniciarPolling()
```

En el componente del aviso: `autoUpdate.updateAvailable` (mostrar), `autoUpdate.actualizando` (deshabilitar el botón) y `autoUpdate.aplicarActualizacion()` (al click).

`aplicarActualizacion()` hace `registration.update()`, espera a que el SW nuevo se instale, le envía `SKIP_WAITING`, espera su activación (tope 30 s) y recarga con `?v=timestamp` para no caer en un `index.html` cacheado. Con `autoApplyOnHidden: true` se aplica sola al ocultarse la pestaña.

Helpers sueltos para quien no use el composable: `activarSwNuevo()` y `recargarConVersion()`.

> 1.9.0: `aplicarActualizacion()` ya no depende de `registrarActualizacionSw` (queda como no-op por compatibilidad).

## Exports

| Export              | Descripción                                     |
| ------------------- | ----------------------------------------------- |
| `useSsoAuth`        | Composable con estado reactivo + acciones       |
| `installSso(app, c)`| Provee la config y el store a toda la app        |
| `useSsoSocket`      | Composable de la conexión WebSocket complementaria |
| `useAutoUpdatePwa`  | Composable de autoactualización PWA (ver sección arriba) |
| `createSsoClient(c)`| Cliente SSO puro (framework-agnostic)           |
| `createSocketClient(c)`| Cliente socket.io puro (framework-agnostic)  |
| `SsoCallback`       | Componente callback para `vue-router`            |
| `SsoSplash`         | Pantalla de carga mientras se verifica la sesión |
| `SSO_TOKEN_KEY` …   | Constantes de claves de `localStorage`           |

## Demo

```bash
npm install
npm run dev
```

La demo corre en el puerto **5175** (`http://localhost:5175`).

## Build

```bash
npm run build
```

Genera `dist/` con los formatos ES y UMD (listo para publicar en npm; `prepublishOnly` compila automáticamente).

## Licencia

MIT

## Preferencias de usuario

El cliente expone las preferencias guardadas en el back (`/user/preferencias`, requiere `nodeApiBaseUrl`):

- `obtenerPreferencias()` → `{ clave: valor }`
- `guardarPreferencia(clave, valor)`
- `eliminarPreferencia(clave)`

`useSsoAuth()` devuelve además `preferencias: { leer, guardar, eliminar }`, compatible con la prop `preferencias` de `@greenborn/vue-greenborn-crud` para guardar anchos, orden y columnas visibles por usuario:

```vue
<CrudModulo :preferencias="sso.preferencias" ... />
```

Opción de configuración `preferenciasEndpoint` (default `/user/preferencias`).
