# @greenborn/express-greenborn-google

Gmail, Drive, Sheets y Calendar con sesión de Google (OAuth 2.0) para backends Express. Requiere Node >= 22 y `express` ^4.21 o ^5 (peer dependency). Disponible en ESM y CommonJS.
`better-sqlite3` es una dependencia nativa y se instala aunque se pase `knex`.

```bash
npm install @greenborn/express-greenborn-google express
```

## Preparación en Google Cloud

1. Habilitar Gmail API, Google Drive API, Google Sheets API y Google Calendar API.
2. Configurar la pantalla de consentimiento.
3. Crear un ID de cliente OAuth de tipo **Aplicación web**, registrar la URL de redirección y descargar el JSON.

## Uso

```js
import express from 'express';
import { createGoogle } from '@greenborn/express-greenborn-google';

const google = createGoogle({
  mode: 'multi',                                  // 'multi': una cuenta por usuario; 'single': una para todo el backend
  encryptionKey: process.env.GOOGLE_ENCRYPTION_KEY, // 32 caracteres o más
  // knex,                                        // si no se pasa, SQLite local en sqlitePath
  // sqlitePath: './data/google.db',
});

app.use('/google', google.createRouter({
  authMiddleware,
  adminMiddleware,                                 // habilita POST /client; obligatorio en modo single
  redirectUri: 'https://miapp.com/auth/google/callback',
  successRedirect: '/ajustes?google=ok',
  failureRedirect: '/ajustes?google=error',
}));
```

### Opciones de `createGoogle`

| Opción | Descripción |
|---|---|
| `mode` | Obligatoria: `'multi'` o `'single'`. |
| `encryptionKey` | Obligatoria, 32 caracteres o más (usar un valor aleatorio). Su SHA-256 es la clave AES-256-GCM que cifra el JSON de cliente y los tokens. Si se pierde o cambia, lo guardado no se puede leer. |
| `knex` | Instancia de Knex ya conectada. |
| `sqlitePath` | Base local cuando no hay `knex`. Por defecto `./data/google.db`, relativa al directorio de trabajo. Excluirla de git. |
| `tablePrefix` | Prefijo de la tabla. Por defecto `google_`. |
| `clientJson` | JSON de cliente fijo (string, Buffer u objeto), en lugar de importarlo. |
| `scopes` | Reemplaza (no amplía) los scopes por defecto. |
| `logger` | `{ error }`. Por defecto `console`. |
| `apis`, `createOAuthClient` | Sustituyen los clientes de Google; pensadas para tests. |

Las opciones inválidas hacen que `createGoogle` y `createRouter` lancen un `Error`.

### Scopes por defecto

`DEFAULT_SCOPES`: `openid`, `email`, `https://www.googleapis.com/auth/gmail.send`, `https://www.googleapis.com/auth/gmail.drafts.create`, `https://www.googleapis.com/auth/drive.file`, `https://www.googleapis.com/auth/spreadsheets`, `https://www.googleapis.com/auth/calendar.app.created`.

Para ampliarlos: `scopes: [...DEFAULT_SCOPES, 'https://www.googleapis.com/auth/drive']`. Sin `openid` y `email`, el email de la sesión queda en `null`. El usuario puede no conceder todos: revisar `scopes` en `getStatus`.

### Almacenamiento

Una tabla `<tablePrefix>store` (`google_store`) con `key` (string 255, clave primaria), `value` (text) y `expires_at` (bigint). `value` va cifrado; `key` queda en claro e incluye el `userId`. Se crea en el primer uso, así que la base necesita permiso para crear tablas, salvo que antes se ejecute la migración. Probado solo con SQLite.

### Exports

- `createGoogle(opciones)` (también como export por defecto).
- `createGoogleMigration({ tablePrefix })`: devuelve `{ up(knex), down(knex) }`; `down` elimina la tabla.
- `parseClientJson(input)`: devuelve `{ clientId, clientSecret, redirectUris }`.
- `DEFAULT_SCOPES` y `GoogleError(code, message, status = 400)`.

## Sesión desde código

```js
await google.importClient(readFileSync('client.json', 'utf8'));
const { url, state } = await google.getAuthUrl({ redirectUri, userId });
await google.handleCallback({ code, state });   // con lo que devuelve Google
await google.getStatus(userId);
await google.logout(userId);
```

