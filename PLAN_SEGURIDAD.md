# Plan de mejoras de seguridad

Fecha: 2026-12-11. Origen: pasada rápida (grep dirigido) sobre los paquetes `express-*` y `vue-*` del monorepo. No es una auditoría línea por línea ni incluye pruebas dinámicas.

`npm audit --omit=dev` en la raíz da 0 vulnerabilidades, pero el `package-lock.json` raíz casi no tiene dependencias. Falta correrlo por paquete.

**Regla del monorepo (AGENTS.md):** al tocar un paquete hay que subir versión, publicar en npm y preguntar al usuario antes sobre los proyectos consumidores listados en `PROYECTOS_PAQUETES_GREENBORN.md`.

## P1 — Alto

### 1. Webhook de Mercado Pago sin verificación de firma
- Archivos: `express-greenborn-mercado-pago/src/webhook/webhookRouter.js`, `webhookController.js`, `config.js`.
- Problema: la validación de `X-Signature` quedó "pendiente" (lo dice el comentario del router). Cualquiera puede inyectar notificaciones de pago falsas. El controller las persiste y dispara `onNewWebhook`.
- Mejoras:
  - Validar el HMAC-SHA256 con el secreto del webhook usando `timingSafeEqual`. Responder 401 si falta o no coincide.
  - Consultar el pago a la API de MP antes de darlo por válido.
  - Hacer obligatorio el secreto en `config.js`, sin modo "sin firma" por defecto.
  - Menor: el controller usa `ON DUPLICATE KEY` y `NOW()` (solo MySQL). Documentarlo o hacerlo portable.

### 2. SVG permitido por defecto en la galería
- Archivos: `express-greenborn-galeria-image/src/config.js:6`, `src/galeriaRouter.js:95-99`, `src/storage/diskStorage.js`.
- Problema: `image/svg+xml` está en `allowedMimeTypes` y se sirve con `sendFile` desde el mismo origen. Un SVG con `<script>` da XSS almacenado. El filtro confía en `file.mimetype`, que declara el cliente.
- Mejoras:
  - Quitar SVG de los tipos por defecto, o sanitizarlo, o servirlo con `Content-Disposition: attachment`.
  - En `/archivos/*` enviar `Content-Security-Policy: sandbox; default-src 'none'` y `X-Content-Type-Options: nosniff`.
  - Validar magic bytes (`file-type` o `sharp.metadata()`).
  - Opción para exigir auth en `/archivos/*` (hoy son públicas por defecto, documentado).

## P2 — Medio

### 3. `v-html` con contenido sin escapar
- `vue-greenborn-modal-manager/src/components/DialogConfirm.vue:3`: `parametros.texto` va a `v-html` salvo que se pase `texto_plano`.
  - Mejora: que el texto plano sea el default y exigir un opt-in explícito `html: true`. Si se mantiene HTML, sanitizar con DOMPurify.
- `vue-table-editor/src/components/TableEditor.vue:667-684` (`formatCell`), usado en `v-html` (líneas 80, 85, 269): devuelve HTML sin escapar. La rama `color` inserta `data` crudo en `style` y en el contenido. La rama final devuelve `String(data)` sin escapar.
  - Mejora: escapar por defecto. Contrato explícito para HTML (`valueFormatters` con `{ html: true }`). Validar el color con `/^[0-9a-f]{3,8}$/i`.
- `vue-greenborn-crud/src/helpers.js:270` (`markdownAHtmlSeguro`): escapa antes de aplicar markdown, correcto. Mantener que no genere `<a>` con `javascript:`.
- `vue-greenborn-markdown-viewer`: sanitiza con DOMPurify, sin hallazgos.

### 4. OAuth de Google
- Archivo: `express-greenborn-google/src/router.js:52-56`.
- Cookie `gb_google_state` con `sameSite: 'lax'`. Confirmar `httpOnly`, `secure` en producción y expiración corta.
- `redirectUri` puede venir de `req.query`. Validarlo contra una allowlist (open redirect / robo de código). Lo mismo para `successRedirect` y `failureRedirect`.
- Verificar el cifrado de tokens: AEAD (AES-GCM) y manejo de la clave.

## P3 — Bajo / higiene

5. `vue-greenborn-sso-front/src/core/keys.js:37`: `Math.random()` y `substr` (deprecado) para el request-id. Usar `crypto.randomUUID()`.
6. `express-greenborn-google/demo/server.js:99`: `spawn('xdg-open', [url])`. Es demo y usa array de argumentos (sin inyección de shell). Asegurar que `url` venga de la config propia.
7. Rate limiting y helmet solo existen en `express-greenborn-sso-back`. Galería, webhook MP, CRUD y google no los traen. Documentar en cada README que el host debe aplicarlos, y ofrecer límites opcionales en subidas y webhooks.
8. Revisar que los `.env.example` versionados (galería, mercado-pago, reporte-contextual) no contengan valores reales.
9. `vue-greenborn-reporte-contextual`: endpoint público `/api/public/notas-desarrollo/api-key`. Revisar qué expone esa clave y su alcance.

## Revisado sin hallazgos
- `diskStorage.js` sanitiza el nombre con `[^a-zA-Z0-9._-]`: sin path traversal.
- `express-greenborn-crud`: bindings parametrizados, `??` para identificadores y `whereRaw` con `ESCAPE`. Falta confirmar que `sortField` y los filtros se validen contra una lista de columnas permitidas.
- Sin `eval`, `new Function` ni `exec` con entrada de usuario.
- Sin secretos hardcodeados.

## Pendiente de auditar
- `express-greenborn-sso-back` a fondo: sesiones, hash de contraseñas, CSRF, fijación de sesión, flujo `/register`.
- `vue-greenborn-remote-terminal` y `motor-multijugador` (WebSocket / terminal): autenticación, origen, límites.
- `express-greenborn-notificaciones`, `-perfil`, `-locales` y `-ocr` (subida de imágenes).
- `npm audit` por paquete.
- Secret scanner (gitleaks) en CI.
