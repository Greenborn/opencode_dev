# @greenborn/vue-greenborn-modal-manager

Gestor de modales genérico y autocontenido para **Vue 3**, extraído y genericizado del `ModalsManager` de la aplicación SGI. Soporta **modales anidados**, **pasaje de parámetros**, **componentes compuestos** (`body`/`header`/`footer`), alertas y confirmaciones. **Sin Pinia** (estado vía composable/singleton de módulo) y **sin dependencias de UI** (CSS propio que reemplaza Bootstrap + PrimeVue).

## Instalación

```bash
npm install @greenborn/vue-greenborn-modal-manager
```

## Uso básico

### 1. Monta el contenedor una sola vez (en la raíz de la app)

```vue
<!-- App.vue -->
<template>
  <Header />
  <RouterView />
  <ModalContainer />
</template>

<script>
import { ModalContainer } from '@greenborn/vue-greenborn-modal-manager'
import '@greenborn/vue-greenborn-modal-manager/style.css'

export default { components: { ModalContainer } }
</script>
```

### 2. Abre un modal desde cualquier componente

```js
import { useModal } from '@greenborn/vue-greenborn-modal-manager'

const { mostrar_modal, ocultar_modal, mostrar_alerta, mostrar_confirm } = useModal()

// Componente simple → se usa como body
mostrar_modal(FormImputar, 'Imputación', { modelo }, { size: 'full' })

// Componente compuesto (body + header + footer opcionales)
mostrar_modal(
  { body: formDatos, header: FormDatosHeader, footer: Botonera },
  'Título',
  { _callback_guardar: async (p) => { /* ... */ } },
  { size: 'md' }
)

// Helpers
mostrar_alerta('Operación exitosa')
mostrar_confirm({
  title: 'Atención',
  text: '¿Eliminar el registro?',
  confirmar_accion: () => borrar(),
  no_confirma_accion: () => {},
  severity_confirmar: 'danger', // 'success' | 'danger' | 'warn' | 'primary' | 'secondary'
})
```

## API

### `useModal()`

Devuelve el estado y funciones compartidos (singleton de módulo). Las funciones:

