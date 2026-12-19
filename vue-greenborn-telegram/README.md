# @greenborn/vue-greenborn-telegram

Panel de administración de bots de Telegram para Vue 3. Consume las rutas de [`@greenborn/express-greenborn-telegram`](../express-greenborn-telegram).

Incluye: listado de bots, alta y edición (con verificación del token y búsqueda de `chat_id`), eliminación con confirmación y prueba de envío. Los formularios y mensajes usan `@greenborn/vue-greenborn-modal-manager`.

## Asistente de creación de bot

El formulario de alta incluye **Crear bot paso a paso** (`GbTelegramAsistente`, también exportado): abre @BotFather, explica nombre y username, verifica el token, busca los chats (tras `/start`) y vuelca token y chat IDs al formulario.

## Instalación

```bash
npm install @greenborn/vue-greenborn-telegram @greenborn/vue-greenborn-modal-manager
```

Requiere Vue 3 y `<ModalContainer />` montado una vez en `App.vue` (ver el README del gestor de modales).

## Uso

```vue
<script setup>
import { GbTelegramBots } from '@greenborn/vue-greenborn-telegram';
import { useSso } from '@greenborn/vue-greenborn-sso-front'; // o tu forma de consultar permisos

const { puede } = useSso();
const camposExtra = [
  { name: 'notificar_jugadas', label: 'Notificar jugadas', default: false },
  { name: 'notificar_ganadoras', label: 'Notificar ganadoras', default: true },
];
</script>

<template>
  <GbTelegramBots
    api-base="/api/telegram"
    :puede="(accion) => puede(`telegram.${accion}`)"
    :camposExtra="camposExtra"
    @cambio="onCambio"
  />
</template>
```

## Props

| Prop | Tipo | Requerida | Descripción |
|---|---|---|---|
| `apiBase` | `string` | sí | Prefijo del router en el backend, ej. `/api/telegram`. |
| `puede` | `(accion: string) => boolean` | sí | Acciones: `listar`, `crear`, `editar`, `eliminar`, `probar`. Las no permitidas se ocultan. |
| `camposExtra` | `Array<{ name, label, default? }>` | no | Flags propios del proyecto; deben coincidir con los del backend. |

Evento: `cambio`, emitido tras crear, editar o eliminar un bot.

## Permisos

La prop `puede` la define el proyecto. Con el SSO de Greenborn, se traduce a `telegram.<accion>` (o al recurso configurado en el backend). Ocultar un botón no reemplaza la validación: el backend rechaza cada ruta sin permiso.

## Notas

- El token nunca se muestra. En edición, dejar el campo vacío mantiene el token actual.
- Los errores se registran en consola (`console.error`) y se muestran al usuario con el sistema de alertas.
- Cliente HTTP con `credentials: 'include'`, igual que el resto de los proyectos.

## Desarrollo

```bash
npm install
npm run build
npm test
```
