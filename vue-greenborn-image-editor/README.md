# @greenborn/vue-greenborn-image-editor

Editor de imágenes para Vue 3 sobre canvas. Pensado para anotar una captura de pantalla antes de enviarla:

- **Pincel** libre.
- **Elipse** y **cuadrado** (arrastrar para dibujar).
- **Texto**: escribir en el campo de texto y hacer clic en la imagen para ubicarlo.
- **Paleta de colores** (swatches y selector libre) y **grosor** del trazo.
- Las ediciones se aplican al instante (no hay botón de aplicar).
- **Deshacer** (botón o Ctrl+Z / Cmd+Z) y **Restablecer** a la imagen original.

El componente no emite nada hacia servidores: cada edición emite la imagen editada como data URL
(`guardar`), y el consumidor decide qué hacer con ella.

## Instalación

```bash
npm install @greenborn/vue-greenborn-image-editor
```

Peer dependency: `vue` (`^3.3.0`).

## Uso

```vue
<script setup>
import { ref } from 'vue'
import { GbImageEditor } from '@greenborn/vue-greenborn-image-editor'
import '@greenborn/vue-greenborn-image-editor/style.css'

const original = ref('data:image/png;base64,...')
const editada = ref('')
</script>

<template>
  <GbImageEditor
    :src="original"
    tipo-salida="image/webp"
    @guardar="(dataUrl) => (editada = dataUrl)"
    @cancelar="..."
  />
</template>
```

| Prop | Requerida | Default | Descripción |
|---|---|---|---|
| `src` | sí | - | Imagen a editar (data URL o URL). |
| `tipoSalida` | no | `image/webp` | MIME de la data URL que devuelve `guardar`. Si el navegador no soporta el formato, devuelve PNG. |
| `calidad` | no | `0.85` | Calidad para `image/webp` / `image/jpeg` (0 a 1). |
| `paleta` | no | 8 colores | Lista de colores de los swatches. |
| `maxHistorial` | no | `15` | Pasos máximos para deshacer (cada paso guarda una copia del canvas). |

| Evento | Payload | Cuándo |
|---|---|---|
| `guardar` | data URL de la imagen editada | Después de cada edición (trazo, figura, texto, deshacer, restablecer). |
| `cancelar` | - | Al pulsar "Cerrar editor". El consumidor decide si desmonta el editor. |

Los estilos usan el prefijo `gie-`; importar `@greenborn/vue-greenborn-image-editor/style.css` una vez.

## Desarrollo

```bash
npm install
npm run dev     # demo en el puerto 5175
npm run build   # genera dist/ (lo usa prepublishOnly)
```