| Función | Descripción |
|---------|-------------|
| `mostrar_modal(componente, titulo, parametros?, config_modal?)` | Abre un modal y devuelve `{ code }`. `componente` puede ser un SFC simple o `{ body, header?, footer? }`. |
| `ocultar_modal(cod?)` | Cierra el modal con `cod`; si no se pasa, cierra todos. |
| `mostrar_alerta(texto, opciones?)` | Alerta con botón "Aceptar". `texto` admite HTML. `opciones`: tipo (string) o `{ tipo, titulo, texto_plano }`. Ver [Tipos de alerta](#tipos-de-alerta). |
| `mostrar_confirm(params)` | Confirmación Sí/No. `params`: `{ title, text, confirmar_accion, no_confirma_accion?, severity_confirmar?, texto_plano? }`. |
| `traer_al_frente(cod)` | Trae el modal `cod` al frente de la pila (lo usan los clics sobre overlays/headers). |
| `set_z_index_base(valor)` | Establece la base de z-index de la pila en caliente (default `2000`). |
| `z_index_base` | `Ref<number>` con la base actual de z-index (para consulta/ajuste). |
| `modals_` | `Ref` a la pila de modales (leída por `ModalContainer`). |

### Tipos de alerta

| `tipo` | Título por defecto | Color |
|--------|--------------------|-------|
| `info` (default) | Info | azul |
| `success` | Éxito | verde |
| `warning` | Advertencia | ámbar |
| `error` | Error | rojo |

```js
mostrar_alerta('Texto')                                  // info
mostrar_alerta('Registro guardado', 'success')
mostrar_alerta('No se pudo guardar', { tipo: 'error', titulo: 'Fallo al guardar' })
```

Un tipo no reconocido se trata como `info`. El diálogo recibe las clases `gmm-alerta gmm-alerta-<tipo>`; el color se puede cambiar redefiniendo la variable `--gmm-alerta-color`.

### Texto plano

Por defecto el texto de alertas y confirmaciones se interpreta como HTML. Con `texto_plano: true` (desde 1.8.1) se muestra tal cual, sin interpretar etiquetas ni entidades, y respetando los saltos de línea. Usarlo con datos de usuario o del servidor, sin escaparlos antes.

```js
mostrar_alerta(error.message, { tipo: 'error', texto_plano: true })
mostrar_confirm({
  title: 'Atención',
  text: `Se eliminará "${nombre}".\n¿Continuar?`,
  texto_plano: true,
  confirmar_accion: () => borrar(),
})
```

### `mostrar_modal` — parámetros inyectados

Al cuerpo/header/footer se les pasa `:parametros` con el objeto que definiste **más** dos claves reservadas:

- `parametros._modal_cod` — identificador para `ocultar_modal()`.
- `parametros._config_modal` — la configuración del modal.

Un canal típico para que el body exponga su función de guardar al footer:

```js
// call site
const modalState = reactive({ guardar: null })
mostrar_modal({ body, footer }, 'Título', { _modalState: modalState }, { size: 'md' })

// body: registra su handler
if (props.parametros._modalState) props.parametros._modalState.guardar = guardar

// footer: lo invoca
<button @click="parametros._modalState?.guardar?.()">Guardar</button>
```

### `config_modal`

| Opción | Tipo | Descripción |
|--------|------|-------------|
| `size` | `string` | Escala de ancho: `sm` (480px), `md` (720px), `lg` (1100px), `full`. Default: auto. |
| `styles.width` / `styles.height` | `string` | Escape hatch inline; gana a `size`. |
| `cssClass` | `string` | Clase extra para el diálogo. |
| `dismissableMask` | `boolean` | Si `true`, un clic en el overlay cierra el modal (default `false`). |
| `minimizable` | `boolean` | Si `true`, muestra el botón de minimizar en el header; el modal minimizado queda en la taskbar del contenedor (default `false`). |
| `draggable` | `boolean` | Si `false`, deshabilita el arrastre del modal por el header (default `true`). |
| `resizable` | `boolean` | Si `false`, deshabilita el redimensionado manual del modal (default `true`). |
| `id` | `number` | Slot explícito a ocupar en la pila (uso interno). |

### Redimensionado manual

Todo modal es redimensionable por defecto (salvo `resizable: false`, o los helpers `mostrar_alerta`/`mostrar_confirm`, que son de tamaño fijo). Aparecen tres zonas de agarre en los bordes del diálogo, igual que en una ventana de escritorio:

- **Borde derecho**: redimensiona sólo el ancho (`cursor: ew-resize`).
- **Borde inferior**: redimensiona sólo el alto (`cursor: ns-resize`).
- **Esquina inferior derecha**: redimensiona ancho y alto a la vez (`cursor: nwse-resize`).

El tamaño manual tiene prioridad sobre `size` y `styles.width`/`styles.height` una vez que el usuario redimensiona el modal, y se descarta automáticamente al cerrarlo (la próxima apertura vuelve al tamaño definido por `config_modal`). Está acotado a un mínimo de 280×160px y a los mismos máximos que el CSS (`95vw` / `92vh`).

## Modales anidados

Basta con llamar a `mostrar_modal()` desde el body de otro modal: la pila mantiene hasta `MAX_MODALS_LVLS = 20` slots y cada capa se apila con mayor `z-index`. Cerrar el hijo no afecta al padre.

## z-index (apilamiento)

La pila de modales se monta en `Teleport to="body"` y siempre usa una **base de z-index alta** para sobreponerse al resto de la interfaz (navbar, sidebar, dropdowns, etc.):

- La base por defecto es `Z_INDEX_BASE = 2000`, por encima de Bootstrap (`1050`) y PrimeVue (`1100`).
- Cada capa apilada suma 1 a la base: la primera usa `2000`, la segunda `2001`, y así hasta `2000 + 19`.

Si tu aplicación necesita una base distinta, ajústala en caliente desde cualquier componente sin tocar la librería:

```js
import { useModal } from '@greenborn/vue-greenborn-modal-manager'

const { set_z_index_base } = useModal()
set_z_index_base(5000) // todos los modales se re-apilan al instante
```

> Si algún elemento de tu app (p. ej. un toast o overlay de debug) usa `z-index: 9999`, súbelo en consecuencia o baja la base con `set_z_index_base()` para que los modales sigan quedando por encima.

## Estilos propios

La hoja `style.css` define todo el tema (overlay, panel, header/body/footer, botones y escala de anchos) y replica las severidades de PrimeVue con las clases `gmm-btn-*`:

- `gmm-btn-primary`, `gmm-btn-secondary`, `gmm-btn-success`, `gmm-btn-danger`, `gmm-btn-warn`.

Puedes sobreescribirlas en tu proyecto apuntando a las mismas clases.

## Desarrollo

```bash
npm install
npm run dev      # demo en http://localhost:5175
npm run build    # compila lib (ESM + UMD)
```

## Licencia

MIT