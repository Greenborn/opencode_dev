# Plan de correcciones: bots de Telegram

Auditoría del 2026-12-26. Cada tarea la resuelve un subagente. Estado: **sin empezar**.

## Contexto común (va en el prompt de cada subagente)
- Raíz: `/media/debian/Datos_EX4/Trabajo/Greenborn/test_desarrollo_agentes/opencode_dev/greenborn_1`. B = `express-greenborn-telegram` (0.1.0), F = `vue-greenborn-telegram` (0.2.0). Líneas referidas al código de la fecha de auditoría.
- JavaScript puro. Sin `||` como fallback de parámetros requeridos ni `catch` sin log. El token nunca aparece en logs, errores ni respuestas. Modales solo con `vue-greenborn-modal-manager`. Demos en el puerto 5175.
- No matar ni levantar procesos ajenos. No leer `.env`. No hacer commits ni publicar (lo hacen Z1–Z2).
- Cada tarea toca solo sus archivos. No cambia versiones, PAQUETES, AGENTS, PROYECTOS ni PUBLICACION (tarea Z1). El README propio del paquete se actualiza en Z1 a partir de las notas que entregue cada subagente.
- Estado base: B 13/13 tests; F 5/5. Cada tarea agrega sus tests y deja todo en verde (`npm test`; `npm run build` si toca el paquete).
- Consumidor: SGI (`/media/debian/Datos_EX4/Trabajo/Greenborn/sistema-gestion-interno`). Usa el servicio y `GbTelegramAsistente`; no monta el router ni `GbTelegramBots`.
- Cambios retrocompatibles salvo lo indicado en las decisiones.

## Decisiones pendientes del usuario
| Id | Pregunta | Recomendado | Afecta |
|---|---|---|---|
| D1 | Al cambiar `api_base`, ¿exigir reingresar el token o usar una lista de hosts permitidos? | Exigir el token (sin configuración nueva) | T1 |
| D2 | ¿Un bot inactivo debe enviar con `enviar()`? | No: devolver `false` y loguear (cambia el comportamiento) | T2 |
| D3 | ¿Cómo se autentica el panel? | Prop `fetchImpl` en `GbTelegramBots`; el proyecto inyecta su fetch con Bearer y `unique_id` | T4 |
| D4 | ¿Agregar rutas por `:id` para verificar y buscar chats con el token guardado? | Sí | T7 |
| D5 | ¿Autorizás modificar SGI? | Sí, después de publicar | C1 |

## Orden de ejecución
Las tareas de una misma ola no comparten archivos.

| Ola | Tareas en paralelo | Condición |
|---|---|---|
| 1 | T1, T4, T8 | D1, D3 |
| 2 | T2, T5, T6 | T2 y T6 después de T1 y T4; D2 |
| 3 | T3 | después de T2 |
| 4 | T7 | después de T3, T5 y T6; D4 |
| Cierre | Z1 → Z2 | todas las T |
| Consumidor | C1 | Z2 y D5 |

## Tareas del back (B)

### T1 (CRÍTICA) Fuga del token al cambiar `api_base`
- Evidencia: `src/bots.js:179-183` conserva el token al cambiar `api_base`; `src/api.js:75` lo envía en la URL al host nuevo. Quien tenga `telegram.editar` puede capturarlo.
- Cambio: según D1. Si la `api_base` normalizada difiere de la guardada y no llega `bot_token`, lanzar `ErrorValidacionBot`.
- Archivos: `src/bots.js`, `test/basic.test.js`.
- Aceptación: cambiar solo `api_base` da error; con la misma base (también con barra final) sigue funcionando; con token nuevo se permite.

