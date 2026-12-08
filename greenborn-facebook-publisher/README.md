# @greenborn/greenborn-facebook-publisher

Publicación automática en páginas de Facebook usando la **Graph API oficial de Meta**. Permite publicar texto, enlaces, fotos (desde URL o archivo), programar publicaciones y borrarlas.

No automatiza el navegador ni usa credenciales de usuario: sólo llama a `https://graph.facebook.com` con un **Page Access Token**.

Sin dependencias de runtime (usa `fetch` nativo, Node >= 18).

## Requisitos en Meta

1. Crear una app en [developers.facebook.com](https://developers.facebook.com) y agregar el producto Facebook Login / Página.
2. Obtener un **Page Access Token** de la página con los permisos `pages_manage_posts` y `pages_read_engagement` (para publicar y leer). Para producción, el token debe pasar App Review si la app no es propia del administrador de la página.
3. Preferir un token de larga duración (o uno de sistema) y guardarlo cifrado o en variables de entorno, nunca en el repositorio.

## Uso

```js
import { createFacebookPublisher, FacebookApiError } from '@greenborn/greenborn-facebook-publisher';

const fb = createFacebookPublisher({
  pageId: process.env.FB_PAGE_ID,
  accessToken: process.env.FB_PAGE_TOKEN,
  // apiVersion: 'v21.0',   // opcional
});

// Texto + enlace
await fb.publishPost({ message: 'Nuevo artículo', link: 'https://ejemplo.com/nota' });

// Programada (entre 10 minutos y 75 días en el futuro)
await fb.publishPost({ message: 'Mañana', scheduledAt: new Date(Date.now() + 86400000) });

// Foto desde URL pública
await fb.publishPhotoFromUrl({ url: 'https://ejemplo.com/foto.jpg', caption: 'Foto del día' });

// Foto subida desde archivo / Buffer
await fb.publishPhotoFile({ file: buffer, filename: 'foto.jpg', caption: 'Subida' });

// Borrar y leer
await fb.deletePost('PAGEID_POSTID');
await fb.getPost('PAGEID_POSTID');
```

Los errores de Meta llegan como `FacebookApiError` con `status`, `code`, `subcode`, `type` y `body` (respuesta original). Todos los errores se registran en el `logger` (por defecto `console`).

## Opciones

| Opción | Requerida | Descripción |
|---|---|---|
| `pageId` | sí | ID de la página. |
| `accessToken` | sí | Page Access Token. |
| `apiVersion` | no | Versión de la Graph API (`v21.0` por defecto). |
| `fetch` | no | `fetch` alternativo (tests, proxies). |
| `logger` | no | Objeto con `info` y `error`. |

## Limitaciones

- Sólo páginas (no perfiles personales, que Meta no permite publicar por API).
- Sin reintentos automáticos ni cola: el consumidor decide cómo manejar límites de tasa (`code` 4, 17, 32, 613).
- Sin videos ni carruseles en esta versión.
- Las publicaciones y fotos de páginas requieren que la app tenga los permisos aprobados por Meta.

## Tests

```bash
npm test
```