### Pedido incremental de scopes

Sin `scopes`, `getAuthUrl` pide los scopes configurados (`DEFAULT_SCOPES` por defecto), como siempre. Con `scopes`, pide solo esos y agrega `include_granted_scopes=true`, así Google suma los permisos ya concedidos al nuevo token:

```js
// El usuario ya conectó Gmail; más tarde se le pide Calendar sin repetir el resto.
const { url } = await google.getAuthUrl({
  redirectUri, userId,
  scopes: ['https://www.googleapis.com/auth/calendar.app.created'],
});
```

Los scopes deben ser `openid`, `email`, `profile` o URLs `https://www.googleapis.com/...`; si no, lanza `SCOPES_INVALIDOS`. El router (`GET /auth-url`) no cambia ni acepta `scopes`: para el pedido incremental usar `getAuthUrl` desde código.

| Método | Devuelve y notas |
|---|---|
| `importClient(json)` | `{ clientId, redirectUris }`. Acepta string, Buffer u objeto. |
| `getAuthUrl({ redirectUri, userId, loginHint })` | `{ url, state }`. `loginHint` es opcional. Pide siempre `access_type=offline` y `prompt=consent`. `scopes` (opcional) activa el pedido incremental (ver abajo). |
| `handleCallback({ code, state, userId })` | `{ userId, email, scopes }` (`userId` como string; `null` en single). El `state` se consume antes de canjear el código: si el canje falla, pedir otra URL. |
| `getStatus(userId)` | `{ connected, email, scopes }`. |
| `logout(userId)` | `{ revoked }`. Es `false` si no había sesión o Google no confirmó la revocación; la sesión local se borra igual. |
| `forUser(userId)` | `{ gmail, drive, sheets, calendar, raw }`. La falta de `userId` o de sesión falla recién al operar. |
| `createRouter(opciones)` | Router de Express. |
| `close()` | Cierra la SQLite propia; no toca un `knex` inyectado. |

En modo `single` se omite `userId`. El `state` vence a los 10 minutos y sirve una sola vez.
Si se usa `handleCallback` en rutas propias, pasar `userId` para validar que el `state` pertenezca a quien lo pidió y no se vincule la cuenta de otra persona.

## Router

### Opciones de `createRouter`

| Opción | Descripción |
|---|---|
| `authMiddleware` | Obligatoria. |
| `adminMiddleware` | Habilita `POST /client`. Obligatoria en modo `single`. |
| `getUserId` | Por defecto `req => req.user?.id`. Se ignora en `single`. |
| `redirectUri` | Si no se define, `GET /auth-url` toma `?redirectUri=`. |
| `successRedirect` | Destino tras `GET /callback`. Sin ella responde JSON. |
| `failureRedirect` | Destino ante un fallo de `GET /callback`, con `?error=<code>`. Sin ella responde JSON. |

### Rutas

| Ruta | Entrada | Respuesta | Middlewares |
|---|---|---|---|
| `POST /client` | JSON de cliente (`application/json`, máx. 64 kb) | `{ clientId, redirectUris }` | auth, admin |
| `GET /auth-url` | `?redirectUri=` si no hay opción | `{ url }` y cookie | auth (+ admin en single) |
| `GET /callback` | `?code&state` o `?error` | redirección o `{ connected: true, email }` | ninguno |
| `POST /callback` | `{ code, state }` | `{ connected: true, email }` | auth (+ admin en single) |
| `GET /status` | - | `{ connected, email, scopes }` | auth |
| `POST /logout` | - | `{ revoked }` | auth (+ admin en single) |

- En modo `single`, `GET /status` no exige admin: cualquier usuario autenticado ve el email de la cuenta compartida.
- La cookie `gb_google_state` es `httpOnly`, `SameSite=Lax`, `Secure` si la `redirectUri` es https, dura 10 minutos y su `path` es el punto de montaje. No requiere `cookie-parser`.
- El frontend debe pedir `/auth-url` al mismo host del callback (con `credentials: 'include'`) para que viaje la cookie; si no es posible, usar `POST /callback`.
- Si la autenticación es por cookies, el host debe aplicar su protección CSRF a los `POST`.

## Operaciones

```js
const { gmail, drive, sheets, calendar, raw } = google.forUser(userId);
```

