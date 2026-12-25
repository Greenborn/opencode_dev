# Análisis de seguridad de los paquetes SSO

- **Fecha:** 2026-12-25
- **Commit analizado:** `ebb64d7` (rama `main`)
- **Veredicto:** la base es razonable (consultas parametrizadas, tokens locales aleatorios, registro con identidad verificada), pero hay 4 puntos altos que conviene resolver primero. No se confirmó ninguno crítico.
- **Hallazgos:** 36 (crítica: 0, alta: 4, media: 15, baja: 16, informativa: 1)

> Este archivo describe vulnerabilidades sin corregir. Antes de incluirlo en un commit, confirmar con el usuario si el repositorio es público.

## Paquetes revisados

| Paquete | Versión | Revisión |
|---|---|---|
| `@greenborn/express-greenborn-sso-back` | 1.17.1 | Completa (`src`, migraciones, demo, README) |
| `@greenborn/vue-greenborn-sso-front` | 1.10.0 | Completa (`src`, demo); README parcial |
| `@greenborn/angular-greenborn-sso-front` | 1.1.0 | Completa (`src`, demo); README parcial |
| `@greenborn/express-greenborn-crud` | 0.4.0 | Parcial: rutas, permisos, alcance y consultas de listado |
| `@greenborn/express-greenborn-google` | 0.3.0 | Parcial: OAuth, router, cifrado y almacenamiento |
| `@greenborn/express-greenborn-perfil` | 0.1.0 | Router, privacidad, repositorio y configuración |
| `@greenborn/greenborn-memory-cache` | 1.0.1 | Parcial: guardado, lectura y vencimiento |

## Alcance y limitaciones

- Análisis de solo lectura. Algunas funciones del back se ejecutaron en memoria, con SQLite y un SSO simulado, sin levantar servidores.
- El servidor SSO (`auth.greenborn.com.ar`) no está en el monorepo: no se verificaron su lista de URLs de retorno, la rotación y revocación de tokens, ni la vigencia del token temporal.
- No se probó contra MySQL ni PostgreSQL, ni con navegadores reales.
- No se revisó la configuración de los proyectos consumidores ni la de sus proxies.
- No se leyeron los tests en detalle ni se ejecutaron las suites. Tampoco se compararon los `dist/` publicados con `src/`.
- `npm audit` se limitó a dependencias de producción de los tres paquetes SSO.
- Otros paquetes que reciben permisos del SSO (tienda, flujos, fuentes, imágenes, telegram, notificaciones) quedaron fuera.

## Cómo trabajar los puntos

1. Tomar un solo punto, empezando por los de mayor severidad, y cambiar su estado a `[~] en curso` en la sección y en el índice.
2. Volver a comprobar la ubicación: las líneas corresponden al commit indicado. Si dice "sospecha", hacer primero la prueba.
3. Escribir un test que falle, corregir y comprobar el criterio de cierre.
4. Cumplir `AGENTS.md`: consultar `PROYECTOS_PAQUETES_GREENBORN.md`, preguntar al usuario por los consumidores, subir la versión y actualizar la documentación. Publicar solo con el procedimiento y la autorización que correspondan.
5. Preguntar al usuario antes de cambiar un comportamiento por defecto o el esquema de datos.
6. Al terminar, marcar `[x] resuelto (versión X.Y.Z)` en la sección y en el índice. Si se descarta, usar `[-] descartado` con el motivo.

Relaciones: SSO-015 y SSO-028 comparten la comparación de URLs; SSO-003 y SSO-033 tocan el mismo archivo; SSO-013, SSO-019 y SSO-034 dependen del flujo con el servidor SSO.

## Índice de hallazgos

