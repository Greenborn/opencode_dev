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
| `mostrar_alerta(texto, opciones?)` | Alerta con botón "Aceptar". `texto` se muestra como texto plano. `opciones`: tipo (string) o `{ tipo, titulo, html }`. Ver [Tipos de alerta](#tipos-de-alerta). |
| `mostrar_confirm(params)` | Confirmación Sí/No. `params`: `{ title, text, confirmar_accion, no_confirma_accion?, severity_confirmar?, html? }`. |
| `minimizar(cod)` | Minimiza el modal `cod`: pasa a la barra inferior (aparece al acercar el puntero al borde inferior). Desde 1.8.2 el componente conserva su estado mientras está minimizado. |
| `restaurar(cod)` | Restaura el modal minimizado `cod` y lo trae al frente. |
| `actualizar_posicion(cod, x, y)` | Fija el desplazamiento en píxeles del modal `cod` respecto de su posición centrada (lo usa el arrastre). |
| `inic_modals()` | Sin efecto: la pila se inicializa al importar el módulo. Se mantiene por compatibilidad. |
| `traer_al_frente(cod)` | Trae el modal `cod` al frente de la pila (lo usan los clics sobre overlays/headers). |
| `set_z_index_base(valor)` | Establece la base de z-index de la pila en caliente (default `10000`). |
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

Desde 1.8.2, las alertas y confirmaciones pueden apilarse: abrir una con otra ya visible no reemplaza a la anterior. Tampoco se modifican los objetos recibidos (`params` de `mostrar_confirm`).

Desde 1.8.2, cerrar una confirmación sin responder equivale a "No": la X del encabezado o `ocultar_modal(cod)` ejecutan `no_confirma_accion`. En cambio, `ocultar_modal()` sin código (cierre global, p. ej. al cambiar de ruta) no ejecuta ningún callback.

Un tipo no reconocido se trata como `info`. El diálogo recibe las clases `gmm-alerta gmm-alerta-<tipo>`; el color se puede cambiar redefiniendo la variable `--gmm-alerta-color`.

### Texto plano y HTML

Desde 2.0.0 el texto de alertas y confirmaciones se muestra como texto plano, respetando los saltos de línea. Para interpretar HTML hay que pedirlo con `html: true`, y escapar todo dato variable que se interpole. `texto_plano: true` se sigue aceptando y tiene prioridad sobre `html`.

```js
mostrar_alerta(error.message, { tipo: 'error' })
mostrar_confirm({
  title: 'Atención',
  text: 'Se eliminará <b>todo</b>.',
  html: true,
  confirmar_accion: () => borrar(),
})
```

#### Qué se permite con `html: true`

El HTML se sanitiza con [DOMPurify](https://github.com/cure53/DOMPurify) y listas de permitidos. Lo que no figura acá se elimina.

- **Etiquetas:** `p`, `br`, `hr`, `div`, `span`, `strong`, `em`, `b`, `i`, `u`, `s`, `small`, `code`, `pre`, `blockquote`, `ul`, `ol`, `li`, `h1` a `h6`, `a`, `img`, `table`, `thead`, `tbody`, `tr`, `th`, `td`.
- **Atributos:** `class`, `id` (se le antepone `user-content-`, así que un enlace `#ancla` debe usar el nombre con prefijo), `title`, `alt`, `colspan`, `rowspan`, `style`, `href` (en `a`) y `src` (en `img`).
- **Enlaces:** `http`, `https`, `mailto`, `tel`, rutas que empiezan con `/` y anclas `#`. Los `http(s)` se abren en otra pestaña con `rel="noopener noreferrer"`.
- **Imágenes:** `https` o `data:image/png|jpeg|gif|webp` en base64. Una imagen remota le revela al servidor que la aloja la IP de quien abre el modal.
- **Estilos inline:** color y color de fondo, fuente y texto, `margin`, `padding`, `border`, ancho y alto, y `display` (`block`, `inline`, `inline-block`, `flex`, `inline-flex`, `list-item`, `table`, `table-row`, `table-cell`, `none`). Las únicas funciones admitidas son `rgb()`, `rgba()`, `hsl()`, `hsla()` y `calc()`. Un `style` con `\\`, comentarios o `@` se descarta completo.

No se permiten scripts, atributos `on*`, esquemas `javascript:`, `vbscript:` o `data:` (salvo las imágenes indicadas), `iframe`, `object`, `embed`, formularios y controles, `link`, `meta`, `base`, `svg`, `math`, `template`, `noscript`, atributos `data-*` ni comentarios.

Tampoco se permite `<style>`: sus reglas afectan a toda la página, no solo al modal, y podrían ocultar o suplantar la interfaz o cargar recursos externos. Usá `style` o clases definidas en tu aplicación. El contenedor usa `contain: layout paint` para que ni siquiera una clase de la aplicación (por ejemplo `position: fixed`) saque contenido fuera del cuerpo del modal.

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

El objeto recibido no se modifica (desde 1.8.2), así que se puede reutilizar entre llamadas. Lo mismo vale para `parametros`.

| Opción | Tipo | Descripción |
|--------|------|-------------|
| `size` | `string` | Escala de ancho: `sm` (480px), `md` (720px), `lg` (1100px), `full`. Default: auto. |
| `styles.width` / `styles.height` | `string` | Escape hatch inline; gana a `size`. |
| `cssClass` | `string` | Clase extra para el diálogo. |
| `closable` | `boolean` | Si `false`, oculta el botón de cerrar (X) del header; el modal se cierra con `ocultar_modal()` (default `true`). |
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

La pila de modales se monta en `Teleport to="body"` y usa una **base de z-index alta** para sobreponerse al resto de la interfaz (navbar, sidebar, dropdowns, toasts, etc.):

- La base por defecto es `Z_INDEX_BASE = 10000`, por encima de Bootstrap (`1050`) y PrimeVue (`1100`). Es el z-index del contenedor de la pila y el que compite con el resto de la página.
- Dentro del contenedor, cada capa suma `Z_INDEX_STEP = 100`: `base + (posición + 1) * 100` (10100 la primera, 10200 la segunda, hasta 12000 con 20 niveles).

Si tu aplicación necesita una base distinta, ajústala en caliente desde cualquier componente sin tocar la librería:

```js
import { useModal } from '@greenborn/vue-greenborn-modal-manager'

const { set_z_index_base } = useModal()
set_z_index_base(20000) // todos los modales se re-apilan al instante
```

> Con la base por defecto, un elemento con `z-index: 9999` queda por debajo de los modales. Si algo de tu app usa `10000` o más y tapa los modales, sube la base con `set_z_index_base()` o baja el z-index de ese elemento.

## Estilos propios

La hoja `style.css` define todo el tema (overlay, panel, header/body/footer, botones y escala de anchos) y replica las severidades de PrimeVue con las clases `gmm-btn-*`:

- `gmm-btn-primary`, `gmm-btn-secondary`, `gmm-btn-success`, `gmm-btn-danger`, `gmm-btn-warn`.

Puedes sobreescribirlas en tu proyecto apuntando a las mismas clases.

## Desarrollo

```bash
npm install
npm run dev      # demo en http://localhost:5175
npm test         # suite con Vitest y jsdom
npm run build    # compila lib (ESM + UMD)
```

## Licencia

MIT