### Gmail

- `send(msg)`: envía el correo (scope `gmail.send`). Devuelve el mensaje de la API.
- `createDraft(msg)`: crea un borrador (scope `gmail.drafts.create`). Devuelve el borrador de la API (con `id`).

`msg`: `{ to, cc, bcc, from, replyTo, subject, text, html, attachments, threadId, inReplyTo, references }`.
`send` exige `to`, `cc` o `bcc` (los borradores no lo exigen). Los adjuntos usan `content` (Buffer, string o stream); `path` y `href` se rechazan. El correo se arma entero en memoria.

**Pendiente de verificación:** `gmail.drafts.create` no aparece en la referencia oficial de `users.drafts.create`, que lista solo `mail.google.com`, `gmail.modify` y `gmail.compose`. Por eso el funcionamiento de `createDraft` con este scope debe confirmarse con la prueba de la demo antes de usarlo en producción.

### Drive

| Método | Notas |
|---|---|
| `list({ query, pageSize, pageToken, orderBy })` | `{ nextPageToken, files }`. `pageSize` 100 por defecto. Excluye la papelera. |
| `get(fileId)` | Metadatos. |
| `upload({ name, content, mimeType, parentId })` | `parentId` es opcional. |
| `update(fileId, { content, mimeType })` | Reemplaza el contenido. |
| `download(fileId)` | Stream. No sirve para documentos de Google. |
| `export(fileId, mimeType)` | Stream de un documento de Google convertido. |
| `createFolder(name, { parentId })` | |
| `rename(fileId, name)` | |
| `move(fileId, parentId)` | Quita las carpetas anteriores. |
| `copy(fileId, { name, parentId })` | |
| `delete(fileId, { permanent })` | A la papelera; solo con `permanent: true` borra definitivamente. No devuelve nada. |
| `share(fileId, { role, type, emailAddress, domain })` | `role` y `type` obligatorios. Devuelve el permiso. |