### T2 (ALTA) Errores y logs
- Evidencia: a) `src/router.js:67` loguea `error.message`, que en Knex incluye el SQL con el token (reproducido en memoria). b) `src/bots.js:280-282` devuelve errores internos en `probarEnvio` y `router.js:113` los responde como 400. c) `src/bots.js:222-224` `enviar` puede lanzar si falla la base y devuelve `false` sin log si el bot no existe; envía aunque esté inactivo.
- Cambio: en errores de base loguear solo `error.code` y un mensaje fijo (o redactar el token); `probarEnvio` responde un mensaje genérico y el router 500 para fallos internos, 400 para motivos de negocio; `enviar` nunca lanza y siempre loguea; inactivo según D2.
- Archivos: `src/bots.js`, `src/router.js`, tests.
- Aceptación: con un knex que falla en `insert`, `update` y `select`, el token ficticio no aparece en logs ni respuestas; `enviar` resuelve `false`.

### T3 (MEDIA) Validación de datos y reintentos
- Evidencia: a) `src/bots.js:104,150,184` usan `!!`: `"false"` se guarda como `true` (reproducido). b) no se valida el largo de `nombre` (100) ni el formato de `chat_ids`. c) `src/api.js:124-125` acepta cualquier `retry_after`.
- Cambio: exigir boolean en `activo` y `camposExtra`; validar largo y formato (contrastar con `src/migracion.js` y `src/texto.js`); tope de espera configurable (propuesto: 30 s) y, si se supera, fallar sin esperar.
- Archivos: `src/bots.js`, `src/api.js`, `src/texto.js`, tests.
- Aceptación: un test por regla; no se invalidan `chat_ids` legítimos (negativos y `@canal`).

## Tareas del front (F)

### T4 (CRÍTICA) Autenticación y mensajes de error
- Evidencia: a) `src/cliente.js:24` solo manda cookies; `express-greenborn-sso-back` exige `Authorization: Bearer` y `?unique_id=` (`utils.js`, `getBearerToken`; `middleware.js`, `handleSsoToken`). Con el montaje documentado, 401 en todo. b) `cliente.js:43` ignora `json.message`, que es lo que responde el SSO.
- Cambio: según D3, exponer la inyección en `GbTelegramBots` y pasarla al cliente; ver `withUniqueId` en `vue-greenborn-sso-front/src/core/ssoClient.js`. Mensaje: `json.error` y, si falta, `json.message`, con condicionales explícitos.
- Archivos: `src/cliente.js`, `src/GbTelegramBots.vue`, `src/index.js`, `test/`.
- Aceptación: test con un fetch inyectado que verifica cabecera y `unique_id`; test con la forma `{ success:false, message }`.
- Notas para Z1: ejemplo de montaje en los dos README.

### T5 (ALTA) Inyección de HTML y texto de otro proyecto
- Evidencia: `src/GbTelegramBots.vue:104,129,132,148` interpolan `bot.nombre` y `error.message` en alertas que usan `v-html`; `:138` hace lo mismo en la confirmación y además menciona "totems".
- Cambio: `texto_plano: true` en las alertas; verificar en `vue-greenborn-modal-manager` cómo evitar HTML en `mostrar_confirm` (si no hay opción, escapar; no modificar ese paquete). Texto genérico.
- Archivos: `src/GbTelegramBots.vue`, `test/`.
- Aceptación: un nombre `<img src=x onerror=...>` se ve como texto en prueba, edición y borrado (incluye el título del modal de edición, `:124`).

### T6 (MEDIA) Formulario y asistente
- Evidencia: a) `src/GbTelegramBotForm.vue:9,26,36` muestran asistente, Verificar y Buscar chats sin el permiso `verificar`. b) `GbTelegramAsistente.vue:112` al cambiar el token no limpia `chats`, `elegidos` ni `chatIds`. c) `mostrar_alerta` sin usar (`GbTelegramBotForm.vue:104`).
- Cambio: pasar `puede` al formulario desde `parametrosFormulario` y ocultar esas acciones; limpiar el estado; quitar el código sin uso.
- Archivos: `src/GbTelegramBotForm.vue`, `src/GbTelegramAsistente.vue`, `src/GbTelegramBots.vue` (solo `parametrosFormulario`; coordinar con T5, ejecutar después si hay conflicto).
- Aceptación: sin `verificar` no aparecen los botones y el alta manual funciona. El uso de `GbTelegramAsistente` por SGI no cambia.
- Notas para Z1: documentar `verificar` en los props; el README dice que los errores salen como alertas y se muestran en línea.