| ID | Título | Severidad | Paquete | Estado |
|---|---|---|---|---|
| [SSO-001](#sso-001) | `authMiddleware` deja pasar sin usuario si el hook devuelve `null` | alta | express-greenborn-sso-back | [ ] pendiente |
| [SSO-002](#sso-002) | Bloqueo global de usuarios por rate limit detrás de un proxy | alta | express-greenborn-sso-back | [ ] pendiente |
| [SSO-003](#sso-003) | El registro de actividad guarda contraseñas y otros secretos en claro | alta | express-greenborn-sso-back | [ ] pendiente |
| [SSO-004](#sso-004) | Dependencias con vulnerabilidades altas conocidas | alta | express-greenborn-sso-back, vue-greenborn-sso-front, angular-greenborn-sso-front | [x] resuelto (back 1.17.2, Vue 1.10.1, Angular 1.1.1; sin publicar) |
| [SSO-005](#sso-005) | La caché acepta sesiones que el SSO rechazó | media | express-greenborn-sso-back | [x] resuelto (versión 1.18.0; sin publicar) |
| [SSO-006](#sso-006) | Quitar un rol no es efectivo: el SSO lo vuelve a asignar | media | express-greenborn-sso-back | [ ] pendiente (parcial en 1.18.0; falta decisión) |
| [SSO-007](#sso-007) | Un usuario eliminado se recrea en la siguiente petición | media | express-greenborn-sso-back | [x] resuelto (versión 1.18.0; sin publicar) |
| [SSO-008](#sso-008) | Un error de base en la autorización puede terminar el proceso | media | express-greenborn-sso-back | [x] resuelto (versión 1.18.0; sin publicar) |
| [SSO-009](#sso-009) | Los manejadores asíncronos de socket pueden tumbar el proceso y filtran errores | media | express-greenborn-sso-back | [ ] pendiente |
| [SSO-010](#sso-010) | Se devuelven hashes de contraseña o tokens al cliente | media | express-greenborn-sso-back | [ ] pendiente |
| [SSO-011](#sso-011) | Tokens locales sin vencimiento por defecto y guardados en claro | media | express-greenborn-sso-back | [ ] pendiente |
| [SSO-012](#sso-012) | No se comprueba para qué aplicación se emitió el token | media | express-greenborn-sso-back | [ ] pendiente |
| [SSO-013](#sso-013) | El `unique_id` se usa como `state` y no es aleatorio seguro ni de un solo uso | media | vue-greenborn-sso-front, angular-greenborn-sso-front | [ ] pendiente |
| [SSO-014](#sso-014) | El token de sesión se guarda en `localStorage` | media | vue-greenborn-sso-front, angular-greenborn-sso-front | [ ] pendiente |
| [SSO-015](#sso-015) | El interceptor Angular acepta `X-New-Token` de cualquier servidor | media | angular-greenborn-sso-front | [ ] pendiente |
| [SSO-016](#sso-016) | Vinculación por email sin comprobar que esté verificado | media | express-greenborn-sso-back | [ ] pendiente |
| [SSO-017](#sso-017) | Los sockets siguen abiertos después de vencer o revocarse la sesión | media | express-greenborn-sso-back | [ ] pendiente |
| [SSO-018](#sso-018) | El límite de intentos por cuenta se evita enviando el usuario como número | media | express-greenborn-sso-back | [ ] pendiente |
| [SSO-019](#sso-019) | Falta comprobar la lista de URLs de retorno del servidor SSO | media | vue-greenborn-sso-front, angular-greenborn-sso-front (servidor SSO externo) | [ ] pendiente |
| [SSO-020](#sso-020) | Las rutas opcionales reinician el contador de tokens inválidos | baja | express-greenborn-sso-back | [ ] pendiente |
| [SSO-021](#sso-021) | El tiempo de respuesta del login revela si el usuario existe | baja | express-greenborn-sso-back | [ ] pendiente |
| [SSO-022](#sso-022) | Tokens y datos externos sin limpiar en los registros de error | baja | express-greenborn-sso-back | [ ] pendiente |
| [SSO-023](#sso-023) | Un error de base activa la validación por el campo antiguo `access_token` | baja | express-greenborn-sso-back | [ ] pendiente |
| [SSO-024](#sso-024) | `ssoRoleMap` como texto se ignora y los comodines admiten dominios parecidos | baja | express-greenborn-sso-back | [ ] pendiente |
| [SSO-025](#sso-025) | El campo `status` del usuario no se comprueba | baja | express-greenborn-sso-back | [ ] pendiente |
| [SSO-026](#sso-026) | El logout puede dejar activo el token recién renovado | baja | express-greenborn-sso-back | [ ] pendiente |
| [SSO-027](#sso-027) | Angular conserva el token local cuando falla el callback o al cerrar sesión | baja | angular-greenborn-sso-front | [ ] pendiente |
| [SSO-028](#sso-028) | El interceptor Angular compara la URL del API por prefijo de texto | baja | angular-greenborn-sso-front | [ ] pendiente |
| [SSO-029](#sso-029) | `requirePermission()` sin argumentos permite el acceso | baja | express-greenborn-sso-back | [ ] pendiente |
| [SSO-030](#sso-030) | El límite por IP trata cada dirección IPv6 como un cliente distinto | baja | express-greenborn-sso-back | [ ] pendiente |
| [SSO-031](#sso-031) | CORS abierto por defecto en el WebSocket | baja | express-greenborn-sso-back | [ ] pendiente |
| [SSO-032](#sso-032) | Las preferencias no tienen límite de cantidad ni de tamaño | baja | express-greenborn-sso-back | [ ] pendiente |
| [SSO-033](#sso-033) | El registro de actividad se puede evitar o alterar | baja | express-greenborn-sso-back | [ ] pendiente |
| [SSO-034](#sso-034) | El token temporal y el `unique_id` quedan en URLs, historial y registros | baja | express-greenborn-sso-back, vue-greenborn-sso-front, angular-greenborn-sso-front | [ ] pendiente |
| [SSO-035](#sso-035) | Errores silenciados en contra de la convención del proyecto | baja | express-greenborn-sso-back, vue-greenborn-sso-front, angular-greenborn-sso-front | [ ] pendiente |
| [SSO-036](#sso-036) | Cabeceras de seguridad: documentación y opciones que no coinciden con el código | informativa | express-greenborn-sso-back | [ ] pendiente |

## Hallazgos

<a id="sso-001"></a>

### SSO-001 — `authMiddleware` deja pasar sin usuario si el hook devuelve `null`

- **Estado:** [ ] pendiente
- **Severidad:** alta
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/middleware.js:39-55`, `express-greenborn-sso-back/src/middleware.js:151-159`, `express-greenborn-sso-back/src/service.js:38-40`
- **Descripción:** `authenticate()` guarda en `req.user` lo que devuelva `resolveSsoSession` y responde siempre `{ ok: true }`. Si `createUserFromSso` o `ssoIdLink.createUser` devuelven `null`/`undefined`, `getSuspension(null)` da `null` y se llama a `next()` con `req.user` vacío. El handshake de socket sí lo controla (`socket.js:144`); HTTP no.
- **Escenario de explotación:** Una app usa `createUserFromSso` para admitir solo ciertos emails y devuelve `null` al resto. Cualquier cuenta de Google con token SSO válido pasa `authMiddleware` y llega a las rutas protegidas solo con ese middleware. `requirePermission` y `requireRole` sí la frenan (401).
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor): con `createUserFromSso: async () => null` se ejecutó `next()` con `user: null`
- **Corrección propuesta:**
  1. En `authenticate()`, si el usuario resuelto es nulo, devolver `{ ok: false, status: 403, body: { success: false, error: "SSO_USER_NOT_LINKED" } }` y marcar `res.ssoValidSession = true`.
  2. No guardar en caché esa sesión (`service.js:63-74`).
  3. En `authMiddlewareOptional`, tratarlo como anónimo.
  4. Documentar en el README que `null` significa acceso denegado.
- **Criterio de cierre:** Test nuevo: hook que devuelve `null` y `undefined` → `authMiddleware` responde 403 y no llama a `next()`; el opcional continúa sin `req.user`.

<a id="sso-002"></a>

### SSO-002 — Bloqueo global de usuarios por rate limit detrás de un proxy

- **Estado:** [ ] pendiente
- **Severidad:** alta
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/rateLimit.js:8`, `express-greenborn-sso-back/src/rateLimit.js:84-91`, `express-greenborn-sso-back/src/rateLimit.js:287-293`
- **Descripción:** Por defecto `trustProxy` es `false`. Detrás de un proxy inverso, si tampoco se configuró `trust proxy` en Express, todas las peticiones comparten la IP del proxy. El límite de tokens es de 3 fallos y, una vez bloqueada la IP, rechaza también los tokens válidos. No hay aviso de esa configuración, y ni el ejemplo básico del README ni la demo la incluyen.
- **Escenario de explotación:** Sin autenticarse, un atacante envía 3 peticiones con tokens inválidos cada 5 minutos → todos los usuarios de la app reciben 429 en las rutas protegidas y no pueden abrir sockets. También afecta a usuarios legítimos que comparten IP (NAT).
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor): tres tokens inválidos y luego uno válido desde la misma IP → 429. No se comprobó qué despliegues están afectados
- **Corrección propuesta:**
  1. Registrar una advertencia si llega `X-Forwarded-For` y `trustProxy` está desactivado y Express no confía en el proxy.
  2. Agregar `trustProxy` al ejemplo básico del README y a la demo.
  3. Acordar con el usuario si un token válido debe pasar el bloqueo: rechazarlo es una decisión deliberada desde 1.10.4. Alternativa: clave por IP + hash del token, más un tope alto por IP.
  4. Revisar la configuración de cada consumidor.
- **Criterio de cierre:** Test: con `X-Forwarded-For` distinto y `trustProxy: 1`, el bloqueo de un cliente no afecta a otro. La advertencia aparece una vez si falta la configuración. Los consumidores detrás de proxy quedan revisados.

<a id="sso-003"></a>

### SSO-003 — El registro de actividad guarda contraseñas y otros secretos en claro

- **Estado:** [ ] pendiente
- **Severidad:** alta
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/activityLog.js:11-32`, `express-greenborn-sso-back/src/activityLog.js:86-99`
- **Descripción:** Con `activityLog` activo (es opcional) se guardan `req.body` y `req.query` completos de cada ruta autenticada. Solo se excluyen cadenas base64 o de más de 4096 caracteres; no se filtran claves sensibles, y `captureBody` está activo por defecto. También se guarda el `unique_id`.
- **Escenario de explotación:** Un usuario cambia su contraseña en una ruta con `authMiddleware` → la contraseña actual y la nueva quedan en `gb_sso_log_actividad`. Quien lea esa tabla o un respaldo obtiene credenciales utilizables.
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor): un body con `password_actual` se insertó sin ocultar
- **Corrección propuesta:**
  1. Enmascarar, de forma recursiva y sin distinguir mayúsculas, las claves que contengan `password`, `contrasena`, `clave_acceso`, `token`, `secret`, `authorization`, `api_key`, `unique_id`, `otp` o `cvv`, con lista ampliable por opción.
  2. Quitar `unique_id` y claves sensibles de `endpoint`.
  3. Evaluar `captureBody: false` por defecto.
  4. Preparar, para que el usuario lo autorice, un saneamiento de los registros existentes.
- **Criterio de cierre:** Test con claves sensibles en el primer nivel, anidadas y en arrays: ningún valor llega al `insert`. README actualizado.

<a id="sso-004"></a>

### SSO-004 — Dependencias con vulnerabilidades altas conocidas

- **Estado:** [x] resuelto (back 1.17.2, Vue 1.10.1, Angular 1.1.1; publicación pendiente de autorización)
- **Severidad:** alta
- **Paquete:** express-greenborn-sso-back, vue-greenborn-sso-front, angular-greenborn-sso-front
- **Ubicación:** `express-greenborn-sso-back/package.json` (dependencies), `express-greenborn-sso-back/package-lock.json`, `vue-greenborn-sso-front/package-lock.json`, `angular-greenborn-sso-front/package-lock.json`
- **Descripción:** `npm audit --omit=dev` informa vulnerabilidades altas: 5 en el back, 2 en Vue y 4 en Angular. Versiones bloqueadas: `axios` 1.19.0, `engine.io` 6.6.9, `ws` 8.21.3, `follow-redirects` 1.16.0 y `socket.io-adapter` 2.5.8. Las más relevantes son las de denegación de servicio de `engine.io` y `ws`, porque `attachSocket` las expone a la red. Varias de `axios` exigen una contaminación de prototipos previa o adaptadores que este paquete no usa.
- **Escenario de explotación:** Un cliente remoto abre conexiones especialmente armadas contra `/socket.io` → agotamiento de memoria o caída del proceso (GHSA-c8pq-854x-25q2, GHSA-v775-f652-7rv6, GHSA-37g9-w4hg-h9qr).
- **Verificación:** versiones y avisos confirmados con `npm audit`; la explotación en este paquete es sospecha que requiere prueba
- **Corrección propuesta:**
  1. Ejecutar `npm audit fix` (sin `--force`) en los tres paquetes.
  2. Subir en `package.json` el mínimo de `axios` y `socket.io` a versiones corregidas: los lockfiles no llegan a los consumidores.
  3. Actualizar el lockfile de cada consumidor.
- **Criterio de cierre:** `npm audit --omit=dev` sin vulnerabilidades altas en los tres paquetes, y tests y builds en verde.
- **Hecho (2026-12-25):**
  - `npm audit fix` sin `--force` en los tres paquetes. En los lockfiles quedan `axios` 1.23.0, `follow-redirects` 1.16.3, `ws` 8.23.4, `engine.io` 6.6.13, `socket.io-adapter` 2.5.9 y, en el back, `socket.io` 4.8.4. También se actualizaron algunas dependencias de desarrollo.
  - Mínimos en `package.json`: `axios` `^1.22.0` (back y Angular) y `socket.io` `^4.8.4` (back). `socket.io-client` no se subió: 4.8.4 declara el mismo rango de `engine.io-client` que 4.8.3.
  - Versión patch en los tres paquetes. No se modificó código fuente.
- **Resultado:** `npm audit --omit=dev` informa 0 vulnerabilidades en los tres. Back: 175/175 tests y build correcto. Vue: 14/14 tests y build correcto. Angular: build correcto (no tiene script de tests).
- **Pendiente:**
  - Publicar las tres versiones, con autorización del usuario y después de consultar `PROYECTOS_PAQUETES_GREENBORN.md` y preguntar por los consumidores.
  - Actualizar el lockfile de cada consumidor (paso 3). Es necesario: los rangos de `socket.io` y `socket.io-client` no obligan por sí solos a instalar `engine.io` y `ws` corregidos sobre un lockfile existente.
- **Fuera del criterio (solo desarrollo, requieren `--force` o cambio mayor):** `npm audit` completo todavía informa 3 moderadas en el back, 1 crítica y 1 moderada en Vue (`vite`, `esbuild`), y 5 críticas, 10 altas y 23 moderadas en Angular (cadena de `@angular-devkit/build-angular`).

<a id="sso-005"></a>

### SSO-005 — La caché acepta sesiones que el SSO rechazó

- **Estado:** [x] resuelto (versión 1.18.0; publicación pendiente de autorización)
- **Severidad:** media
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/middleware.js:87-99`, `express-greenborn-sso-back/src/service.js:256-278`
- **Descripción:** Con el token en caché, solo se rechaza la sesión si `/auth/extend` responde 401 o 403. Un 200 con `success: false`, o un 400/404/410, se trata como falla transitoria y se autentica con los datos cacheados, aunque el código sea `SESSION_EXPIRED` o `SESSION_NOT_FOUND`. Cada petición renueva además las 12 h de la caché, por lo que no hay un máximo absoluto mientras el SSO falle.
- **Escenario de explotación:** Se revoca una sesión y el SSO contesta 404 `SESSION_NOT_FOUND` (o 200 con `success: false`) → un token robado sigue funcionando mientras se use. Lo mismo durante una caída del SSO.
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor) con respuestas simuladas; falta comprobar qué códigos HTTP devuelve el SSO real
- **Corrección propuesta:**
  1. En `tryExtendSsoSession`, marcar `rejected: true` si `isSessionGone(error)`, si hay `require_reauth`, o ante un 4xx distinto de 408/429.
  2. Tratar como rechazo un 200 con `success: false`.
  3. Guardar la fecha de la última validación real y limitar el uso sin SSO a un plazo corto configurable, que no se renueve.
- **Criterio de cierre:** Tests: 200 con `success: false` y 404 `SESSION_NOT_FOUND` con caché → 401 con `require_reauth`. Red caída → se acepta solo dentro del plazo.
- **Hecho (2026-12-25):**
  - `tryExtendSsoSession` marca como rechazo un `200` con `success: false`, `SESSION_EXPIRED`/`SESSION_NOT_FOUND`, `require_reauth` y cualquier `4xx` salvo `408`/`429`. Es un cambio de comportamiento por defecto (la corrección en sí).
  - Opción nueva `cacheStaleMaxMs` (sin valor por defecto): la caché guarda `validatedAt` y, vencido el plazo, deja de usarse y se verifica contra el SSO (con el SSO caído responde `500`, sin cerrar la sesión).
  - Tests en `test/security-fixes.test.js`.
- **Para decidir:** si `cacheStaleMaxMs` debe tener un valor por defecto. Sin él, una caída del SSO sigue sin máximo absoluto. Sigue sin comprobarse qué códigos devuelve el SSO real.

<a id="sso-006"></a>

### SSO-006 — Quitar un rol no es efectivo: el SSO lo vuelve a asignar

- **Estado:** [ ] pendiente (parcial en 1.18.0: falta definir la fuente de verdad)
- **Severidad:** media
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/service.js:89-94`, `express-greenborn-sso-back/src/rbac.js:54-62`, `express-greenborn-sso-back/src/userManagement.js:84-96`
- **Descripción:** Con `rbac`, cada petición SSO llama a `ensureUserRole`, que agrega el rol de `SSO_ROLE_MAP` o el rol por defecto. Nunca quita roles: tampoco se retira el anterior si cambia el mapa.
- **Escenario de explotación:** Un administrador quita `ADMIN` a un usuario con `updateUser(id, { roles: [] })` y el email sigue en el mapa → en la siguiente petición recupera `ADMIN`. A la inversa, sacarlo del mapa no le quita el rol guardado.
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor): tras `roles: []`, la siguiente sincronización devolvió `ADMIN`
- **Corrección propuesta:**
  1. Definir con el usuario la fuente de verdad (mapa o base).
  2. Opción retrocompatible `roleSync: "always" | "on-create"`.
  3. Si manda el mapa, registrar el origen de cada asignación para poder retirarla sin tocar las manuales.
  4. Documentar el comportamiento.
- **Criterio de cierre:** Test: con `on-create`, un rol quitado no reaparece; el modo elegido para el mapa retira el rol cuando el email sale de él.
- **Hecho (2026-12-25):** opción `roleSync: "always" | "on-create"`, por defecto `"always"` (sin cambios). Con `"on-create"` un rol quitado no reaparece. Documentado en el README; tests en `test/security-fixes.test.js`.
- **Pendiente:**
  - Decidir con el usuario la fuente de verdad (mapa o base) y si cambia el valor por defecto. Con el valor por defecto el problema persiste.
  - Si manda el mapa: retirar el rol cuando el email sale de él requiere registrar el origen de cada asignación (columna o tabla nueva: cambio de esquema).

<a id="sso-007"></a>

### SSO-007 — Un usuario eliminado se recrea en la siguiente petición

- **Estado:** [x] resuelto (versión 1.18.0; publicación pendiente de autorización)
- **Severidad:** media
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/userManagement.js:55-71`, `express-greenborn-sso-back/src/service.js:85-134`
- **Descripción:** `deleteUser` no revoca la sesión SSO, no borra la caché ni deja una marca de baja, y no toca `user_tokens`. El alta automática vuelve a crear la cuenta. `register: false` no la impide.
- **Escenario de explotación:** Se elimina a un usuario que conserva su token → su siguiente petición crea una cuenta nueva con el rol del mapa. En esquemas propios sin borrado en cascada, sus tokens locales quedan además huérfanos.
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor): después de `deleteUser` se creó otro usuario, con el rol del mapa
- **Corrección propuesta:**
  1. Agregar la opción `autoProvision` (valor actual `true`); con `false`, responder 403 a emails sin usuario local.
  2. Desactivar los tokens locales en `deleteUser`.
  3. Hacer el borrado en una transacción.
  4. Recomendar `suspendUser` en el README para cortar el acceso.
- **Criterio de cierre:** Test: con `autoProvision: false`, un usuario eliminado recibe 403 y no se inserta ninguna fila; sus tokens locales quedan inactivos.
- **Hecho (2026-12-25):**
  - Opción `autoProvision`, por defecto `true` (sin cambios). Con `false` responde `403 SSO_USER_NOT_LINKED` sin insertar filas, sin llamar a `ssoIdLink.createUser`, y llama a `createUserFromSso` solo si el email ya existe.
  - `deleteUser` desactiva los tokens locales y hace los borrados en una transacción (sin cambios de esquema). Si la tabla de tokens no existe o no tiene las columnas esperadas, omite ese paso y lo registra.
  - README actualizado (recomienda `suspendUser`). Tests en `test/security-fixes.test.js`, incluidos dos con SQLite real.
- **Para decidir:** si `autoProvision` debe pasar a `false` por defecto. Con `true` la cuenta eliminada se sigue recreando.

<a id="sso-008"></a>

### SSO-008 — Un error de base en la autorización puede terminar el proceso

- **Estado:** [x] resuelto (versión 1.18.0; publicación pendiente de autorización)
- **Severidad:** media
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/middleware.js:205-251`, `express-greenborn-sso-back/src/router.js:52-67`
- **Descripción:** `requireRole`, `requirePermission` y `GET /me` son funciones asíncronas que consultan la base sin capturar errores. Express 4 (versión admitida) no maneja promesas rechazadas. En Node 15 o superior, un rechazo no manejado termina el proceso por defecto.
- **Escenario de explotación:** Un usuario autenticado satura el pool de conexiones, o la base falla un momento → la consulta de permisos lanza un error, la petición queda sin respuesta y el proceso puede caer para todos.
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor): las funciones rechazan la promesa ante un error de base. La caída con Express 4 se deduce del código; falta una prueba con servidor
- **Corrección propuesta:**
  1. Envolver las tres funciones en `try/catch`, registrar el error y responder 500, sin llamar nunca a `next()` sin error.
  2. Revisar otros manejadores asíncronos del router.
- **Criterio de cierre:** Test con Express 4 y un knex que falla: respuesta 500 y ningún evento `unhandledRejection`.
- **Hecho (2026-12-25):** `requireRole`, `requirePermission` y `GET /me` capturan el error, lo registran y responden `500` sin llamar a `next()`. Los demás manejadores asíncronos del router ya tenían `try/catch`. Test con Express 4 y un knex que falla en `test/security-fixes.test.js`.

<a id="sso-009"></a>

### SSO-009 — Los manejadores asíncronos de socket pueden tumbar el proceso y filtran errores

- **Estado:** [ ] pendiente
- **Severidad:** media
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/socket.js:186-197`, `express-greenborn-sso-back/src/socket.js:214-220`, `express-greenborn-sso-back/src/socket.js:224-230`
- **Descripción:** El `try/catch` que rodea a los manejadores de `onFunction`, `onConnection` y `onDisconnect` no espera promesas: un error en un manejador `async` queda sin capturar. En los síncronos, `err.message` se envía al cliente y puede contener SQL.
- **Escenario de explotación:** Un usuario autenticado envía un payload que hace fallar un manejador `async` → rechazo no manejado y posible caída del proceso. Con uno síncrono que falle, recibe el texto interno del error.
- **Verificación:** confirmado leyendo código; la caída requiere prueba
- **Corrección propuesta:**
  1. Ejecutar `Promise.resolve().then(() => handler(...)).catch(...)` en los tres casos.
  2. Responder al cliente un mensaje genérico y registrar el detalle en el servidor.
  3. Ignorar `ack` si no es una función.
- **Criterio de cierre:** Test: un manejador `async` que lanza no genera `unhandledRejection` y el `ack` recibe un mensaje genérico.

<a id="sso-010"></a>

### SSO-010 — Se devuelven hashes de contraseña o tokens al cliente

- **Estado:** [ ] pendiente
- **Severidad:** media
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/createSsoAuth.js:35-42`, `express-greenborn-sso-back/src/createSsoAuth.js:53`, `express-greenborn-sso-back/src/userManagement.js:98`, `express-greenborn-sso-back/README.md:52`, `express-greenborn-sso-back/demo/server.js:45-60`
- **Descripción:** `sensitiveFields` es una lista fija: no incluye la columna de `localLogin.passwordField` ni la de `tables.accessTokenField` si tienen otro nombre. `req.user` y el resultado de `updateUser` llevan la fila completa, y el ejemplo del README y la demo envían `req.user` al cliente sin filtrar.
- **Escenario de explotación:** Una app con `passwordField: "password"` → `/login`, `/me` y `/sso-profile` incluyen el hash; los fronts lo guardan en `localStorage` y un XSS o una extensión puede leerlo para atacarlo sin conexión.
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor): `/me` devolvió la clave `password` y `updateUser` la fila completa
- **Corrección propuesta:**
  1. Sumar siempre a `sensitiveFields` los nombres configurados en `localLogin.passwordField` y `tables.accessTokenField`.
  2. Quitar esos campos de `req.user` al autenticar, o definirlos como no enumerables; revisar antes si algún consumidor los usa.
  3. Filtrar el resultado de `updateUser`.
  4. Exponer `sso.publicUser(user)` y usarlo en el README y la demo.
- **Criterio de cierre:** Tests con `passwordField` y `accessTokenField` propios: ninguna respuesta ni `updateUser` los incluye. README y demo ya no envían `req.user` sin filtrar.

<a id="sso-011"></a>

### SSO-011 — Tokens locales sin vencimiento por defecto y guardados en claro

- **Estado:** [ ] pendiente
- **Severidad:** media
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/service.js:154-168`, `express-greenborn-sso-back/src/service.js:185-199`, `express-greenborn-sso-back/src/userManagement.js:73-99`
- **Descripción:** Sin `tokenTtlMs`, `expires_at` queda nulo y el token no vence nunca. El valor se guarda tal cual en `user_tokens`. Cambiar la contraseña con `updateUser` no cierra las sesiones abiertas.
- **Escenario de explotación:** Alguien obtiene un respaldo o lectura de `user_tokens` → usa directamente cualquier token activo, incluso antiguo y después de que el dueño cambió su contraseña.
- **Verificación:** confirmado leyendo código
- **Corrección propuesta:**
  1. Definir un `tokenTtlMs` por defecto (por ejemplo 30 días) y permitir desactivarlo de forma explícita.
  2. Guardar SHA-256 del token y buscar por hash, con un período de transición para los existentes.
  3. Desactivar los tokens del usuario cuando `updateUser` cambie la contraseña.
  4. Planificar la migración: cambia el esquema de datos de los consumidores.
- **Criterio de cierre:** Tests: un login sin configurar TTL crea `expires_at`; la base no contiene el token emitido; tras cambiar la contraseña, el token anterior da 401.

<a id="sso-012"></a>

### SSO-012 — No se comprueba para qué aplicación se emitió el token

- **Estado:** [ ] pendiente
- **Severidad:** media
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/ssoClient.js:10-25`, `express-greenborn-sso-back/src/middleware.js:117-119`
- **Descripción:** La verificación envía solo el token y el `unique_id`. No se envía ni se comprueba la aplicación de origen. Si el SSO no la valida por otro medio, un token emitido para una app sirve en todas.
- **Escenario de explotación:** El backend de una app comprometida del ecosistema recibe en cada petición el token y el `unique_id` → los reenvía al backend de otra app y actúa como ese usuario, incluso como administrador.
- **Verificación:** la falta de control en el paquete está confirmada; que sea explotable es sospecha que requiere prueba contra el SSO. Si se confirma, subir a alta
- **Corrección propuesta:**
  1. Comprobar en un entorno de prueba si un token de la app A es aceptado por la app B.
  2. Si lo es, enviar un identificador de app en `verify` y `extend`, y hacer que el SSO lo valide o devuelva la app de origen.
  3. Agregar la opción `appId`/`audience` y rechazar si no coincide.
- **Criterio de cierre:** Prueba documentada: un token de A es rechazado por B. Test unitario con una respuesta de otra app → 401.

<a id="sso-013"></a>

### SSO-013 — El `unique_id` se usa como `state` y no es aleatorio seguro ni de un solo uso

- **Estado:** [ ] pendiente
- **Severidad:** media
- **Paquete:** vue-greenborn-sso-front, angular-greenborn-sso-front
- **Ubicación:** `vue-greenborn-sso-front/src/core/keys.js:38-40`, `vue-greenborn-sso-front/src/core/ssoClient.js:61-88`, `angular-greenborn-sso-front/src/core/keys.ts:7-9`, `angular-greenborn-sso-front/src/services/sso-auth.service.ts:59-87`
- **Descripción:** El callback solo compara `unique_id` con el valor de `localStorage`. Se genera con fecha y `Math.random()`, se conserva entre inicios de sesión y viaja en URLs. Tampoco se exige que haya un login en curso. El canje en `/auth/login` envía solo el token temporal, así que el cliente no lo liga al navegador que inició el proceso.
- **Escenario de explotación:** Quien conozca el `unique_id` de la víctima (registros, historial) le envía un enlace al callback con un token temporal propio → la víctima queda usando la cuenta del atacante y carga ahí sus datos. Quien intercepte un token temporal de otro podría además canjearlo.
- **Verificación:** confirmado leyendo código; el canje de un token ajeno requiere prueba contra el SSO
- **Corrección propuesta:**
  1. Generar valores con `crypto.randomUUID()` o `crypto.getRandomValues()`.
  2. Crear en cada `login()` un `state` propio en `sessionStorage`, con vencimiento, y borrarlo al usarlo. Requiere que el SSO lo devuelva o admitirlo en la URL de retorno.
  3. Mientras tanto, rechazar callbacks sin un login pendiente.
  4. Evaluar PKCE con el servidor SSO.
- **Criterio de cierre:** Tests en ambos fronts: callback sin login pendiente, con `state` repetido o vencido → error, sin guardar token. No queda `Math.random` en la generación.

<a id="sso-014"></a>

### SSO-014 — El token de sesión se guarda en `localStorage`

- **Estado:** [ ] pendiente
- **Severidad:** media
- **Paquete:** vue-greenborn-sso-front, angular-greenborn-sso-front
- **Ubicación:** `vue-greenborn-sso-front/src/core/ssoClient.js:86-88`, `vue-greenborn-sso-front/src/core/ssoClient.js:242-244`, `angular-greenborn-sso-front/src/services/sso-auth.service.ts:84-87`
- **Descripción:** El bearer, el `unique_id` y los datos del usuario quedan en `localStorage`, accesibles a cualquier script del mismo origen. El `unique_id` no aporta protección extra porque se guarda junto al token.
- **Escenario de explotación:** Un XSS en la app o en una dependencia lee ambos valores y los envía fuera → el atacante usa la sesión desde otro equipo hasta que se revoque.
- **Verificación:** confirmado leyendo código; requiere un XSS en la app consumidora
- **Corrección propuesta:**
  1. Diseñar un modo opcional con cookie `HttpOnly; Secure; SameSite` emitida por el back propio, con protección CSRF.
  2. A corto plazo, permitir almacenamiento inyectable (`sessionStorage` o memoria).
  3. Documentar el riesgo y recomendar una CSP estricta.
  4. Quitar el token visible de la demo Angular (`angular-greenborn-sso-front/demo/src/app/home.component.ts:18`).
- **Criterio de cierre:** Existe un modo que no deja el token accesible a JavaScript, con tests, y el README explica las opciones.

<a id="sso-015"></a>

### SSO-015 — El interceptor Angular acepta `X-New-Token` de cualquier servidor

- **Estado:** [ ] pendiente
- **Severidad:** media
- **Paquete:** angular-greenborn-sso-front
- **Ubicación:** `angular-greenborn-sso-front/src/interceptor/sso-axios.ts:56-61`
- **Descripción:** `responseInterceptor` guarda el token de la cabecera sin comprobar que la respuesta venga de `nodeApiBaseUrl`. Por defecto se instala en la instancia global de axios. El interceptor de peticiones sí filtra por URL.
- **Escenario de explotación:** La app consulta con axios un servicio externo malicioso o comprometido, que responde `X-New-Token` y la expone por CORS → el navegador reemplaza el token por uno del atacante y el usuario pasa a operar en otra cuenta o pierde la sesión.
- **Verificación:** confirmado leyendo código
- **Corrección propuesta:**
  1. Aplicar el token solo si la URL final de la petición pertenece al origen y ruta de `nodeApiBaseUrl`.
  2. Usar la misma función de comparación que en SSO-028.
  3. Validar que sea un texto no vacío.
- **Criterio de cierre:** Test: una respuesta de otro origen con `X-New-Token` no modifica `localStorage`; una del API propio sí.

<a id="sso-016"></a>

### SSO-016 — Vinculación por email sin comprobar que esté verificado

- **Estado:** [ ] pendiente
- **Severidad:** media
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/service.js:85-96`, `express-greenborn-sso-back/src/router.js:134-136`
- **Descripción:** La sincronización por defecto vincula la cuenta SSO con cualquier usuario local del mismo email y conserva su contraseña y sesiones. El README describe el riesgo y una solución con `createUserFromSso`, pero el comportamiento por defecto no protege ni avisa. Tampoco se mira si el SSO marca el email como verificado.
- **Escenario de explotación:** En una app con registro local sin verificación, el atacante registra el email de la víctima con contraseña propia → la víctima entra luego con Google a esa misma cuenta y el atacante conserva el acceso.
- **Verificación:** confirmado leyendo código; depende de que la app tenga registro local. No se verificó si el SSO envía un indicador de email verificado
- **Corrección propuesta:**
  1. Opción `emailVerifiedField`: si la cuenta local no está verificada, anular la contraseña y los tokens al vincular, en una transacción.
  2. Avisar al iniciar si `localLogin` está activo sin esa opción ni `createUserFromSso`.
  3. Rechazar emails que el SSO marque como no verificados.
- **Criterio de cierre:** Test: vincular un usuario local no verificado anula su contraseña y sus tokens; uno verificado no cambia.

<a id="sso-017"></a>

### SSO-017 — Los sockets siguen abiertos después de vencer o revocarse la sesión

- **Estado:** [ ] pendiente
- **Severidad:** media
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/socket.js:194-196`, `express-greenborn-sso-back/src/socketRegistry.js:44-56`
- **Descripción:** `revalidateMs` está desactivado por defecto y, para sesiones SSO, `checkSession` solo mira si el usuario existe y no está suspendido: nunca si el token sigue vigente. Las acciones y mensajes usan además el usuario cargado al conectar, con sus roles de ese momento.
- **Escenario de explotación:** Se revoca una sesión SSO robada desde otra app o desde otra instancia del backend → el socket ya abierto sigue recibiendo eventos y ejecutando funciones mientras no se corte.
- **Verificación:** confirmado leyendo código
- **Corrección propuesta:**
  1. Agregar una duración máxima de conexión o una revalidación SSO espaciada (por ejemplo cada 10 a 15 minutos), con límite de llamadas.
  2. Actualizar `socket.data.user` al revalidar.
  3. Recomendar `revalidateMs` en el README.
- **Criterio de cierre:** Test: con el SSO simulado rechazando el token, el socket recibe `session:revoked` en la siguiente revalidación, y un cambio de rol se refleja en `socket.data.user`.

<a id="sso-018"></a>

### SSO-018 — El límite de intentos por cuenta se evita enviando el usuario como número

- **Estado:** [ ] pendiente
- **Severidad:** media
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/rateLimit.js:241-253`, `express-greenborn-sso-back/src/router.js:17-22`, `express-greenborn-sso-back/src/service.js:201-209`
- **Descripción:** `usernameFor` devuelve `null` si `username` no es texto, y entonces se aplica solo el límite por IP. La ruta acepta igualmente ese valor y lo usa en la consulta. En MySQL y PostgreSQL un número puede coincidir con un usuario numérico, como un DNI.
- **Escenario de explotación:** Contra el usuario `"30123456"`, el atacante envía `{"username": 30123456}` rotando direcciones IP → el tope de 10 intentos por cuenta nunca se activa.
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor): 15 fallos desde 15 IP dieron 15 respuestas 401 con número, y 10 más 5 respuestas 429 con texto. La coincidencia en MySQL/PostgreSQL requiere prueba; en SQLite no coincidió
- **Corrección propuesta:**
  1. Responder 400 en `/login` si `username` o `password` no son texto, o si superan un largo máximo.
  2. Hacer que `usernameFor` convierta números a texto, para rutas propias que usen `loginRateLimit`.
  3. Probar en MySQL variantes que la intercalación considere iguales, como caracteres de ancho cero, que hoy generan claves distintas.
- **Criterio de cierre:** Tests: `username` numérico, booleano, objeto o array → 400 sin consultar la base. El límite por cuenta se activa con independencia del tipo.

<a id="sso-019"></a>

### SSO-019 — Falta comprobar la lista de URLs de retorno del servidor SSO

- **Estado:** [ ] pendiente
- **Severidad:** media
- **Paquete:** vue-greenborn-sso-front, angular-greenborn-sso-front (servidor SSO externo)
- **Ubicación:** `vue-greenborn-sso-front/src/core/ssoClient.js:53-58`, `angular-greenborn-sso-front/src/services/sso-auth.service.ts:51-56`
- **Descripción:** El cliente envía `url_redireccion_app` en la URL de `/auth/google` y el SSO devuelve ahí el token temporal. La seguridad depende de que el servidor valide ese destino contra una lista exacta. Su código no está en este monorepo.
- **Escenario de explotación:** Si no lo valida, el atacante envía a la víctima un enlace al SSO legítimo con un destino propio → recibe el token temporal, lo canjea y entra a su cuenta.
- **Verificación:** sospecha que requiere prueba en el servidor SSO. Si se confirma, subir a crítica
- **Corrección propuesta:**
  1. Revisar el código o la configuración del servidor SSO.
  2. Exigir coincidencia exacta de origen y ruta con URLs registradas por app, sin prefijos ni comodines.
  3. Hacer que el token temporal sea de un solo uso y de corta duración.
- **Criterio de cierre:** Prueba documentada en un entorno autorizado: destinos no registrados, con subdominio parecido o con `@` son rechazados.

<a id="sso-020"></a>

### SSO-020 — Las rutas opcionales reinician el contador de tokens inválidos

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/rateLimit.js:297-309`, `express-greenborn-sso-back/src/middleware.js:182-188`
- **Descripción:** El limitador considera éxito cualquier respuesta 2xx. Una ruta con `authMiddlewareOptional` responde 200 aunque el token sea inválido, y eso borra los fallos acumulados de la IP.
- **Escenario de explotación:** El atacante alterna un intento en una ruta protegida con otro en una opcional → nunca llega al bloqueo y puede provocar llamadas ilimitadas al SSO. Adivinar un token local de 256 bits sigue siendo inviable.
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor): 8 tokens inválidos alternados dieron 8 respuestas 401 y ningún 429
- **Corrección propuesta:**
  1. Marcar en `res` el resultado real de la autenticación.
  2. Reiniciar el contador solo si se autenticó y sumar un fallo si se presentó un token inválido, sin depender del código HTTP.
- **Criterio de cierre:** Test: alternar rutas opcionales y protegidas con tokens inválidos termina en 429.

<a id="sso-021"></a>

### SSO-021 — El tiempo de respuesta del login revela si el usuario existe

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/service.js:201-209`
- **Descripción:** Si el usuario no existe se responde sin ejecutar `verifyPassword`. Con bcrypt u otro hash lento, la diferencia es medible.
- **Escenario de explotación:** El atacante mide el tiempo de `/login` con distintos nombres → distingue los existentes y concentra ahí sus intentos.
- **Verificación:** confirmado leyendo código; no se midió la diferencia
- **Corrección propuesta:**
  1. Ejecutar siempre `verifyPassword` contra un hash ficticio del mismo costo cuando no haya usuario o su hash sea nulo.
  2. Permitir configurar ese hash y documentarlo para `handler` propios.
- **Criterio de cierre:** Test: `verifyPassword` se invoca una vez exista o no el usuario, y ambos casos responden igual.

<a id="sso-022"></a>

### SSO-022 — Tokens y datos externos sin limpiar en los registros de error

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/service.js:294`, `express-greenborn-sso-back/src/service.js:175`, `express-greenborn-sso-back/src/middleware.js:162`, `express-greenborn-sso-back/src/middleware.js:190`, `express-greenborn-sso-back/src/middleware.js:121`
- **Descripción:** Los mensajes de error de knex incluyen la consulta con sus valores. El token se oculta en `service.js:173`, pero no al fallar `deactivateToken` ni la consulta alternativa por `access_token`. Además, `unique_id` se registra sin escapar saltos de línea.
- **Escenario de explotación:** Una falla de base durante el logout deja el token completo, todavía activo, en los registros → quien los lea puede usarlo. Un `unique_id` con saltos de línea permite simular entradas de registro.
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor): ambos mensajes contenían el token de prueba. La inserción de líneas falsas se dedujo del código
- **Corrección propuesta:**
  1. Crear una función común que quite el token de cualquier error antes de registrarlo.
  2. Registrar `unique_id` con `JSON.stringify` y recortado.
  3. Reducir `tokenPreview` a un hash corto; hoy muestra completos los tokens de hasta 20 caracteres.
- **Criterio de cierre:** Tests con errores de base en ambos caminos: el logger nunca recibe el token. Un `unique_id` con salto de línea ocupa una sola línea.

<a id="sso-023"></a>

### SSO-023 — Un error de base activa la validación por el campo antiguo `access_token`

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/service.js:171-177`
- **Descripción:** Ante cualquier error al consultar `user_tokens`, se acepta un token que coincida con `user.access_token`. Ese campo no tiene vencimiento, estado activo ni revocación en logout, y se guarda en claro.
- **Escenario de explotación:** Quien conserve un `access_token` antiguo → vuelve a entrar mientras falle la tabla de tokens, o siempre si esa tabla no existe.
- **Verificación:** confirmado leyendo código
- **Corrección propuesta:**
  1. Activar ese camino solo con una opción explícita, por ejemplo `legacyAccessToken: true`.
  2. Sin la opción, propagar el error y responder 500.
  3. Identificar antes qué consumidores dependen de él.
- **Criterio de cierre:** Test: error en `user_tokens` sin la opción → 500 y ninguna consulta a `access_token`.

<a id="sso-024"></a>

### SSO-024 — `ssoRoleMap` como texto se ignora y los comodines admiten dominios parecidos

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/createSsoAuth.js:57-60`, `express-greenborn-sso-back/src/utils.js:8-31`
- **Descripción:** El README y la demo pasan `ssoRoleMap: process.env.SSO_ROLE_MAP` (texto), pero solo se interpreta como JSON cuando la opción falta. Con texto, todos reciben `defaultRoleId` sin aviso. Un JSON inválido también se ignora en silencio. Por otra parte, un patrón sin `@`, como `*greenborn.com`, coincide con cualquier dominio que termine igual.
- **Escenario de explotación:** Una app usa el mapa para dar un rol restringido a ciertos emails y sigue el ejemplo del README → esos usuarios reciben el rol por defecto. Con un patrón sin `@`, alguien con un dominio terminado en ese texto obtiene el rol asignado.
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor): el texto devolvió el rol 3 y el objeto el rol 1; un dominio parecido coincidió con el patrón sin `@`
- **Corrección propuesta:**
  1. Aplicar `parseSsoRoleMap` también a la opción.
  2. Lanzar un error al iniciar si el JSON no es válido.
  3. Exigir que los comodines empiecen con `*@`.
  4. Comparar emails sin distinguir mayúsculas.
  5. Avisar en las notas de versión: los roles de algunos consumidores pueden cambiar.
- **Criterio de cierre:** Tests: texto y objeto dan el mismo rol; JSON inválido y patrón sin `@` fallan al iniciar.

<a id="sso-025"></a>

### SSO-025 — El campo `status` del usuario no se comprueba

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/service.js:108-123`, `express-greenborn-sso-back/src/service.js:160-170`, `express-greenborn-sso-back/src/service.js:226-247`
- **Descripción:** El paquete crea usuarios con `status: 1`, pero ni el login ni los middlewares lo leen. El bloqueo depende de la opción `suspension`, desactivada por defecto. Si un hook propio devuelve el usuario sin esa columna, la suspensión tampoco se aplica.
- **Escenario de explotación:** Un administrador pone `status = 0` creyendo que desactiva la cuenta → el usuario sigue entrando.
- **Verificación:** confirmado leyendo código
- **Corrección propuesta:**
  1. Documentar que `status` no bloquea y que se debe usar `suspension`.
  2. Agregar una opción `activeStatus` que rechace otros valores.
  3. Registrar un aviso si `suspension` está activa y el usuario no trae la columna.
- **Criterio de cierre:** Test: con `activeStatus: 1`, un usuario con `status: 0` recibe 403 por token local, SSO, login y socket.

<a id="sso-026"></a>

### SSO-026 — El logout puede dejar activo el token recién renovado

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/router.js:71-106`, `express-greenborn-sso-back/src/middleware.js:66-75`, `express-greenborn-sso-back/src/service.js:63-74`
- **Descripción:** `POST /logout` pasa por `authMiddleware`, que extiende la sesión y puede recibir un token nuevo. Después se revoca y se borra de la caché el token viejo de la cabecera; el nuevo queda en caché y se envía en `X-New-Token`.
- **Escenario de explotación:** El SSO rota el token durante el logout → el nuevo sigue siendo válido aunque el usuario cerró la sesión. En Angular, el interceptor también podría guardarlo si el logout se hace con axios.
- **Verificación:** el orden de las operaciones está confirmado leyendo código; que el SSO rote tokens y mantenga válido el nuevo es sospecha que requiere prueba
- **Corrección propuesta:**
  1. Guardar el token efectivo en `req.ssoToken` al autenticar.
  2. En el logout, revocar e invalidar ambos tokens y no enviar `X-New-Token`.
  3. Preferible: autenticar el logout sin extender la sesión.
- **Criterio de cierre:** Test con un cliente SSO que rota el token: tras el logout ninguno queda en caché, ambos se revocan y no se envía la cabecera.

<a id="sso-027"></a>

### SSO-027 — Angular conserva el token local cuando falla el callback o al cerrar sesión

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** angular-greenborn-sso-front
- **Ubicación:** `angular-greenborn-sso-front/src/services/sso-auth.service.ts:96-99`, `angular-greenborn-sso-front/src/services/sso-auth.service.ts:293-299`, `angular-greenborn-sso-front/src/interceptor/sso-axios.ts:33-39`
- **Descripción:** `clearSession()` no borra `tokenKey`. Si falla la verificación del perfil, `handleCallback` llama solo a ese método y el bearer queda guardado. El interceptor usa esa clave en primer lugar. Tampoco se borran `userId` ni `username` al cerrar sesión.
- **Escenario de explotación:** En un equipo compartido, el inicio de sesión muestra un error → el token sigue en `localStorage` y las peticiones posteriores salen con la identidad anterior.
- **Verificación:** confirmado leyendo código
- **Corrección propuesta:**
  1. Hacer que `clearSession()` borre también `tokenKey`, `userId`, `username` y el origen de sesión.
  2. Usar la misma función en el servicio y en el interceptor.
- **Criterio de cierre:** Test: tras un fallo de `sso-profile` y tras `logout()`, no queda ninguna clave del paquete en `localStorage`.

<a id="sso-028"></a>

### SSO-028 — El interceptor Angular compara la URL del API por prefijo de texto

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** angular-greenborn-sso-front
- **Ubicación:** `angular-greenborn-sso-front/src/interceptor/sso-axios.ts:41-54`, `angular-greenborn-sso-front/src/interceptor/sso-axios.ts:65`
- **Descripción:** Se usa `startsWith(apiBase)`. Si `nodeApiBaseUrl` no termina en `/`, `https://api.ejemplo.com` también coincide con `https://api.ejemplo.com.otro.net`.
- **Escenario de explotación:** La app hace una petición a una URL influida por el atacante con ese prefijo → el bearer y el `unique_id` se envían a su servidor.
- **Verificación:** confirmado leyendo código; requiere que la app consulte URLs no confiables
- **Corrección propuesta:**
  1. Comparar con `new URL()` el origen exacto y la ruta base con límite en `/`.
  2. Contemplar `baseURL` de axios y rutas relativas.
  3. Reutilizar la función en SSO-015.
- **Criterio de cierre:** Test: dominio con sufijo, credenciales en la URL y otro puerto no reciben `Authorization`; el API propio sí.

<a id="sso-029"></a>

### SSO-029 — `requirePermission()` sin argumentos permite el acceso

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/middleware.js:228-234`
- **Descripción:** Sin permisos indicados, cualquier usuario autenticado pasa. Además, sin `rbac` se compara el permiso contra `role_id`, aunque el README dice que falla siempre.
- **Escenario de explotación:** Una ruta arma la lista desde configuración, `requirePermission(...lista)`, y queda vacía por un error → la ruta se abre a todos los usuarios autenticados.
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor)
- **Corrección propuesta:**
  1. Lanzar un error al construir el middleware si no hay permisos o alguno no es un texto no vacío.
  2. Aplicar lo mismo a `requireRole`, admitiendo roles numéricos.
  3. Sin `rbac`, lanzar un error de configuración o alinear el README.
- **Criterio de cierre:** Tests: `requirePermission()`, `requirePermission("")` y `requirePermission(undefined)` lanzan error al definir la ruta.

<a id="sso-030"></a>

### SSO-030 — El límite por IP trata cada dirección IPv6 como un cliente distinto

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/rateLimit.js:60-69`, `express-greenborn-sso-back/src/rateLimit.js:255-260`
- **Descripción:** La clave usa la dirección IPv6 completa. Un cliente doméstico suele disponer de un bloque /64 entero.
- **Escenario de explotación:** El atacante cambia de dirección dentro de su /64 en cada intento → evita el límite de 3 por IP y prueba muchas cuentas. El límite por cuenta sigue vigente. También puede llenar el almacén de 10 000 entradas y expulsar bloqueos.
- **Verificación:** confirmado leyendo código
- **Corrección propuesta:**
  1. Agrupar IPv6 por /64, configurable.
  2. Normalizar las formas equivalentes de una misma dirección.
  3. No expulsar primero las entradas con bloqueo vigente.
- **Criterio de cierre:** Test: dos direcciones del mismo /64 comparten contador; de otro /64, no.

<a id="sso-031"></a>

### SSO-031 — CORS abierto por defecto en el WebSocket

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/socket.js:24`, `express-greenborn-sso-back/src/socket.js:36-39`, `express-greenborn-sso-back/demo/server.js` (`SOCKET_CORS`)
- **Descripción:** `corsOrigin` es `*` si no se configura. La autenticación usa un token explícito y no cookies, por lo que otro sitio no puede usar la sesión de la víctima por sí solo.
- **Escenario de explotación:** Cualquier página puede intentar conectarse desde el navegador de sus visitantes → consume conexiones y facilita usar un token ya robado.
- **Verificación:** confirmado leyendo código
- **Corrección propuesta:**
  1. Exigir `corsOrigin` explícito o avisar si se usa `*` en producción.
  2. Validar también `Origin` con `allowRequest`: CORS no limita el transporte WebSocket.
  3. Cambiar los ejemplos.
- **Criterio de cierre:** Test: un origen no permitido es rechazado por polling y por WebSocket; el aviso aparece si no se configura.

<a id="sso-032"></a>

### SSO-032 — Las preferencias no tienen límite de cantidad ni de tamaño

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/preferences.js:53-68`, `express-greenborn-sso-back/src/router.js:272-286`
- **Descripción:** Solo se limita el largo de la clave. No hay tope de claves por usuario ni de tamaño de valor más allá del que aplique `express.json`.
- **Escenario de explotación:** Un usuario autenticado crea claves en un bucle → la base crece sin límite y `GET /preferencias` devuelve cada vez más datos.
- **Verificación:** confirmado leyendo código
- **Corrección propuesta:**
  1. Opciones `maxClaves` (por ejemplo 200) y `maxBytesValor` (por ejemplo 16 KB).
  2. Responder 413 o 409 al superarlas.
  3. Usar `onConflict().merge()` para evitar carreras al insertar.
- **Criterio de cierre:** Tests en el límite y por encima de él; actualizar una clave existente sigue funcionando al llegar al tope.

<a id="sso-033"></a>

### SSO-033 — El registro de actividad se puede evitar o alterar

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/activityLog.js:52`, `express-greenborn-sso-back/src/activityLog.js:86-101`
- **Descripción:** `endpoint` admite 512 caracteres y se inserta sin recortar; si la base rechaza textos largos, el registro falla y la petición continúa. Además, los parámetros de la URL pisan los del body con el mismo nombre.
- **Escenario de explotación:** Un usuario agrega un parámetro muy largo a la URL → su acción no queda registrada. O envía `?id=7` junto a un body con `id: 5` → el registro muestra 7.
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor) para el reemplazo de valores; el fallo por largo se dedujo del esquema y requiere prueba en MySQL estricto o PostgreSQL
- **Corrección propuesta:**
  1. Recortar `endpoint` a 512 caracteres.
  2. Guardar `{ body, query }` por separado, tras el enmascarado de SSO-003.
- **Criterio de cierre:** Tests: una URL de 2000 caracteres queda registrada; body y query con la misma clave conservan ambos valores.

<a id="sso-034"></a>

### SSO-034 — El token temporal y el `unique_id` quedan en URLs, historial y registros

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** express-greenborn-sso-back, vue-greenborn-sso-front, angular-greenborn-sso-front
- **Ubicación:** `vue-greenborn-sso-front/src/components/SsoCallback.vue:43-69`, `angular-greenborn-sso-front/src/components/sso-callback/sso-callback.component.ts:36-67`, `express-greenborn-sso-back/src/ssoClient.js:12`, `express-greenborn-sso-back/src/loginAlerts.js:78-85`, `express-greenborn-sso-back/src/middleware.js:28-35`
- **Descripción:** El callback recibe el token en la URL y navega con `push`, por lo que la dirección queda en el historial. El `unique_id` viaja como parámetro en cada petición y aparece en los registros de proxies. Las alertas al SGI también lo envían, como usuario intentado y dentro de `endpoint`.
- **Escenario de explotación:** Alguien con acceso al historial o a los registros obtiene esos valores → el `unique_id` le facilita el ataque de SSO-013. El token temporal solo sirve si el SSO permite reutilizarlo.
- **Verificación:** confirmado leyendo código; la vigencia y reutilización del token temporal requieren prueba
- **Corrección propuesta:**
  1. Limpiar la URL con `history.replaceState` antes del canje y navegar con `replace`/`replaceUrl`.
  2. Aceptar `unique_id` en una cabecera, con la query como compatibilidad.
  3. Enviar al SGI un hash y el `endpoint` sin query.
- **Criterio de cierre:** Tests: tras el callback la URL y el historial no contienen `token`; el back acepta la cabecera; la alerta no incluye `unique_id` en claro.

<a id="sso-035"></a>

### SSO-035 — Errores silenciados en contra de la convención del proyecto

- **Estado:** [ ] pendiente
- **Severidad:** baja
- **Paquete:** express-greenborn-sso-back, vue-greenborn-sso-front, angular-greenborn-sso-front
- **Ubicación:** `express-greenborn-sso-back/src/utils.js:13`, `express-greenborn-sso-back/src/rateLimit.js:273`, `vue-greenborn-sso-front/src/core/ssoClient.js:163-166`, `vue-greenborn-sso-front/src/core/keys.js:45`, `vue-greenborn-sso-front/src/core/keys.js:57`, `vue-greenborn-sso-front/src/core/socketClient.js:59`, `vue-greenborn-sso-front/src/core/socketClient.js:111`, `vue-greenborn-sso-front/src/composables/useAutoUpdatePwa.js:98`, `vue-greenborn-sso-front/src/composables/useAutoUpdatePwa.js:147`, `angular-greenborn-sso-front/src/services/sso-auth.service.ts:168-172`, `angular-greenborn-sso-front/src/core/keys.ts:14`, `angular-greenborn-sso-front/src/core/keys.ts:26`
- **Descripción:** Hay `catch` que no registran el error. Con impacto en seguridad: fallos de `onBlocked` (se pierde el aviso de fuerza bruta), un `SSO_ROLE_MAP` inválido y `verifySession`, que borra la sesión sin dejar rastro, incluso por un corte de red.
- **Escenario de explotación:** El callback que avisa de bloqueos falla siempre → nadie se entera y un ataque de fuerza bruta pasa inadvertido.
- **Verificación:** confirmado leyendo código
- **Corrección propuesta:**
  1. Registrar cada error con `console.log`/`console.error` o el logger inyectado, sin incluir tokens.
  2. En `verifySession`, distinguir una falla de red de un rechazo y no borrar la sesión en la primera.
- **Criterio de cierre:** No quedan `catch` sin registro en `src/` de los tres paquetes. Tests: `onBlocked` que lanza queda registrado; un corte de red no borra la sesión.

<a id="sso-036"></a>

### SSO-036 — Cabeceras de seguridad: documentación y opciones que no coinciden con el código

- **Estado:** [ ] pendiente
- **Severidad:** informativa
- **Paquete:** express-greenborn-sso-back
- **Ubicación:** `express-greenborn-sso-back/src/security.js:12-14`, `express-greenborn-sso-back/src/security.js:17-69`, `express-greenborn-sso-back/README.md:700`, `express-greenborn-sso-back/demo/server.js`
- **Descripción:** El README anuncia `Permissions-Policy`, que Helmet no envía. Las opciones `enable*: false` no desactivan nada: al omitir la clave, Helmet aplica su valor por defecto. HSTS incluye `includeSubDomains` y `preload` de fábrica, lo que puede afectar a subdominios sin HTTPS. El middleware no se monta solo y la demo no lo usa.
- **Escenario de explotación:** Un equipo confía en una restricción de cámara o ubicación que no existe → la app queda sin esa protección. No es explotable por sí solo.
- **Verificación:** confirmado leyendo código y ejecutando la función en memoria (sin servidor): con `enableCsp: false` se siguió enviando CSP y no apareció `Permissions-Policy`
- **Corrección propuesta:**
  1. Enviar `Permissions-Policy` o quitarla del README.
  2. Pasar `false` explícito a Helmet cuando la opción sea `false`.
  3. Dejar `preload` desactivado por defecto.
  4. Montar el middleware en la demo y en el ejemplo básico.
- **Criterio de cierre:** Test que compara las cabeceras con cada opción en `true` y `false`; README coincidente.

## Controles verificados sin hallazgos

- **Inyección SQL:** las consultas del back usan parámetros de Knex. Los fragmentos `whereRaw` solo interpolan nombres de columna de la configuración. En el CRUD, los campos, órdenes y operadores se validan contra listas permitidas.
- **Registro (`POST /register`):** exige un token SSO válido; el email y el id salen del SSO y el rol del body se ignora.
- **Preferencias:** el usuario sale siempre de `req.user`; no se encontró acceso a datos de otro usuario.
- **Tokens locales:** se generan con `randomBytes(32)`, uno nuevo por login, y el logout los desactiva.
- **Vencimiento en SQLite:** se rechazan fechas guardadas como texto.
- **Login:** mismo mensaje para usuario inexistente y contraseña incorrecta; la suspensión solo se informa con credenciales válidas; la reserva de intentos frena ráfagas paralelas.
- **Socket:** el handshake exige un token de tipo texto, aplica el límite de intentos y vuelve a comprobar la suspensión.
- **Caché:** exige que coincida el `unique_id`, y un `unique_id` ajeno no borra la sesión del dueño.
- **CSRF:** los paquetes SSO usan la cabecera `Authorization` y no cookies, por lo que el CSRF clásico no aplica. El caso del callback está en SSO-013.
- **Administración de usuarios:** `deleteUser`, `updateUser`, `suspendUser` y `reactivateUser` exigen un administrador y fallan si no se configuró cómo comprobarlo.
- **XSS:** no hay `v-html`, `innerHTML` ni `bypassSecurityTrust*` en el código de los fronts SSO.
- **Redirección tras el login:** el destino se toma de la propia app y se abre con el router; no se encontró una redirección abierta en los fronts.
- **Errores HTTP:** las rutas del back responden mensajes genéricos, sin trazas. La excepción de los sockets está en SSO-009.
- **Secretos:** la búsqueda por patrones solo encontró coincidencias en archivos de test. La demo trae credenciales de base de ejemplo para uso local.
- **Google OAuth:** `state` aleatorio, de un solo uso, con vencimiento y ligado a una cookie `HttpOnly`; tokens cifrados con AES-256-GCM.
- **Perfil:** la salida pública y los campos editables usan listas permitidas.
- **Publicación del back:** el workflow usa OIDC, sin tokens guardados, y ejecuta los tests.
