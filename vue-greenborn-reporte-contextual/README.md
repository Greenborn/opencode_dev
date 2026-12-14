# @greenborn/vue-greenborn-reporte-contextual

Reporte contextual para Vue 3: permite señalar un elemento de la interfaz y registrar una nota de desarrollo en el SGI.

- `Alt` + clic derecho abre el menú "Reportar este elemento"; el clic derecho sin `Alt` conserva el menú nativo.
- Mantener la tecla `d` y hacer clic izquierdo abre el formulario directamente.
- El formulario envía las notas, los datos del elemento, la URL, el navegador y el viewport, con captura de pantalla opcional.
- La captura se puede editar antes de enviar (pincel, elipse, cuadrado, texto, paleta de colores y deshacer, con `@greenborn/vue-greenborn-image-editor`). Se envía la imagen editada.

## Instalación

```bash
npm install @greenborn/vue-greenborn-reporte-contextual
```

Peer dependency: `vue` (`^3.3.0`). Depende de `@greenborn/vue-greenborn-modal-manager` y `@greenborn/vue-greenborn-image-editor`.

## Uso

Montar una sola vez en la raíz, junto a `<ModalContainer />`:

```vue
<script setup>
import { ModalContainer } from '@greenborn/vue-greenborn-modal-manager'
import '@greenborn/vue-greenborn-modal-manager/style.css'
import { ReporteContextual } from '@greenborn/vue-greenborn-reporte-contextual'
import '@greenborn/vue-greenborn-reporte-contextual/style.css'
</script>

<template>
  <RouterView />
  <ReporteContextual api-base-url="https://sgi.ejemplo.com" slug-proyecto="mi_proyecto" version="1.0.0" />
  <ModalContainer />
</template>
```

| Prop | Requerida | Descripción |
|---|---|---|
| `apiBaseUrl` | sí | Base del backend del SGI, sin `/api`. |
| `slugProyecto` | no | Slug del proyecto registrado en el SGI. |
| `version` | no | Versión de la aplicación que se adjunta al reporte. |

Si el proyecto usa Vite, deduplicar `vue` y el gestor de modales (`resolve.dedupe`) para que los modales del reporte se muestren.

## Backend esperado

Usa los endpoints públicos `GET /api/public/notas-desarrollo/api-key` y `POST /api/public/notas-desarrollo` (header `X-Api-Key`).

También se exportan `ReporteFormModal`, `construirSelector`, `extraerTexto`, `obtenerInfoElemento` y `enviarReporte`.
