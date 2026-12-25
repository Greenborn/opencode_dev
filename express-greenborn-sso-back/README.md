# @greenborn/express-greenborn-sso-back

Autenticación **SSO (Single Sign-On)** para backends **Express/Node.js** que se integra con el servidor de autenticación de Greenborn (`https://auth.greenborn.com.ar`).

Generaliza el código de autenticación del backend de referencia (`GFC-Back`) y lo expone como un paquete reutilizable, con **inyección de dependencias** (knex, logger, caché) y **agnóstico del esquema de base de datos**. Funciona como contraparte de backend de [`vue-greenborn-sso-front`](https://github.com/Greenborn/opencode_dev/tree/main/vue-greenborn-sso-front).

Incluye:

- **`authMiddleware`** — valida tokens locales y SSO, sincroniza el usuario y maneja reautenticación/renovación.
- **`authMiddlewareOptional`** — variante que nunca falla si falta el token.
- **`router`** — router Express con `GET /me`, `GET /sso-profile` y `POST /register` (desactivable con `register: false`).
- **Rate limiting por IP** — protege el login local y la validación de tokens contra fuerza bruta (3 intentos fallidos cada 5 minutos por defecto).
- **`securityMiddleware`** — middleware Helmet pre-configurado con HSTS, CSP, frameguard, XSS protection y más.
- Helpers expuestos: `syncSsoUser`, `resolveSsoRole`, `verifySsoToken`, `extendSsoSession`, `normalizeUniqueId`.

---

## Instalación

```bash
npm install @greenborn/express-greenborn-sso-back
```

Requisitos: Node.js ≥ 18, Express `^4`, y una instancia de **Knex** configurada.

## Uso básico

```js
import { createSsoAuth } from '@greenborn/express-greenborn-sso-back';
import express from 'express';
import knex from 'knex';

const db = knex({ /* conexión a tu base de datos */ });

const sso = createSsoAuth({
  knex: db,                                   // obligatorio (inyectado, no usa global.knex)
  ssoBaseUrl: process.env.URL_AUTH_SERVICE,   // default: https://auth.greenborn.com.ar
  ssoRoleMap: process.env.SSO_ROLE_MAP,       // default: env SSO_ROLE_MAP
  defaultRoleId: 3,                           // rol por defecto (Concursante)
  rbac: true,                                 // opcional: esquema de roles/permisos M2M
  logger: console,
});

const app = express();
app.use(express.json());

// Router SSO completo: /me, /sso-profile, /register
app.use('/api/user', sso.router);

// Protege tus propias rutas
app.get('/api/protected', sso.authMiddleware, (req, res) => {
  res.json({ user: req.user });
});

app.listen(3000);
```

## Opciones de `createSsoAuth`

| Opción | Tipo | Default | Descripción |
|--------|------|---------|-------------|
| `knex` | object | **obligatorio** | Instancia de Knex. Reemplaza `global.knex`. |
| `ssoBaseUrl` | string | `https://auth.greenborn.com.ar` | Base del servidor SSO (antes `URL_AUTH_SERVICE`). |
| `ssoRoleMap` | object \| string | env `SSO_ROLE_MAP` | Mapa `{email: role_id, "*@dominio": role_id}`. |
| `defaultRoleId` | number | `3` | Rol asignado cuando no hay match en el mapa. |
| `ssoTimeoutMs` | number | `5000` | Timeout de llamadas al SSO. |
| `cache` | object | `new MemoryCache()` | Caché de tokens (inyectable, API `get/set/delete`). |
| `cacheTtlMs` | number | `12h` | TTL de la caché de tokens. |
| `cacheStaleMaxMs` | number | sin plazo | Desde 1.18.0. Tiempo máximo que se aceptan los datos cacheados sin una validación real contra el SSO. Ver [Caché y reautenticación](#caché-y-reautenticación). |
| `roleSync` | `"always"` \| `"on-create"` | `"always"` | Desde 1.18.0. Con `rbac`, cuándo se asigna el rol de `ssoRoleMap`. Ver [Comportamiento con `rbac`](#comportamiento-con-rbac). |
| `autoProvision` | boolean | `true` | Desde 1.18.0. Con `false` no se crean usuarios locales: quien no existe recibe `403 SSO_USER_NOT_LINKED`. |
| `logger` | object | `console` | `{ error, warn, log }`. Reemplaza `LogOperacion`. |
| `tables` | object | ver abajo | Nombres de tablas/columnas. |
| `sensitiveFields` | string[] | ver abajo | Campos a filtrar en respuestas. |
| `findLocalUserByToken` | fn | interna | Valida un token local. Reemplazable. |
| `createUserFromSso` | fn | interna | Hook de mapeo SSO → DB. |
| `ssoIdLink` | boolean \| object | `null` | Vincula por **id del SSO** las respuestas sin email (apps `id_only`). Ver [Respuestas sin email](#respuestas-del-sso-sin-email-id_only). |
| `register` | boolean | `true` | Monta `POST /register`. Con `false` la ruta no existe (404). Ver [Registro](#registro-post-register). |
| `sendReauthHeader` | boolean | `true` | Emite header `X-New-Token` al renovar sesión. |
| `ssoClient` | object | interno | Cliente HTTP SSO (`{ verifyToken, extendSession, logout }`), útil para testear. |
| `rbac` | boolean \| object | `false` | Habilita el modo RBAC M2M (esquema de roles/permisos). Ver abajo. |
| `localLogin` | boolean \| object | `null` | Habilita el **login local** (usuario/contraseña) como alternativa a Google. Ver abajo. |
| `activityLog` | boolean \| object | `false` | Habilita el **registro de actividad** en todas las rutas autenticadas. Ver abajo. |
| `rateLimit` | boolean \| object | `true` | Rate limit por IP de intentos fallidos de login y de tokens. Ver abajo. |
| `security` | object | `{}` | Configuración de `securityMiddleware` (Helmet). Ver abajo. |
| `loginAlerts` | boolean \| object | `false` | Envía una alerta a SGI por cada login inválido. Ver "Alertas de login inválido". |

### `tables` por defecto

```js
{
  user: 'user',
  userTokens: 'user_tokens',
  profile: 'profile',
  accessTokenField: 'access_token',   // fallback legacy
  activeTokensField: 'is_active',
  lastUsedAtField: 'last_used_at',
  tokenField: 'token',
  expiresAtField: 'expires_at',
}
```

### `sensitiveFields` por defecto

```js
['password_hash', 'access_token', 'password_reset_token', 'sign_up_verif_code', 'sign_up_verif_token', 'updated_at']
```

## Preferencias de usuario (`sso.preferencias` y `/preferencias`)

Almacén clave/valor por usuario (tabla `gb_sso_preferencias`, migración `20260822000000_create_gb_sso_preferencias.js`; ejecutar `knex migrate:latest`). Los valores se guardan como JSON.

Rutas del router (requieren `authMiddleware`; el usuario sale de `req.user`):

| Método | Ruta | Cuerpo | Respuesta |
|--------|------|--------|-----------|
| GET | `/preferencias` | — | `{ success, data: { clave: valor, ... } }` |
| PUT | `/preferencias/:clave` | `{ valor }` | `{ success, data: { clave, valor } }` (400 si falta `valor`) |
| DELETE | `/preferencias/:clave` | — | `{ success, data: { clave, eliminada } }` |

Uso en servidor:

```js
await sso.preferencias.guardar(userId, 'tabla.productos', { columnas: [] });
const valor = await sso.preferencias.leer(userId, 'tabla.productos'); // undefined si no existe
const todas = await sso.preferencias.obtenerTodas(userId);
await sso.preferencias.eliminar(userId, 'tabla.productos');
```

Opción `preferencesTable` para cambiar el nombre de la tabla. Las claves admiten hasta 191 caracteres.

## Middlewares

### `authMiddleware`
1. Extrae el `Bearer` token (401 si falta).
2. **Token local**: valida contra la tabla de tokens (o fallback `access_token`) y carga el usuario.
3. **Caché**: si el token SSO ya fue validado, reutiliza el resultado.
4. **SSO verify**: `GET {ssoBaseUrl}/auth/verify?unique_id=...` con el bearer token.
5. **Errores**:
   - sin `unique_id` → `400`.
   - `TOKEN_EXPIRED` / `INVALID_TOKEN` / `401` / `require_reauth` → intenta renovar con `POST /auth/extend`; si falla, responde `401 { require_reauth: true }`.
   - SSO no disponible → `500`.
6. En reautenticación exitosa emite el header `X-New-Token` con el nuevo bearer.

> Cuando el token SSO es válido y el usuario **no existe** localmente, se crea automáticamente (perfil + usuario) con el rol del mapa.

Con `autoProvision: false` no se crea: responde `403 { error: 'SSO_USER_NOT_LINKED' }` (las rutas opcionales siguen como anónimo, `POST /register` también responde `403` y el socket rechaza la conexión). Con `createUserFromSso`, el hook solo se llama si ya hay un usuario con ese email; no se llama a `ssoIdLink.createUser`.

### `authMiddlewareOptional`
Igual que `authMiddleware` pero nunca responde con error por falta de token o `unique_id`; solo autentica si puede.

## Router (`sso.router`)

Monta un router Express con:

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/me` | `authMiddleware` | Devuelve el usuario autenticado (filtra campos sensibles). |
| GET | `/sso-profile` | manual | Verifica el token SSO y busca el usuario local por email (`{ success, exists, user }`). |
| POST | `/register` | manual | Registro SSO: exige token SSO y `unique_id`, y crea el usuario con el email verificado por el SSO. Ver [Registro (`POST /register`)](#registro-post-register). |
| POST | `/logout` | `authMiddleware` | Cierra la sesión. Si la sesión es SSO revoca tokens de Google vía `/auth/logout` del servicio SSO; además desactiva el token local en `user_tokens`. Requiere `unique_id` en query param cuando la sesión es SSO. Responde `{ success, message, data: { local, sso } }`. |

> `/sso-profile` y `/register` están cubiertos por el rate limit de tokens (ver [Rate limiting](#rate-limiting-anti-fuerza-bruta)). Si el SSO rechaza el token (`401`/`403`) responden `401 { success: false, message: 'Token SSO inválido' }`.

Ejemplo de respuesta `/me`:

```json
{
  "success": true,
  "user": { "id": 4, "username": "lucho.2012.tandil", "email": "lucho@...", "role_id": 3, "profile_id": 31, "status": 1 }
}
```

## Registro (`POST /register`)

Exige siempre `Authorization: Bearer <token SSO>` y `unique_id` (en el body o en la query). El token se verifica con el SSO y de ahí salen el email y el id del usuario: del body solo se toma el nombre visible (`name`, o `username` si falta).

| Caso | Respuesta |
|------|-----------|
| Sin token | `401` |
| Sin `unique_id` | `400` |
| Token inválido | `401 { message: 'Token SSO inválido' }` (con `SESSION_EXPIRED`/`SESSION_NOT_FOUND`: `require_reauth: true`) |
| `email` del body distinto al del SSO (sin mayúsculas ni espacios) | `403 { error: 'EMAIL_MISMATCH' }`, no crea nada |
| Usuario ya existente (se comprueba después de verificar el token) | `409` |
| SSO sin email (`id_only`) | Ver [Respuestas del SSO sin email](#respuestas-del-sso-sin-email-id_only) |
| Alta correcta | `201 { success, user }` |

- `email` en el body es opcional; si viene, solo se usa para comprobar que coincide.
- `createUserFromSso` recibe el usuario verificado completo (con su `id` del SSO) y `name` con el nombre elegido. Rol, id y otros campos del body se ignoran; el rol sale de `ssoRoleMap` según el email verificado.
- El campo `sso` del body ya no tiene efecto.
- Para no exponer la ruta: `createSsoAuth({ ..., register: false })` (por defecto `true`). Responde `404`.

> **Cambio incompatible:** antes, sin `sso: true` se creaban usuarios sin autenticar y con `sso: true` no se comparaba el email del token con el del body. Los clientes deben enviar el bearer token y `unique_id` siempre; quien usaba la ruta sin token debe pasar a `register: false` o a un registro propio.

## Respuestas del SSO sin email (`id_only`)

El SSO puede devolver solo `user: { id }`: siempre en apps con privacidad `id_only` y, en cualquier app, para sesiones creadas antes de que el SSO guardara la app de origen.

Con una respuesta sin email el paquete **no sincroniza por email**, no llama a `createUserFromSso` y no pisa en caché los datos completos ya conocidos.

| Situación | Resultado |
|-----------|-----------|
| Hay datos completos en caché para ese token y `unique_id` | Se usan los cacheados. |
| Sin caché y sin `ssoIdLink` | `401 { error: 'SSO_USER_DATA_MISSING', require_reauth: true }` (no cuenta para el rate limit). |
| Con `ssoIdLink` y usuario vinculado | Autenticado. |
| Con `ssoIdLink`, sin usuario y con `createUser` | Se crea con `createUser`. |
| Con `ssoIdLink`, sin usuario ni `createUser` | `403 { error: 'SSO_USER_NOT_LINKED' }`. |

Solo para apps `id_only`:

```js
const sso = createSsoAuth({
  knex: db,
  ssoIdLink: {
    field: 'sso_id',  // default: columna propia y única en la tabla de usuarios
    // Alta opcional; debe guardar ssoUser.id en esa columna y devolver el usuario
    createUser: async (ssoUser, ctx) => {
      const [id] = await ctx.knex('user').insert({
        username: `sso_${ssoUser.id}`,
        sso_id: ssoUser.id,
        role_id: 3,
        status: 1,
      });
      return ctx.knex('user').where({ id }).first();
    },
    // findUser: async (ssoId, ssoUser, ctx) => ...  // reemplaza la búsqueda por columna
  },
});
```

- **El id del SSO no es el id local.** `field` no puede ser la clave primaria. El paquete no crea la columna: agregala con una migración propia (con índice único) y completala para los usuarios existentes.
- `SSO_ROLE_MAP` es por email y no aplica sin email: asigná el rol en `createUser` (con `rbac`, también en `usuarios_roles`).
- `ssoIdLink: true` equivale a `{ field: 'sso_id' }`.
- `/sso-profile` busca por id del SSO y no crea usuarios. `/register` sin email busca por id del SSO: sin `ssoIdLink` responde `401 SSO_USER_DATA_MISSING`; con `ssoIdLink` y sin `createUser`, `403 SSO_USER_NOT_LINKED`.

## Caché y reautenticación

- La caché solo se usa si el `unique_id` coincide, y cada acierto se revalida con `/auth/extend` antes de responder. Desde 1.18.0 es un rechazo: `200` con `success: false`, `SESSION_EXPIRED`/`SESSION_NOT_FOUND`, `require_reauth`, o un `4xx` distinto de `408`/`429`. En ese caso se borra la entrada y se responde `401` con `require_reauth: true`. Ante una falla transitoria (red, `408`, `429`, `5xx`) se usan los datos cacheados.
- Por defecto no hay un máximo para el uso de datos cacheados mientras el SSO falle. Con `cacheStaleMaxMs` (por ejemplo `15 * 60 * 1000`) el plazo se cuenta desde la última validación real y no se renueva con el uso; vencido, se verifica contra el SSO y, si sigue caído, responde `500` sin cerrar la sesión. Las entradas de una caché propia deben conservar el campo `validatedAt`.
- `SESSION_EXPIRED` y `SESSION_NOT_FOUND` obligan a iniciar sesión de nuevo (`require_reauth: true`).
- `POST /logout` borra la entrada de caché. La caché es por proceso: con varias instancias, las demás la descartan al revalidar.
- Un token SSO sin `unique_id` responde `400` aunque esté cacheado.
- En el WebSocket, `connect_error` trae `err.data.require_reauth` cuando hay que volver a iniciar sesión.

## Mapeo de roles (`SSO_ROLE_MAP`)

```env
# .env
# 1=Administrador, 2=Delegado, 3=Concursante
SSO_ROLE_MAP={"admin@greenborn.com.ar":1,"*@delegados.greenborn.com.ar":2}
```

Reglas:
1. **Match exacto**: `admin@greenborn.com.ar` → role `1`.
2. **Match por dominio** (prefijo `*`): `*@delegados...` → cualquier email que termine en ese dominio obtiene ese role.
3. **Sin match** → `defaultRoleId` (por defecto `3`).
4. **Variable ausente/inválida** → `defaultRoleId`.

## Integración con `vue-greenborn-sso-front`

Los endpoints que consume el frontend son justamente los que expone este router:

| Frontend (`useSsoAuth`) | Backend (este paquete) |
|--------------------------|-------------------------|
| `user/sso-profile?unique_id=...` | `GET /sso-profile` |
| `user/me` | `GET /me` |
| `user/logout?unique_id=...` | `POST /logout` |

## Modo RBAC (roles y permisos M2M)

Por defecto el paquete usa el modelo *legacy* de un solo rol por usuario (columna `user.role_id`), como en `GFC-Back`. Para usar el **mismo esquema de roles y permisos** de `sistema-gestion-interno`, activa la opción `rbac`:

```js
const sso = createSsoAuth({
  knex: db,
  rbac: true, // usa el esquema M2M de roles/permisos
});
```

Con `rbac: true` el paquete espera (y sincroniza) estas tablas, coincidiendo con el esquema de sgi:

```
usuarios  (id, ...)
roles     (id, nombre, ...)
permisos  (id, nombre, ...)
usuarios_roles  (usuario_id, rol_id)          -- M2M usuario <-> rol
roles_permisos  (rol_id, permiso_id)          -- M2M rol <-> permiso
```

Los nombres de tablas/columnas son configurables:

```js
rbac: {
  rolesTable: 'roles',
  permissionsTable: 'permisos',
  userRolesTable: 'usuarios_roles',
  rolePermissionsTable: 'roles_permisos',
  userIdCol: 'usuario_id',
  roleIdCol: 'rol_id',
  permissionIdCol: 'permiso_id',
  roleNameCol: 'nombre',
  permissionNameCol: 'nombre',
  userPk: 'id',
}
```

### Comportamiento con `rbac`
- Al sincronizar un usuario SSO (nuevo o existente) se enlaza al rol resuelto por `SSO_ROLE_MAP` vía `usuarios_roles` (sin tocar un `role_id` único).
- Con `roleSync: "always"` (por defecto) el rol se vuelve a agregar en cada petición: quitarlo con `updateUser` no tiene efecto mientras el mapa (o `defaultRoleId`) lo asigne.
- Con `roleSync: "on-create"` el rol se asigna solo al crear el usuario; después mandan los roles de la base. No aplica a `createUserFromSso` ni a `ssoIdLink.createUser`, que gestionan sus propios roles.
- En ningún modo se retiran roles cuando cambia el mapa.
- `GET /me` y `GET /sso-profile` devuelven `roles[]` y `permisos[]` (arrays de nombres) además del usuario, el mismo contrato que consume el frontend de sgi.

### Autorización por permiso y rol

```js
// Requiere todos los permisos listados (modo RBAC: lee usuarios_roles/roles_permisos)
app.get('/api/projects', sso.authMiddleware, sso.requirePermission('proyectos.ver', 'proyectos.editar'), handler);

// Requiere al menos uno de los roles
app.get('/api/admin', sso.authMiddleware, sso.requireRole('ADMIN'), handler);
```

> Sin `rbac`, `requireRole` compara contra `role_id` y `requirePermission` falla (no existen permisos en el esquema legacy); por eso `requirePermission` se recomienda únicamente con `rbac`.

### Gestión administrativa de usuarios (`deleteUser` / `updateUser`)

Con `rbac` configurado, `sso` expone dos funciones para borrar o modificar usuarios desde los propios endpoints del consumidor, reutilizando la limpieza de relaciones RBAC (`usuarios_roles`) para no dejar FKs huérfanas:

```js
const sso = createSsoAuth({
  knex,
  tables: { user: 'usuarios' },
  rbac: true,
  adminRoles: ['administrador'], // o: isUserAdmin: async (actorId, ctx) => { ... }
});

app.delete('/user/delete_one', requireLogin, requirePermission('usuarios.eliminar'), async (req, res) => {
  const actorId = req.session.u_data.id;
  await sso.deleteUser(req.body.id, { actorId });
  res.json({ ok: true });
});
```

Ambas funciones **exigen `actorId`** y verifican que sea administrador antes de tocar la base: por `adminRoles` (array de nombres de rol, resuelto vía `resolveUserRoles`) o por una función custom `isUserAdmin(actorId, ctx)`. Si no se configura ninguno de los dos, las funciones **fallan cerrado** (lanzan error), nunca dejan pasar por defecto. Esto hace que adoptar la función sea explícito: si no las llamás, actualizar la versión del paquete no cambia nada en tu proyecto.

Este chequeo es una **defensa adicional**, no sustituye el control de acceso a nivel de ruta (`requirePermission`/middleware propio del consumidor): seguí protegiendo la ruta igual que antes.

- `deleteUser(userId, { actorId, allowSelfDelete })`: desactiva sus tokens locales, borra las filas de `usuarios_roles` del usuario y luego el usuario, en una transacción (desde 1.18.0; si la tabla de tokens no existe o no tiene `user_id` y la columna de activo, se omite ese paso y se registra). Lanza error si `userId` no existe (`USER_NOT_FOUND`), o si `actorId === userId` y no se pasó `allowSelfDelete: true` (`SELF_DELETE_NOT_ALLOWED`).
- `updateUser(userId, data, { actorId })`: actualiza los campos simples de `data` en la tabla de usuarios; si `data.roles` es un array, reemplaza por completo las filas de `usuarios_roles` de ese usuario. Devuelve el usuario actualizado.

`deleteUser` no revoca la sesión en el servidor SSO: con `autoProvision: true` (por defecto) la siguiente petición con ese token vuelve a crear la cuenta. Para cortar el acceso usá `suspendUser` (ver [Suspensión de cuentas](#suspensión-de-cuentas--opcional)) o `autoProvision: false`. `updateUser` no toca los tokens y no es atómica.

Códigos de error (`err.code`): `MISSING_ACTOR_ID`, `ADMIN_CHECK_NOT_CONFIGURED`, `FORBIDDEN_NOT_ADMIN`, `USER_NOT_FOUND`, `SELF_DELETE_NOT_ALLOWED`, `RBAC_NOT_CONFIGURED`, `INVALID_ROLES`.

### Mapeo de usuario SSO → sgi
La tabla `usuarios` de sgi **no tiene email** y su auth es JWT local. Para integrar, proporciona el hook `createUserFromSso` en el proyecto consumidor (por ejemplo, mapeando `ssoUser.email` a `username` y asignando el rol por mapa), sin modificar el esquema de sgi:

```js
createUserFromSso: async (ssoUser, ctx) => {
  // ... crear/actualizar el usuario en tu tabla y enlazar rol en usuarios_roles
}
```

## Login local (usuario/contraseña) — opcional

El login **SSO con Google es opcional**. Puedes usarlo solo como autenticador de tokens, o bien habilitar un **login local** (`POST {endpoint}`) que valida usuario/contraseña contra tu tabla y emite un bearer token local (el mismo que acepta `authMiddleware` vía `findLocalUserByToken`).

```js
const sso = createSsoAuth({
  knex: db,
  localLogin: {
    endpoint: '/login',              // default
    passwordField: 'password_hash',  // columna con el hash de la contraseña
    tokenTtlMs: 8 * 60 * 60 * 1000,  // opcional: expiración del token local
    verifyPassword: async (password, hash) => bcrypt.compare(password, hash),
  },
});
```

- Con `localLogin: true` se usan los defaults (columna `password_hash`) — necesitarás proveer `verifyPassword`.
- Para lógica de validación personalizada (buscar por otro campo, hashing propio, etc.) usa `handler(username, password, ctx)`:

```js
localLogin: {
  handler: async (username, password, ctx) => {
    const user = await ctx.knex('usuarios').where({ username }).first();
    if (!user || !(await checkPassword(password, user.password))) return null;
    return user;
  },
}
```

- El endpoint responde `{ success: true, data: { token, user } }` (filtra campos sensibles). Si en modo RBAC, `user` incluye `roles[]`/`permisos[]`.
- El token emitido se guarda en la tabla de tokens (`user_tokens` por defecto), por lo que `authMiddleware` lo acepta igual que un token local.

### Validación de tokens locales

El validador por defecto exige que el token esté activo y sin vencer (`expires_at` nulo o futuro).

- **SQLite** (desde 1.17.1): el vencimiento se compara con la fecha de la aplicación, en el mismo formato en que el paquete la guarda (milisegundos). Un `expires_at` escrito por la aplicación como texto (por ejemplo ISO o `CURRENT_TIMESTAMP`) se rechaza. Hasta 1.17.0 la consulta fallaba y el login local no validaba la sesión.
- **Otros motores:** se compara con `NOW()`.
- El campo legacy `access_token` solo se consulta si la consulta de tokens da error; el error se registra con `logger.error` (sin el token).

### Vincular cuentas locales con el SSO sin permitir la toma de cuentas

El SSO se vincula con el usuario local **por email**. Si tu aplicación permite registrar cuentas con contraseña, alguien puede registrar un email ajeno antes que su dueño. Con `createUserFromSso(ssoUser, ctx)` (reemplaza la sincronización por defecto) podés anular la contraseña y las sesiones previas cuando el email local no estaba verificado. Las columnas como `email_verified_at` son de tu aplicación:

```js
createUserFromSso: async (ssoUser, ctx) => {
  const user = await ctx.knex('user').where({ email: ssoUser.email }).first();
  if (!user) return crearUsuario(ssoUser, ctx); // tu alta
  if (!user.email_verified_at) {
    await ctx.knex.transaction(async (trx) => {
      await trx('user').where({ id: user.id }).update({ password_hash: null, email_verified_at: new Date() });
      await trx('user_tokens').where({ user_id: user.id }).update({ is_active: false });
    });
    ctx.socketRegistry?.disconnectUser(user.id, { code: 'SESSION_REVOKED', message: 'La sesión ya no es válida' });
  }
  return ctx.knex('user').where({ id: user.id }).first();
}
```

El hook se ejecuta en cada petición autenticada por SSO, así que debe ser idempotente. Tu `verifyPassword` tiene que devolver `false` si el hash es nulo.

> Sin `localLogin` no se expone la ruta `/login` y el paquete solo valida tokens (SSO y/o locales).

## Suspensión de cuentas — opcional

Con la opción `suspension` el paquete bloquea cuentas suspendidas:

```js
const sso = createSsoAuth({
  knex: db,
  adminRoles: ['ADMIN'],
  suspension: {
    field: 'suspended_at',                       // default: columna con la fecha de suspensión (null = activa)
    onSuspended: async (user, ctx) => ({ telefono_contacto: '+54...' }), // opcional: datos extra para el cliente
  },
});
```

- `POST /login` con credenciales **válidas** de una cuenta suspendida responde `403 { success:false, code:'ACCOUNT_SUSPENDED', message, ...extra }` (con credenciales inválidas sigue siendo 401, para no revelar el estado a terceros).
- `authMiddleware` responde el mismo 403 a tokens (locales o SSO) de cuentas suspendidas; `authMiddlewareOptional` los trata como anónimos.
- `sso.suspendUser(id, { actorId })` setea el campo y cierra las sesiones locales; `sso.reactivateUser(id, { actorId })` lo limpia. Ambos exigen que `actorId` sea admin (`adminRoles`/`isUserAdmin`).
- `sso.getSuspension(user)` devuelve `null` o el payload de suspensión.

## Rate limiting (anti fuerza bruta)

Por defecto el paquete limita por IP los intentos **fallidos** de autenticación:

- **Login** (`POST /login`): hasta **3 intentos fallidos cada 5 minutos**; el 4.º intento (y los siguientes hasta vencer el bloqueo) responde `429`.
- **Tokens** (rutas protegidas con `authMiddleware`, `GET /sso-profile`, `POST /register` y el handshake de socket.io): mismo límite, para frenar el sondeo de tokens al azar.
- Un login/autenticación de **token** exitosa resetea los fallos de esa IP. Un login **local** exitoso quita solo los fallos de ese mismo usuario (y limpia el contador de su cuenta): no perdona los intentos hacia otras cuentas ni levanta un bloqueo vigente.
- **Login: reserva al entrar.** Los intentos en curso cuentan como fallos posibles: si fallos vigentes + intentos en curso alcanzan `maxAttempts`, se responde `429` sin evaluar la contraseña (una ráfaga paralela no multiplica los intentos). Ese `429` no crea un bloqueo propio y su `Retry-After` es de 1 s. La reserva se libera al terminar (`401` pasa a ser fallo; cualquier otro resultado o un corte de conexión la libera). El tipo token no reserva: una página con muchos pedidos en paralelo y token válido no se bloquea.
- **Login: límite por cuenta.** Además del límite por IP hay un contador por usuario compartido entre IPs (`maxAttemptsPerUser`, 10 por defecto): frena la rotación de IPs contra una misma cuenta. Compromiso: un tercero puede bloquear temporalmente una cuenta ajena fallando a propósito; la respuesta `429` es idéntica exista o no la cuenta. Con `maxAttemptsPerUser: false` se desactiva.
- Los intentos bloqueados **no** extienden el bloqueo.
- Solo cuentan fallos reales de autenticación (`401`). No cuentan: token ausente, `400`, `403`, ni `500`.

La respuesta al bloquear es:

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 300
```

```json
{
  "success": false,
  "error": "RATE_LIMITED",
  "message": "Demasiados intentos de login fallidos. Intente nuevamente más tarde.",
  "retry_after_ms": 300000
}
```

### Configuración

```js
const sso = createSsoAuth({
  knex: db,
  rateLimit: {
    maxAttempts: 3,        // intentos fallidos permitidos por ventana
    windowMs: 5 * 60 * 1000, // ventana deslizante (5 min)
    blockMs: 5 * 60 * 1000,  // duración del bloqueo (default = windowMs)
    trustProxy: 1,         // cantidad de proxies confiables (lee X-Forwarded-For)
    maxEntries: 10000,     // tope de IPs en memoria (y de cuentas, en un almacén aparte)
    maxAttemptsPerUser: 10, // fallos por cuenta entre todas las IPs; false lo desactiva
    onBlocked: ({ kind, key, retryAfterMs }) => { /* log opcional */ },
  },
});
```

| Opción | Tipo | Default | Descripción |
|--------|------|---------|-------------|
| `enabled` | boolean | `true` | Activa/desactiva el limiter. |
| `maxAttempts` | number | `3` | Fallos permitidos antes de bloquear. |
| `windowMs` | number | `300000` | Ventana deslizante de conteo (ms). |
| `blockMs` | number | `windowMs` | Duración del bloqueo (ms). |
| `trustProxy` | boolean \| number | `false` | Si es `true`/número, lee `X-Forwarded-For` contando esa cantidad de saltos desde la derecha. |
| `maxEntries` | number | `10000` | Máximo de IPs guardadas (evita crecimiento de memoria). |
| `maxAttemptsPerUser` | number \| false | `max(10, maxAttempts)` | Fallos de login por cuenta, sumando todas las IPs. `false` desactiva el límite por cuenta. |
| `usernameFrom` | fn | `req.body.username` | `(req) => string` con el usuario del intento (se normaliza: trim y minúsculas, máx. 128). Útil en rutas propias con otro campo. Si no es un string o no hay body, solo se aplica el límite por IP. |
| `keyGenerator` | fn | — | Sobrescribe la clave (`req` → string). |
| `onBlocked` | fn | — | Callback al bloquear una request. |

Para desactivarlo por completo:

```js
const sso = createSsoAuth({ knex: db, rateLimit: false });
```

### Proteger endpoints propios

El limiter se aplica automáticamente a `authMiddleware`, `sso-profile`, `register`, `/login` y socket.io. Para rutas propias que validan credenciales o tokens a mano:

```js
// Login propio
app.post('/api/mi-login', sso.loginRateLimit, async (req, res) => { /* ... */ });

// Ruta que valida un token sin authMiddleware
app.get('/api/mi-ruta', sso.tokenRateLimit, async (req, res) => { /* ... */ });
```

`tokenRateLimit` es idempotente: montarlo junto a `authMiddleware` no duplica el conteo.

**IP bloqueada (desde 1.10.4):** mientras la IP esté bloqueada, se rechaza cualquier request a rutas protegidas y cualquier handshake de socket.io con `429` (o con el error de bloqueo en socket), tenga o no un token válido. Un token válido emitido para una IP bloqueada no permite el acceso. El login (`loginRateLimit`) funciona igual que antes. (Hasta 1.10.3 un token válido pasaba el bloqueo; ese comportamiento se revirtió.)

También se expone `sso.rateLimiter` para control manual:

```js
sso.rateLimiter.check('login', req);         // { blocked, retryAfterMs }
sso.rateLimiter.recordFailure('token', req);
sso.rateLimiter.reset('login', req);         // desbloquea una IP
sso.rateLimiter.clear();                     // limpia todo
```

### IP real detrás de un proxy

- Si configurás `app.set('trust proxy', ...)` en Express, `req.ip` ya refleja la IP real.
- El limiter por su parte puede leer `X-Forwarded-For` con `rateLimit.trustProxy` (útil también para el handshake de socket.io, que no pasa por Express). Ajustalo a la cantidad de proxies confiables delante de la app (nginx delante del backend = `1`).
- **No** habilites `trustProxy` si la app recibe tráfico directo sin proxy: un cliente podría falsificar `X-Forwarded-For` y evadir el límite.

> **Alcance**: el rate limiter es **en memoria y por proceso**. Con múltiples instancias/PM2 en cluster cada proceso lleva su propio contador; para un límite global hace falta un store compartido (Redis), fuera del alcance del paquete.

## Alertas de login inválido (`loginAlerts`) — opcional

Cuando un intento de login falla con credenciales inválidas (401) o un token SSO es rechazado de forma definitiva, el paquete reporta el evento al **Sistema de Gestión Interno (SGI)**, que lo guarda en el panel de reportes de alertas de login. Está **desactivado por defecto**.

El envío es *fire-and-forget*: no retrasa ni altera la respuesta al cliente. Si SGI no responde, el error se registra en el logger (`console.error` por defecto) y el login sigue respondiendo 401.

### Configuración

Se activa con la opción o con variables de entorno. Si está activo y falta alguno de los datos, `createSsoAuth` lanza un error al iniciar.

| Opción | Variable de entorno | Descripción |
|--------|---------------------|-------------|
| `loginAlerts.enabled` | `SSO_LOGIN_ALERTS_ENABLED=true` | Activa las alertas. |
| `loginAlerts.url` | `SGI_ALERTS_URL` | URL base de SGI (por ejemplo `https://sgi.ejemplo.com`). |
| `loginAlerts.projectSlug` | `SGI_ALERTS_PROJECT_SLUG` | SLUG del proyecto registrado en SGI. |
| `loginAlerts.apiKey` | `SGI_ALERTS_API_KEY` | API_KEY específica para alertas, generada en SGI. |
| `loginAlerts.timeoutMs` | — | Timeout del envío (default `3000`). |

```js
const sso = createSsoAuth({
  knex,
  localLogin: true,
  loginAlerts: true, // toma url, projectSlug y apiKey de las variables SGI_ALERTS_*
});
```

### Contrato con SGI

`POST {SGI_ALERTS_URL}/api/public/alertas-login`, con headers `x-project-slug` y `x-api-key`:

```json
{
  "usuario_intentado": "lucho",
  "ip": "10.0.0.5",
  "user_agent": "Mozilla/5.0 ...",
  "motivo": "CREDENCIALES_INVALIDAS | TOKEN_SSO_INVALIDO",
  "endpoint": "/api/user/login",
  "ocurrido_en": "2026-11-23T10:00:00.000Z"
}
```

`TOKEN_SSO_INVALIDO` se reporta solo cuando el SSO rechaza el token sin posibilidad de renovar la sesión (no las sesiones expiradas). En ese caso `usuario_intentado` contiene el `unique_id`. La contraseña **nunca** se envía. La IP respeta `rateLimit.trustProxy`.

### Seguridad

- SGI guarda la API_KEY hasheada y la compara con tiempo constante; la clave en claro se muestra una sola vez al generarla.
- Mejoras previstas (firma HMAC, anti-replay, umbrales y reintentos): ver `docs/PLAN_MEJORAS_ALERTAS_HMAC.md`.

## Registro de actividad (`activityLog`)

Registra una fila por cada request autenticado (todas las rutas protegidas con `authMiddleware` o `authMiddlewareOptional` con sesión) en la tabla `gb_sso_log_actividad` (prefijo abreviado del paquete).

Se activa con la opción `activityLog`:

```js
const sso = createSsoAuth({
  knex: db,
  activityLog: true, // o un objeto de configuración
});
```

### Configuración

```js
activityLog: {
  table: 'gb_sso_log_actividad', // nombre de la tabla
  maxStringLen: 4096,            // strings más largos se excluyen
  captureBody: true,             // incluir req.body en datos de entrada
  captureQuery: true,            // incluir req.query en datos de entrada
}
```

### Campos de la tabla

| Columna | Tipo | Descripción |
|---------|------|-------------|
| `id` | bigint PK | Autoincremental. |
| `fecha_hora` | timestamp | Fecha y hora del request (default `NOW()`). |
| `endpoint` | varchar(512) | Ruta del request (`req.originalUrl`). |
| `id_usuario` | bigint nullable | ID del usuario autenticado (`req.user.id` o `userPk`). |
| `metodo` | varchar(10) | Método HTTP (`GET`, `POST`, ...). |
| `ipv4` | varchar(45) nullable | Dirección IPv4 del cliente. |
| `ipv6` | varchar(45) nullable | Dirección IPv6 del cliente. |
| `datos_entrada` | json nullable | Body + query serializados (solo si hay). |

> **Datos de entrada**: se excluyen automáticamente los campos cuyo valor sea una cadena **base64** o una cadena de **más de 4096 caracteres**. Los strings excesivos en posiciones anidadas se reemplazan por `[excluido: ...]`.

### Migración y creación automática

- Se incluye el archivo de migración `migrations/20260816000000_create_gb_sso_log_actividad.js` (ejecutalo con `knex migrate:latest`).
- Además, al inicializar con `activityLog` activo la librería ejecuta `CREATE TABLE IF NOT EXISTS` de forma no bloqueante (auto-provisioning).

> **IP / proxy**: la IP se obtiene de `req.ip`, por lo que si la app corre detrás de un proxy reverso debes configurar `app.set('trust proxy', true)` (o el valor adecuado) para obtener la IP real del cliente. Las direcciones IPv4 mapeadas a IPv6 (`::ffff:x.x.x.x`) se normalizan a IPv4.

## WebSocket complementario (socket.io)

Añade una conexión persistente y autenticada sobre el **mismo** `http.Server` de Express para transmitir mensajes genéricos con callbacks por función (Pub/Sub + ACK).

```js
const server = app.listen(3000);

const socket = sso.attachSocket(server, {
  path: '/socket.io',        // default
  corsOrigin: '*',           // string | string[]
});

// Handler por función: el cliente invoca emit('echo', payload, ack)
socket.onFunction('echo', ({ payload, ack, user }) => {
  ack({ success: true, echo: payload, user: user?.id });
});

// Push back→front
socket.emitToUser(userId, 'notificacion', { texto: 'hola' });
socket.broadcast('ping', { ts: Date.now() });
```

- **Autenticación**: cada conexión envía el bearer token en el handshake (`auth: { token, unique_id }`). Se valida primero como token local (`findLocalUserByToken`) y luego contra el SSO (`verifySsoToken`), sincronizando el usuario. Fallo → rechazo de conexión.
- **Tipo del token** (desde 1.17.0): el `auth.token` del handshake debe ser un string no vacío. Si falta o es `''` (cliente sin sesión), se rechaza con `unauthorized: token requerido` y no cuenta como intento fallido; si viene como número, booleano, array, objeto o solo espacios, se rechaza con `unauthorized: token inválido` sin consultar la base ni el SSO, y cuenta como intento fallido. `findLocalUserByToken` también devuelve `null` para tokens que no sean string, incluso con una implementación propia inyectada.
- **Rate limit**: el handshake usa el mismo contador de tokens por IP; tras `maxAttempts` fallos la conexión se rechaza con `unauthorized: demasiados intentos fallidos, reintente más tarde` hasta vencer el bloqueo.
- Cada socket autenticado se une a las rooms `user:{id}` y `user:{email}`.
- **Suspensión en el handshake**: con la opción `suspension`, un usuario suspendido (token local o SSO) se rechaza con `unauthorized: <mensaje>` y `err.data` = `{ code: 'ACCOUNT_SUSPENDED', message, ...extra de onSuspended }`, igual que el 403 HTTP. No cuenta como intento fallido. Si `getSuspension` falla, se rechaza. Sin `suspension` no cambia nada.
- **Cortar sockets abiertos**: `suspendUser` y `deleteUser` (tras escribir en la base) cortan todos los sockets del usuario, y `POST /logout` solo los del token cerrado (las otras sesiones siguen). Antes de cortar se emite `session:revoked` con `{ code, message }` (`ACCOUNT_SUSPENDED`, `ACCOUNT_DELETED`, `LOGGED_OUT`, `SESSION_REVOKED`). Un handshake en curso durante la suspensión también se rechaza.
- **Cortar a mano** (proyectos que suspenden o cierran sesión por su cuenta): `sso.disconnectUser(userId, { code, message }?)` y `sso.disconnectToken(token, ...)` actúan sobre todos los `attachSocket` de la instancia; los managers tienen los mismos métodos. Sin socket adjunto no hacen nada. Devuelven la cantidad de sockets cortados. El usuario se identifica con `tables.userPkField` (o `id`), comparado como string.
- **Revalidación periódica** (opcional, `attachSocket(server, { revalidateMs })`, desactivada por defecto): cada `revalidateMs` consulta solo la base local (nunca el SSO) y corta sockets de usuarios suspendidos o borrados directo en la base, o con token local revocado/vencido. Un error de base no desconecta y se registra. Cubre cambios hechos en otro proceso.
- Los sockets son por proceso: con varias instancias, `disconnectUser`/`disconnectToken` y las acciones de `suspendUser`/logout solo cortan los de la instancia que las ejecuta; las demás necesitan `revalidateMs`.
- API del manager: `onFunction`, `onConnection`, `onDisconnect`, `emitToUser`, `emitToRoom`, `broadcast`, `disconnectUser`, `disconnectToken`, `close`, y `io`.
- **Eventos de conexión** (desde 1.16.0): `onConnection(cb)` ejecuta `cb(socket)` por cada socket autenticado, y `onDisconnect(cb)` ejecuta `cb(socket, reason)` al desconectarse. Ambos aceptan solo funciones (si no, lanzan `TypeError`). Antes de los callbacks, cada socket trae:
  - `socket.data.user`: el usuario autenticado.
  - `socket.data.ip`: IP de origen del cliente. Respeta `rateLimit.trustProxy` (con nginx delante, usar `1`).
  - `socket.data.connectedAt`: `Date` de la conexión.

```js
socket.onConnection((s) => {
  registrar({ socketId: s.id, ip: s.data.ip, userId: s.data.user?.id, at: s.data.connectedAt });
});
socket.onDisconnect((s, reason) => marcarDesconexion(s.id, reason));
```
- Contraparte de frontend: `vue-greenborn-sso-front` → `useSsoSocket` / `createSocketClient`.

## Seguridad (`securityMiddleware`)

El paquete expone **`securityMiddleware`**, un middleware Helmet pre-configurado que añade headers HTTP de seguridad a todas las respuestas:

```js
import { createSsoAuth } from '@greenborn/express-greenborn-sso-back';

const sso = createSsoAuth({ knex, ... });

const app = express();
app.use(sso.securityMiddleware); // ← Aplica headers de seguridad ANTES de las rutas
app.use(express.json());
app.use('/api/user', sso.router);
```

**Headers agregados automáticamente:**

| Header | Beneficio |
|--------|-----------|
| `Strict-Transport-Security` | Fuerza HTTPS (HSTS) por 1 año. |
| `X-Content-Type-Options: nosniff` | Evita MIME type sniffing. |
| `X-Frame-Options: DENY` | Previene clickjacking (bloquea iframe). |
| `Content-Security-Policy` | Controla qué scripts/recursos se cargan (XSS protection). |
| `X-XSS-Protection` | Activación de XSS filter en navegadores antiguos. |
| `Referrer-Policy` | No envía referrer a otros sitios. |
| `Permissions-Policy` | Restringe acceso a features del navegador (geolocalización, cámara, etc.). |

**Configuración personalizada:**

```js
const sso = createSsoAuth({
  knex,
  security: {
    enableHsts: true,              // HSTS headers
    enableCsp: true,               // Content-Security-Policy
    enableFrameguard: true,        // X-Frame-Options
    enableXssFilter: true,         // X-XSS-Protection
    enableDnsPrefetch: false,      // DNS prefetch control
    enableContentType: true,       // X-Content-Type-Options
    enableReferrer: true,          // Referrer-Policy
    hstsMaxAge: 31536000,          // 1 año (segundos)
    hstsIncludeSubDomains: true,   // Incluye subdomios
    hstsPreload: true,             // Preload HSTS
  },
});
```

## Scripts

```bash
npm run build          # genera dist/ (ESM + CJS + .d.ts) con esbuild
npm test               # ejecuta la suite con node:test
npm run verify:publish # verifica que la versión de package.json esté publicada
npm run release        # build + npm publish (postpublish corre verify:publish)
npm run demo           # levanta el servidor de demostración en el puerto 5175
```

### Verificación de publicación (anti caché)

`npm publish` marca la versión como `latest`, pero el registry/CDN de npm puede seguir sirviendo metadatos cacheados por unos minutos. Para confirmar la publicación sin caer en ese caché, `scripts/verify-publish.mjs` consulta el registry con cache-busting (`?<timestamp>` + `Cache-Control: no-cache`) y reintenta:

- Se ejecuta solo, como `postpublish`, después de cada `npm publish`.
- Manualmente: `npm run verify:publish`.
- Salidas: código `0` si la versión aparece en `versions` y en `dist-tags.latest`; `1` si tras los reintentos no aparece.
- Overrides por entorno: `REGISTRY_URL`, `VERIFY_ATTEMPTS` (default `30`), `VERIFY_DELAY_MS` (default `5000`).

> En los proyectos consumidores, si `npm install` no ve la versión nueva por caché local, forzá el refresco con `npm install @greenborn/express-greenborn-sso-back@<version> --prefer-online` (o `npm cache clean --force` antes de instalar).

## Demo

```bash
cp demo/env.example .env   # ajusta credenciales
npm run demo
```

Corre en el puerto **5175**.

## Licencia

MIT
