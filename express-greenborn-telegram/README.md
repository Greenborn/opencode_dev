# @greenborn/express-greenborn-telegram

Configuración de bots de Telegram reutilizable para backends Express + Knex:

- Tabla de bots (nombre, token, chats destinatarios, `api_base`, `activo`) más **flags propios del proyecto** (por ejemplo `notificar_jugadas`) declarados como `camposExtra`.
- Cliente de la Bot API con reintentos ante errores transitorios (red, 429, 5xx) y sin reintentar errores definitivos (400/401/403).
- Envío best-effort a todos los chats de un bot (nunca lanza), escape de MarkdownV2 y prueba de envío.
- Router admin protegido con el SSO (`@greenborn/express-greenborn-sso-back`) mediante permisos `<recurso>.<accion>`.

Lo específico de cada proyecto **no** está en el paquete: qué eventos notificar, el texto de los mensajes y la asignación de bots a dispositivos (p. ej. "un totem, un bot") se implementan en el proyecto usando `servicio.obtenerPorId` y `servicio.enviar`.

## Instalación

```bash
npm install @greenborn/express-greenborn-telegram
```

Requiere `express` y `knex` en el proyecto (peer dependencies) y Node >= 18 (usa `fetch` nativo).

## Migración

El paquete expone una factory; el proyecto decide el timestamp y el nombre del archivo:

```js
// migrations/20261215000000_create_telegram_bot.js
import { createTelegramBotsMigration } from '@greenborn/express-greenborn-telegram';

export const { up, down } = createTelegramBotsMigration({
  tabla: 'telegram_bot',                 // default
  columnaId: 'id',                       // default
  camposExtra: [
    { name: 'notificar_jugadas', default: false },
    { name: 'notificar_ganadoras', default: true },
  ],
});
```

`up` es idempotente: si la tabla existe, solo agrega las columnas de `camposExtra` que falten. `down` elimina la tabla.

## Servicio

```js
import { crearServicioBots } from '@greenborn/express-greenborn-telegram';

const bots = crearServicioBots({
  knex: db,
  tabla: 'telegram_bot',
  camposExtra: [
    { name: 'notificar_jugadas', default: false },
    { name: 'notificar_ganadoras', default: true },
  ],
  logger: miLogger,        // { info, warn, error }; default console
});

await bots.crear({ nombre: 'Principal', bot_token: '123:abc', chat_ids: '111,-100222', notificar_jugadas: true });
await bots.listar();                    // forma pública: sin token, hasToken true/false
const fila = await bots.obtenerPorId(3);  // fila cruda (incluye bot_token), solo uso interno
await bots.enviar(fila, 'Hola', { parseMode: 'MarkdownV2' }); // true si llegó a algún chat
await bots.probarEnvio(3);              // { sent, error } — nunca lanza
```

Métodos: `listar`, `obtenerPorId`, `obtenerPublico`, `crear`, `actualizar`, `eliminar`, `verificarToken(token, apiBase)` (getMe), `listarChats(token, apiBase)` (getUpdates, para descubrir el `chat_id` tras enviar `/start`), `enviar`, `probarEnvio`.

Reglas:

- `crear` exige nombre y token; `activo` vale `true` por defecto.
- `actualizar` reemplaza el token solo si llega un valor no vacío, así la UI no lo pisa con un valor enmascarado.
- `chat_ids` se guarda normalizado (`"111, 222,"` → `"111,222"`).
- Errores de validación se lanzan como `ErrorValidacionBot` (el router responde 400).
- Los errores de la API son `TelegramApiError` con `status` y `reintentable`. Nunca incluyen la URL ni el token.

Utilidades exportadas: `escaparMarkdownV2`, `parsearChatIds`, `normalizarChatIds`, `normalizarApiBase`.

## Router admin con SSO

El router **no implementa autenticación**: recibe la instancia de `createSsoAuth` del proyecto y exige, en cada ruta, `sso.authMiddleware` y `sso.requirePermission(<recurso>.<accion>)`.

```js
import { createSsoAuth } from '@greenborn/express-greenborn-sso-back';
import { createTelegramBotsRouter } from '@greenborn/express-greenborn-telegram';

const sso = createSsoAuth({ knex: db /* ..., rbac: { ... } */ });

app.use(
  '/api/telegram',
  createTelegramBotsRouter(bots, {
    sso,
    recurso: 'telegram',   // default
  })
);
```

Para que `requirePermission` funcione, el SSO del proyecto debe tener `rbac` configurado (ver el README de `express-greenborn-sso-back`). Sin `rbac`, `requirePermission` no tiene permisos que comparar.

### Permisos

| Ruta | Método | Permiso requerido |
|---|---|---|
| `/bots` | GET | `telegram.listar` |
| `/bots` | POST | `telegram.crear` |
| `/bots/:id` | PUT | `telegram.editar` |
| `/bots/:id` | DELETE | `telegram.eliminar` |
| `/bots/:id/test` | POST | `telegram.probar` |
| `/verify`, `/chats` | POST | `telegram.verificar` |

Los permisos se crean en el SSO del proyecto con el nombre `<recurso>.<accion>`. Con `recurso: 'mi_bot'` cambian a `mi_bot.listar`, etc. Un proyecto puede asignar solo algunos permisos a sus roles (por ejemplo, un rol operador con `telegram.listar` y `telegram.probar`, sin `telegram.eliminar`).

El router no monta rutas de asignación de totems ni de roles de negocio: eso es del proyecto.

### Rutas

Montado en `/api/telegram`:

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/bots` | Lista de bots (sin token) |
| POST | `/bots` | Crea un bot |
| PUT | `/bots/:id` | Actualiza un bot |
| DELETE | `/bots/:id` | Elimina un bot |
| POST | `/bots/:id/test` | Envía un mensaje de prueba |
| POST | `/verify` | Valida un token con getMe (`{ bot_token, api_base? }`) |
| POST | `/chats` | Lista chats que escribieron al bot (`{ bot_token, api_base? }`) |

Respuestas: `{ status: true, data }` o `{ status: false, error }`. Los errores de validación responden 400; los inesperados, 500 con mensaje genérico (el detalle va al logger).

## Notas de seguridad

- El token nunca sale por la API ni por los logs.
- Las rutas de `/verify` y `/chats` aceptan un `api_base`; solo se permiten `http` y `https`. Limitarlo a administradores con `telegram.verificar` es responsabilidad del permiso.
- Si el proyecto no monta el router, no hay superficie HTTP: el servicio puede usarse solo para envíos.

## Front

El panel de administración está en [`@greenborn/vue-greenborn-telegram`](../vue-greenborn-telegram). Usa las mismas rutas y permisos `<recurso>.<accion>`.

## Desarrollo

```bash
npm install
npm run build   # dist ESM + CJS + index.d.ts
npm test        # node:test, incluye pruebas del router con un SSO simulado
```