### T7 (MEDIA) Verificar y buscar chats con el token guardado
- Evidencia: `GbTelegramBotForm.vue:26,36`: en edición no se puede sin reingresar el token.
- Cambio: según D4, `POST /bots/:id/verify` y `/bots/:id/chats` (permiso `verificar`), usando siempre el token **y la `api_base` guardados**, sin aceptar overrides del cuerpo (si no, reabre T1). El front usa esas rutas cuando el token está vacío.
- Archivos: B `src/router.js`, `src/bots.js`; F `src/cliente.js`, `src/GbTelegramBotForm.vue`; tests de ambos.
- Aceptación: 404 si el bot no existe; 403 sin permiso; un `api_base` en el cuerpo se ignora. Sumar tests HTTP de `PUT`, `/verify`, `/chats` y `/bots/:id/test`, hoy sin cobertura.

### T8 (BAJA) Demo del front
- Evidencia: `package.json` tiene `npm run dev` pero no hay `index.html`.
- Cambio: demo en el puerto 5175 con `fetchImpl` simulado (sin token ni red real). No debe entrar en `dist` ni en `files`.
- Archivos: `vue-greenborn-telegram/demo/`, `index.html`, `vite.config.js`.
- Aceptación: `npm run build` produce el mismo paquete; la demo levanta en 5175. Si el puerto está ocupado, avisar; no matar nada.

## Cierre

### Z1 Publicación, documentación y versiones
- Crear `publish-express-greenborn-telegram.yml`, `publish-vue-greenborn-telegram.yml` (en `.github/workflows/`, tags `<paquete>-v<versión>`, OIDC, sin tokens) y `publicar.sh` en cada paquete; agregar `repository.directory` a los dos `package.json`.
- Versiones: B 0.2.0 y F 0.3.0.
- READMEs: notas de T1–T7; en B (`README.md:84` y `:93`) agregar `express.json()` al ejemplo y corregir qué se compara sin `rbac`; en F, importar el `style.css` del gestor de modales.
- Actualizar `PAQUETES.md`, `AGENTS.md`, `docs/PUBLICACION.md` (`node scripts/publicaciones.mjs doc`) y `PROYECTOS_PAQUETES_GREENBORN.md`.
- Aceptación: tests y build en verde; `publicar.sh --dry-run` correcto.

### Z2 Publicar (agente principal, con el usuario)
- El usuario configura el trusted publisher de ambos paquetes en npmjs.com (owner `Greenborn`, repo `opencode_dev`).
- Con autorización: commit, push y tags. Verificar con `npm view`.
- Preguntar si se actualizan los consumidores (regla del monorepo).

## Consumidor

### C1 SGI (requiere D5)
- a) `sgi-backend/src/controllers/telegramBotsController.js:120-123` cambia `usuario_id` antes de `actualizar`: usar transacción o reordenar. b) `sgi-frontend/src/views/NotificacionesView.vue:215`: nombre sin escapar en la confirmación. c) Subir `vue-greenborn-modal-manager` a `^1.8.0`. d) Subir B y F. Revisar el efecto de T1 (cambio de `api_base`), D2 (bots inactivos) y T3 (boolean estricto) sobre su formulario y sus envíos. e) Confirmar con el usuario si unificar `telegram.ver`/`telegram.editar` con `listar`/`verificar`.

## Sin confirmar (no tienen tarea)
Investigar antes de decidir:
- PostgreSQL: `bots.js:155` inserta sin `returning`; `crear` probablemente falle después de insertar.
- `GbTelegramBots.vue:89-95` evalúa `puede('listar')` solo al montar.
- `/verify` y `/chats` aceptan cualquier host `http(s)` (SSRF, protegido por permiso).
- Un timeout en `sendMessage` se reintenta y puede duplicar mensajes.
