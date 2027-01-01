# @greenborn/vue-greenborn-remote-terminal

Terminal remota **xterm.js** transport-agnostic para **Vue 3**, extraída de la vista de desarrollo del SGI. Render completo de terminal (colores ANSI, cursor parpadeante, scrollback, redimensionado con `FitAddon`, pantalla completa, menú contextual copiar, toolbar) sin atarse a ningún transporte.

El **transporte lo implementa el consumidor**: el componente solo emite eventos (`input`, `resize`, `close`) y expone métodos (`write`, `writeHistory`, `writeExit`, etc.) para recibir el streaming. Se conecta igual a un WebSocket directo que a pseudoendpoints socket.io.

## Instalación

```bash
npm install @greenborn/vue-greenborn-remote-terminal @xterm/xterm @xterm/addon-fit
```

## Uso básico

```vue
<template>
  <RemoteTerminal
    ref="term"
    :terminal-id="terminalId"
    :title="`Terminal — ${titulo}`"
    @input="onInput"
    @resize="onResize"
    @close="onClose"
  />
</template>

<script>
import { RemoteTerminal } from '@greenborn/vue-greenborn-remote-terminal'
import '@greenborn/vue-greenborn-remote-terminal/style.css'

export default {
  components: { RemoteTerminal },
  methods: {
    onInput(data) {
      // Todo lo que deba llegar al proceso (teclas, pegado, botones) sale por aquí
      transport.sendInput(data)
    },
    onResize({ cols, rows }) {
      transport.resize(cols, rows)
    },
    onClose() {
      transport.close()
    },
    onStreamData(data) {
      // Recibe el streaming y lo pinta en la terminal
      this.$refs.term.write(data)
    },
    onHistory(data) {
      // Historial previo (p. ej. al reconectar): no genera respuestas por @input
      this.$refs.term.writeHistory(data)
    },
  },
}
</script>
```

## Flujo de datos

`@input` → socket → proceso, y socket → `write()` → terminal. El componente no hace eco local: lo que se escribe en la terminal aparece cuando el proceso lo devuelve y el consumidor lo pasa a `write()`. El consumidor escucha `@input` y `@resize` y los reenvía; no necesita leer el teclado por su cuenta.

## API

### Props

| Prop | Tipo | Default | Descripción |
|---|---|---|---|
| `title` | `String` | `'terminal'` | Texto de la barra superior. |
| `terminalId` | `String` | `null` | Id de la terminal. Al setearse enfoca y reajusta. Al cambiar de un id a otro reinicia la terminal y vuelve a emitir `resize`; el contenido nuevo hay que escribirlo después de `nextTick` (o al llegar una respuesta asíncrona), porque lo escrito en el mismo tick del cambio se borra. |
| `fontSize` | `Number` | `13` | Tamaño de fuente. Reactiva (reajusta columnas/filas). |
| `convertEol` | `Boolean` | `true` | Trata `\n` como `\r\n` (opción `convertEol` de xterm). Reactiva. |

### Emits

| Evento | Payload | Descripción |
|---|---|---|
| `input` | `data: string` | Entrada para el proceso: teclas y respuestas de xterm (`onData`), pegado, botones de la barra, `sendInput()` y scroll táctil con mouse activo. |
| `resize` | `{ cols, rows }` | Cambio de dimensiones. Los reajustes automáticos no repiten el mismo tamaño; `fitTerminal()` llamado explícitamente siempre emite. No se ajusta ni emite si el contenedor no tiene ancho o alto visible. |
| `close` | — | El usuario pulsó ✕ en la barra. |
| `ready` | `{ terminalId }` | El componente terminó de montar y quedó listo. |
| `exit` | — | Declarado y reservado: el componente no lo emite (no tiene transporte). Para mostrar el fin del proceso usar `writeExit(code)`. |

### Métodos expuestos (vía ref)

| Método | Descripción |
|---|---|
| `write(data)` | Escribe datos (streaming) en la terminal. Admite `String` y `Uint8Array`. |
| `writeHistory(data)` | Como `write`, para volcar historial: no emite por `input` las respuestas automáticas de xterm a las consultas que contenga. |
| `writeExit(code)` | Escribe el mensaje de proceso terminado con el código de salida. |
| `clear()` | Limpia la pantalla y el scrollback (conserva la línea del cursor). |
| `reset()` | Reinicia la terminal (contenido y modos). |
| `fitTerminal()` | Fuerza el reajuste de columnas/filas y emite `resize`. |
| `sendInput(data)` | Emite `data` como `input`. |
| `paste()` | Lee el portapapeles y lo pega respetando el bracketed paste; sale una sola vez por `input`. Si no puede leerlo, muestra un aviso en el componente. |
| `toggleFullscreen()` | Entra o sale de pantalla completa. |

### Botones

- **Barra**: ⛶ (pantalla completa) y ✕ (emite `close`) siempre visibles.
- **Barra, en pantallas angostas (menos de 768px) o en pantalla completa**: Tab, ↑, ↓ (respetan el modo aplicación, DECCKM) y Pegar.
- **Menú contextual**: Copiar la selección (funciona también sin `navigator.clipboard`).

Los botones no quitan el foco a la terminal al pulsarlos.

### Colores / tema

El tema oscuro está embebido (mismo esquema que el panel dev). No hay prop de tema: los colores de la terminal no se pueden cambiar desde fuera; por CSS solo se ajusta lo que rodea a la terminal (barra, bordes, menú).

## Móvil: scroll táctil y pantalla completa

- **Scroll táctil**: arrastrar con un dedo sobre la terminal desplaza el historial (`scrollLines`) con inercia. Un toque corto (menos de 8px de movimiento) solo da foco a la terminal. En el buffer alternativo con mouse activo (p. ej. aplicaciones de pantalla completa) el arrastre emite eventos de rueda por `input`; en los demás casos no envía datos al servidor.\n- **Límites del táctil**: solo un dedo, arrastre vertical; no hay selección de texto ni zoom táctil (`touch-action: none`), y en el buffer alternativo sin mouse activo no hay historial que desplazar.
- **Pantalla completa**: al maximizar, el componente se teletransporta a `body` (queda fuera de modales con transform/overflow), ocupa `inset: 0` con `100dvw/100dvh` (fallback `vw/vh`) y sigue `visualViewport` (barra de URL, teclado, rotación), reajustando columnas/filas. z-index 2147483000 (por encima de los modales de `vue-greenborn-modal-manager`). Al salir vuelve a su lugar original sin recrear la terminal. Efecto lateral: estilos del consumidor que apunten a `.rt-wrapper` por ancestro no aplican mientras está maximizado.

## Transporte

El componente **no** abre conexiones ni crea PTYs. Ejemplos de adaptación:

- **WebSocket directo** (PTY real): conectarse a `ws://host?terminalId=...`, reenviar `data` a `@input`, y al recibir `data`/`exit` llamar a `write()`/`writeExit()`.
- **Socket.io pseudoendpoints** (retransmisor): emitir `input`/`resize`/`close` con ack y suscribirse a eventos `data`/`exit`.

## Desarrollo de la librería

```bash
npm install
npm run dev     # demo en http://localhost:5175 (puerto fijo según convención del repo)
npm test        # tests (vitest + jsdom)
npm run build   # genera dist/ (ESM + UMD + CSS)
```

## Licencia

MIT