Los metadatos traen `id, name, mimeType, size, parents, modifiedTime, webViewLink, trashed`. `content` es Buffer, string no vacío o `Readable`.
`query` usa la sintaxis de Drive: no concatenar texto de usuarios sin escapar `'` y `\`.

### Sheets

`create(title, { sheetTitles })`, `getInfo(id)`, `read(id, range, { valueRenderOption })`, `write(id, range, values, { valueInputOption })`, `append(id, range, values, { valueInputOption })`, `clear(id, range)`, `addSheet(id, title)`, `deleteSheet(id, sheetId)`, `batchUpdate(id, requests)`.

`read` devuelve una matriz (`[]` si está vacío); los demás, la respuesta de la API. `sheetId` es el número de la pestaña (ver `getInfo`), no su título.
Se escribe en modo `RAW`; para que se interpreten fórmulas: `{ valueInputOption: 'USER_ENTERED' }`.

### Calendar

Scope `calendar.app.created`: solo accede a calendarios **creados por la app**. Los métodos devuelven `.data` de la API (Calendar API v3). `requerido` valida los argumentos obligatorios.

| Método | Endpoint de la API |
|---|---|
| `listCalendars({ maxResults })` | `calendarList.list` |
| `createCalendar(summary, { timeZone })` | `calendars.insert`. `summary` obligatorio. |
| `deleteCalendar(calendarId)` | `calendars.delete` |
| `listEvents(calendarId, { timeMin, timeMax, maxResults })` | `events.list` |
| `createEvent(calendarId, event)` | `events.insert`. `event` es el recurso de evento de Google (`summary`, `start`, `end`, ...). |
| `updateEvent(calendarId, eventId, event)` | `events.patch` (actualización parcial). |
| `deleteEvent(calendarId, eventId)` | `events.delete` |

**Pendiente de verificar:** la clasificación oficial del scope `calendar.app.created` debe confirmarse en la consola de Google Cloud. Este paquete no está verificado contra Google todavía: los métodos no se probaron con llamadas reales, solo con clientes falsos en los tests.

### Otras llamadas

`await raw(({ gmail, drive, sheets, calendar }) => ...)` da los clientes oficiales y devuelve lo que devuelva la función, sin extraer `.data`.

## Errores

| `code` | `status` | Cuándo |
|---|---|---|
| `PARAMETRO_REQUERIDO` | 400 | Falta un argumento o el destinatario en `send`. |
| `CLIENTE_INVALIDO` | 400 | JSON ilegible o sin `web`/`installed` con `client_id` y `client_secret`. |
| `CLIENTE_NO_CONFIGURADO` | 503 | No se importó el cliente. |
| `CLIENTE_FIJO` | 409 | `importClient` cuando ya hay `clientJson`. |
| `STATE_INVALIDO` | 400 | `state` inexistente, usado, vencido, de otro usuario o sin la cookie. |
| `SIN_SESION` | 401 | No hay tokens, o Google respondió `invalid_grant` (se borra la sesión). |
| `MENSAJE_INVALIDO` | 400 | No se pudo armar el correo. |
| `SIN_USUARIO` | 401 | Router en `multi`: `getUserId` no devolvió un id. |
| `ACCESO_DENEGADO` | 400 | Google volvió con `?error=`. |
| `ERROR_GOOGLE` | 502 | Solo router: cualquier error que no sea `GoogleError` (también de base de datos o descifrado). |

El router responde `{ error, message }`. Un JSON mal formado o demasiado grande lo maneja Express. Fuera del router, los errores de la API de Google se propagan como los da la librería oficial.

## Limitaciones

- El scope `drive.file` solo da acceso a archivos **creados por la app** o abiertos por el usuario con Google Picker. Vale también para Sheets: no se puede operar una hoja existente solo con su ID. Para eso, ampliar `scopes` (p. ej. `.../auth/spreadsheets` o `.../auth/drive`).
- `gmail.send` solo permite enviar correos: no lee la bandeja. Según la documentación de Google, es un scope sensible y no restringido; confirmá su clasificación actual en la consola de Google Cloud.
- `gmail.drafts.create` no figura en la referencia oficial de `users.drafts.*` (que lista `mail.google.com`, `gmail.modify` y `gmail.compose`). `createDraft` queda sin verificar hasta correr la prueba de la demo con ese scope.
- `calendar.app.created` solo accede a calendarios creados por la app: no ve ni modifica calendarios existentes del usuario (ni los de Google creados fuera de la app). Su clasificación oficial debe confirmarse en la consola de Google Cloud; no está verificada contra Google todavía.
- Con la pantalla de consentimiento externa en estado "Testing", el refresh token vence a los 7 días.

## Demo

Desde el repositorio (`demo/` no se publica en npm):

1. Registrar `http://localhost:5555/auth/google/callback` como URI de redirección.
2. `npm install`
3. Copiar el JSON de cliente a `client.json` en la raíz del paquete (ignorado por git).
4. `npm run demo`. La primera vez genera la clave de cifrado en `data/encryption.key` (ignorado por git). Para usar otras rutas o clave, definir `GOOGLE_CLIENT_JSON` y `GOOGLE_ENCRYPTION_KEY`.

La demo es una CLI en la terminal:

- **i) Iniciar sesión**: imprime la URL de consentimiento de Google (intenta abrirla en el navegador). Al aceptar, el callback en `http://localhost:5555/auth/google/callback` guarda la sesión.
- **s) Ver estado y permisos**: muestra la cuenta y qué scopes se concedieron (Gmail, Drive, Sheets y Calendar).
- **x) Cerrar sesión**: revoca el acceso en Google y borra la sesión local.
- **1..16) Pruebas**: cada una pide el scope que necesita y se marca `[sin permiso]` si no fue concedido. Cubren el envío de correo en Gmail (1) y crear borradores (2, scope `gmail.drafts.create`, pendiente de verificación real); crear, subir, descargar, renombrar, enviar a papelera y compartir en Drive; y crear, escribir, leer, agregar, limpiar hojas y pestañas en Sheets; y crear un calendario, crear, modificar y borrar un evento, y borrar el calendario en Calendar (16 pruebas en total). Las acciones que envían o comparten piden confirmación.

Escucha en `127.0.0.1`, usa modo `multi` con un usuario fijo `demo` sin autenticación y guarda en `./data/` (base `google.db` y estado de las pruebas en `demo-estado.json`). La sesión se mantiene entre reinicios hasta cerrarla con **x**. El login pide siempre el consentimiento (`prompt=consent`). No commitear `client.json` ni `data/`.
