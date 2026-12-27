# @greenborn/vue-table-editor

Tabla genérica reutilizable y **autocontenida** para **Vue 3**. Lista de funcionalidades:

- Toolbar (refresh, CSV, CRUD, botones personalizados)
- Selección de columnas visibles (dropdown)
- Búsqueda global y filtro por columna
- Ordenamiento client-side y server-side
- Paginación client-side y server-side
- Scroll infinito (`IntersectionObserver`)
- Selección single / multiple + selección todo
- Columnas **redimensionables** (pointer events) y **reordenables** (drag & drop)
- Preferencias de columnas persistentes (orden, ancho, visibilidad)
- Edición inline con debounce y validación
- Grupos de columnas, `valueFormatters`, badges de color, formateo fecha/boolean/json
- Exportar a CSV
- CRUD (`api.create` / `api.edit` / `api.delete`) y acciones por fila

**Sin dependencias de UI**: no usa Bootstrap ni Bootstrap Icons. Incluye su propio CSS
autocontenido (`te-*`) y un set de iconos SVG embebido. Solo requiere `vue` como
**peer dependency**.

---

## Instalación

```bash
npm install @greenborn/vue-table-editor
```

> `vue` es peer dependency. La app consumidora debe tenerlo instalado.

## Uso

### 1. Importar y registrar el componente

```js
import { TableEditor } from '@greenborn/vue-table-editor'
import '@greenborn/vue-table-editor/style.css'

export default {
  components: { TableEditor },
}
```

Con `<script setup>`:

```js
import { TableEditor } from '@greenborn/vue-table-editor'
import '@greenborn/vue-table-editor/style.css'
```

### 2. Template

```html
<TableEditor
  ref="table"
  id="productos"
  :api="apiProductos"
  :config="tableConfig"
  @rowSelected="onRowSelected"
  @rowDoubleClick="onRowDblClick"
/>
```

### 3. API (server-side / lazy)

```js
import { BtnConfig } from '@greenborn/vue-table-editor'

export default {
  data() {
    return {
      selectedRow: null,
      apiProductos: {
        list: (params) => api.get('/productos/list', { params }).then(r => r.data),
        create: (data) => api.post('/productos', data).then(r => r.data),
        edit: (data) => api.put(`/productos/${data.id}`, data).then(r => r.data),
        delete: (data) => api.delete(`/productos/${data.id}`).then(r => r.data),
      },
    }
  },
  computed: {
    tableConfig() {
      return {
        lazy: true,
        selectionMode: 'single',
        elementName: { singular: 'Producto', gender: 'M' },
        // Los botones Nuevo, Editar y Borrar aparecen solos porque `api` define
        // create, edit y delete: no hay que repetirlos en `buttons.toolbar`.
        crud: {
          openModal: (payload) => this.abrirModal(payload),
          confirmDelete: (ids) => this.confirmar(`¿Borrar ${ids.length} registro(s)?`),
        },
        buttons: {
          rowActions: [
            new BtnConfig({
              key: 'ver', icon: 'eye', severity: 'info', label: 'Ver',
              onClick: (row) => this.verDetalle(row),
            }),
          ],
        },
      }
    },
  },
}
```

`abrirModal`, `confirmar` y `verDetalle` los implementa la aplicación (por ejemplo con
`@greenborn/vue-greenborn-modal-manager`). `buttons.toolbar` queda para botones propios, que se
agregan después de los integrados.

`api.list` debe devolver:

```js
{ status: true, data: { rows, totalRecords, fields_def } }
```

donde `fields_def` define las columnas: `{ field, headerName, type, sortable, form_type, css, filter, helpKey }`.

### Filtros por columna

La fila de filtros se muestra con `showFilterRow: true`. Cada columna puede definir `filter`:

```js
{ field: 'nombre', filter: { type: 'text' } }
{ field: 'estado', filter: { type: 'select', options: [{ value: 'A', label: 'Activo' }] } }
```

`config.columnFilterDefs` permite definir lo mismo por nombre de campo, sin tocar `fields_def`
(`type` es `'text'` si se omite):

```js
columnFilterDefs: {
  estado: { type: 'select', options: [{ value: 'A', label: 'Activo' }] },
  nombre: {},
}
```

- Sin `columnFilterDefs`, todas las columnas tienen un campo de texto (o un desplegable si su `filter.type` es `'select'`).
- Con `columnFilterDefs`, solo tienen control las columnas cuyo `filter.type` es `'text'` o `'select'`.
- En modo cliente, `text` busca por contenido sin distinguir mayúsculas y `select` compara el valor exacto.
- En modo `lazy` se envían como `filters` (ver `lazyProtocol`).

### Cliente-side (sin backend)

```html
<TableEditor :data="{ rows, fields_def }" :config="{ selectionMode: 'multiple' }" />
```

## Seguridad: contenido de las celdas

Las celdas se muestran como **texto**: la prop `escaparHtml` está activada por defecto (desde la 2.0.0).

- Todo dato y todo resultado de `valueFormatters` se muestra como texto, en la tabla, en la vista móvil (título y detalle) y tras la edición inline.
- Las columnas `form_type: 'color'` sólo dibujan el distintivo si el valor es un hexadecimal de 6 dígitos; cualquier otro valor se muestra como texto.

Para que un formateador arme HTML, listá su columna en `config.columnasHtml`. Ese formateador **debe escapar** todo dato que interpole:

```js
{
  columnasHtml: ['estado'],
  valueFormatters: { estado: (row) => `<span class="badge">${escapar(row.estado)}</span>` },
}
```

`:escapar-html="false"` vuelve a insertar todas las celdas como HTML. Usalo sólo si ningún dato proviene de usuarios u orígenes no confiables.

### Migrar de 1.x a 2.0.0

- Formateadores que devuelven HTML: agregar su columna a `config.columnasHtml`.
- Formateadores que escapan a mano y devuelven texto: quitar el escape (si no, se ve doble).
- Columnas sin formateador que traen HTML desde el backend: agregar un formateador que lo sanee y listarlo en `columnasHtml`.

## Iconos

Los botones aceptan un `icon` por nombre. El componente incluye un set SVG embebido:

`search`, `download`, `plus`, `pencil`, `trash`, `columns`, `eye`, `refresh`, `sort-asc`,
`sort-desc`, `sort`, `grip`, `play`, `stop`, `files`, `gear`. La lista se exporta como `availableIcons`.

También acepta el prefijo `te-` y las clases de Bootstrap Icons completas (`bi bi-plus-lg`,
`bi bi-pencil`, etc.) cuyo equivalente exista en el set; un nombre desconocido no dibuja icono.

## Severity de botones

`severity` usa variantes propias (`te-btn-*`):

| Severity | Estilo |
|----------|--------|
| `primary` | Relleno azul |
| `secondary` | Relleno gris |
| `success` | Relleno verde |
| `info` | Relleno cian |
| `warning` | Relleno ámbar |
| `danger` | Relleno rojo |
| `outline-primary` / `outline-secondary` / `outline-info` / `outline-success` / `outline-warning` / `outline-danger` | Contorno |

También se aceptan valores legacy con prefijo `btn-` (p. ej. `btn-primary`) y se normalizan.

## Ayuda contextual

`helpKey` (en `BtnConfig` y en cada columna de `fields_def`) se renderiza como `data-help="<clave>"` en botones de toolbar/fila y encabezados de columna; sin `helpKey` no se emite el atributo.

`permissions` (en `BtnConfig`) restringe un botón personalizado (toolbar o fila): si se define `config.permissionsCheck`, el botón se muestra sólo cuando `permissionsCheck(permissions)` devuelve verdadero. El valor se pasa tal cual. Sin `permissions` o sin `permissionsCheck` no se restringe. Desde la 1.7.0.

---

## Props

| Prop | Tipo | Default | Descripción |
|------|------|---------|-------------|
| `api` | Object | `null` | `{ list, create, edit, delete }` |
| `permisos` | Object | `{}` | `{ create, edit, delete }`: valores que se pasan a `config.permissionsCheck` para los botones integrados. Sin `permissionsCheck` no se restringe nada |
| `config` | Object | `{}` | Configuración (ver abajo) |
| `data` | Object | `null` | `{ rows, fields_def }` para modo cliente-side |
| `id` | String | `null` | Clave de persistencia de preferencias |
| `escaparHtml` | Boolean | `true` | Muestra el contenido de las celdas como texto (ver [Seguridad](#seguridad-contenido-de-las-celdas)) |

## Config (`config`)

| Campo | Tipo | Default | Descripción |
|-------|------|---------|-------------|
| `lazy` | Boolean | `false` | Carga server-side vía `api.list` |
| `selectionMode` | String | `'single'` | `'single'`, `'multiple'` o `null` |
| `infiniteScroll` | Boolean | `false` | Scroll infinito (por defecto `true` si `lazy`). En modo cliente pinta las filas por tandas de `pageSize` |
| `elementName` | Object | — | `{ singular, gender }` para etiquetas |
| `columnGroups` | Array | — | `[{ headerName, fields }]`. Con grupos no se pueden reordenar las columnas arrastrándolas |
| `inlineEditing` | Object | — | `{ campos: { [field]: cfg }, api, debounce_ms, onSave }` |
| `valueFormatters` | Object | — | `{ [field]: (row) => texto }`; para devolver HTML, listar la columna en `columnasHtml` |
| `columnasHtml` | Array | — | Columnas cuyo `valueFormatters` devuelve HTML (el formateador debe escapar los datos) |
| `showFilterRow` | Boolean | `false` | Fila de filtros por columna |
| `columnFilterDefs` | Object | — | `{ [field]: { type, options } }` (ver [Filtros por columna](#filtros-por-columna)) |
| `scrollHeight` | String | `null` | Altura de scroll |
| `mobileListView` | Boolean | `false` | En viewports angostos muestra las filas como tarjetas (lista) en vez de tabla. Columna 1 = título, resto = etiqueta/valor, acciones de fila debajo. La edición inline no aplica en esta vista |
| `mobileBreakpoint` | Number | `768` | Ancho máximo (px) en que se activa la vista lista cuando `mobileListView` es `true` |
| `pageSize` | Number | `25` | Filas por página |
| `pageSizeOptions` | Array | `[25,50,100,200]` | Opciones del selector |
| `hideToolbar` / `hideRefresh` / `hideCsvExport` | Boolean | `false` | Oculta elementos. Con `rowActionsMode: 'toolbar'` y acciones de fila, la toolbar se muestra igual |
| `hideToolbarEnd` | Boolean | `false` | Oculta el lado derecho de la toolbar (selector de columnas y búsqueda global) |
| `searchHelpKey` / `columnSelectorHelpKey` / `paginatorHelpKey` | String | — | Renderiza `data-help="<clave>"` en el buscador, el selector de columnas y el paginador (ayuda contextual) |
| `hideColumnSelector` | Boolean | `false` | Oculta el desplegable de visibilidad de columnas (la búsqueda global sigue visible) |
| `showPaginator` | Boolean | `true` | Muestra paginador |
| `defaultColumnProps` | Object | — | Props por defecto a todas las columnas |
| `columnOrder` | Array | — | Orden inicial de columnas |
| `defaultColumnWidths` | Object | — | `{ [field]: ancho CSS }` (ej. `'12rem'`). Ancho inicial por columna cuando el usuario no lo cambió; permite calcularlo según el viewport. Sin valor se usa `15rem`. Los anchos que el usuario arrastra siempre tienen prioridad |
| `preferencesStore` | Object | — | Adaptador de preferencias (si no se pasa, usa localStorage) |
| `buttons` | Object | — | `{ toolbar: BtnConfig[], rowActions: BtnConfig[] }` |

### Opciones de alineación (v1.1)

Todas son **opcionales y aditivas**; sin ellas el comportamiento es idéntico al de la 1.0.

| Campo | Tipo | Default | Descripción |
|-------|------|---------|-------------|
| `rowActionsMode` | String | `'column'` | `'column'` (columna "Acciones" por fila) o `'toolbar'` (botones de fila en la toolbar, habilitados al seleccionar) |
| `cardActions` | Boolean | `false` | Sólo aplica con `rowActionsMode: 'toolbar'`: si es `true`, además de la toolbar, los botones de acción de fila se muestran dentro de cada mobile-card (vista `mobileListView`). La tabla de escritorio nunca muestra columna de acciones en modo `'toolbar'`. |
| `lazyProtocol` | String | `'standard'` | `'standard'` envía `{page,pageSize,sortField,sortOrder,search}` y, si hay filtros, `filters` (JSON `{campo: valor}`); `'legacy'` envía `rows` y `globalSearch` en lugar de `pageSize` y `search`, y cada filtro como `{value,matchMode:'contains'}`. La respuesta se normaliza aceptando tanto `status` como `stat`. |
| `dataPipeline` | Object | — | `{ processRows(rows,fields_def), processFields(fields_def,firstRow), processColumns(cols) }`. Usa `greenbornDataPipeline(styling)` para replicar el pipeline JSON/formatters/estilos del frontend. |
| `styling` | Object | — | `{ rowClassFn, rowStyleFn, fieldClasses, fieldStyleFns }` para estilos dinámicos por fila/celda. Si usás `dataPipeline`, los estilos de fila y celda los aplica el pipeline (`greenbornDataPipeline(styling)`). |
| `extraFields` | Object | — | `{ create, edit, list }`: columnas adicionales para cada acción. |
| `permissionsCheck` | Function | — | `(permiso) => boolean`. Si se define, los botones CRUD built-in se ocultan cuando la prop `permisos.<accion>` no pasa el chequeo, y los personalizados cuando no pasa su `permissions`. |
| `crud.openModal` | Function | — | `(payload) => void`. Reemplaza los stubs de CRUD: recibe `{action,title,campos,modelo,onSubmit,guardado,selectedRows}`. Si no se define, se emiten `createRequest/editRequest`. |
| `crud.confirmDelete` | Function | — | `(ids) => Promise<boolean>\|boolean`. Si se define, ejecuta `api.delete` tras confirmar; si no, emite `deleteRequest`. Con varias filas seleccionadas llama a `api.delete({ id })` una vez por id. |
| `editOnDoubleClick` | Boolean | `false` | Al hacer doble click en una fila, abre la edición (requiere `api.edit` y permiso). |
| `csvFetchAll` | Boolean | `false` | En modo `lazy`, exportar a CSV pidiendo todas las filas al servidor antes de descargar. Sin esta opción se exportan solo las filas ya cargadas. |

### Actualización en vivo (v1.2)

Para datos que se reemplazan periódicamente (polling, sockets), al reasignar la prop
`data` con forma `{ rows, fields_def }`:

- Si la firma de `fields_def` no cambió, **no se reconstruyen las columnas**: se preserva
  el estado de sesión (orden/ancho/ocultas) y no se re-leen preferencias persistidas.
- `config.trackBy` estabiliza las row keys: nombre de campo (ej. `'pid'`) o función
  `(row, index) => key`. Sin `trackBy` se usa `row.id`, `row.__uid` o el índice.
- La selección se conserva y se traslada a las filas nuevas por el campo de `trackBy`,
  `row.id` o `row.__uid` (un `trackBy` de tipo función no se usa para esto). No se emite
  `rowSelected` y una fila seleccionada que ya no viene en los datos sigue en la selección.
- Hay que reasignar `data`: mutar las filas en el lugar no dispara la actualización.

```js
const config = {
  trackBy: 'pid',
}
```

**Pipeline legacy** (paridad con el frontend):

```js
import { greenbornDataPipeline } from '@greenborn/vue-table-editor'

const config = {
  lazy: true,
  lazyProtocol: 'legacy',
  dataPipeline: greenbornDataPipeline(),   // opcional: pasar el objeto styling
  permissionsCheck: (p) => usuario?.permisos?.includes(p),
}
```

## Edición inline

```js
inlineEditing: {
  campos: { precio: { type: 'currency', format: (val) => '$ ' + val.toFixed(2) } },
  api: ({ id, field, value }) => guardar(id, field, value),
  debounce_ms: 1000,
}
```

- `type`: `'currency'`, `'integer'`, `'number'` (estos dos admiten `min`) o texto si se omite. `afterEdit(row, field, val)` es opcional.
- En `currency`, con coma los puntos son miles y la coma es decimal (`1.234,56`); sin coma, un único punto seguido de 1 o 2 dígitos es decimal (`10.75`) y en otro caso son miles (`1.234`, `1.234.567`).
- El guardado requiere `api` y que la fila tenga `id`.
- Si el guardado falla (excepción o respuesta con `status === false` / `stat === false`), la celda vuelve al valor anterior.
- Esc cierra el editor sin modificar la fila.

## Cambios de comportamiento en la 1.7.0

- El borrado múltiple (con `crud.confirmDelete`) llama a `api.delete({ id })` por cada fila seleccionada, no solo por la primera.
- `selectionMode: null` desactiva la selección.
- El scroll infinito en modo cliente pinta las filas por tandas de `pageSize`, y "seleccionar todo" abarca solo las filas pintadas (con paginador, la página actual).
- `rowSelected` se emite con la selección vacía (`null`, o `[]` en `multiple`) al montar, al refrescar y al recargar con `loadData()` sin argumentos.
- Reasignar la prop `data` se trata como actualización en vivo: conserva la selección.
- El editor `currency` acepta el punto como separador decimal (ver [Edición inline](#edición-inline)).

## Eventos

| Evento | Payload | Descripción |
|--------|---------|-------------|
| `loaded` | `Boolean` | Datos cargados |
| `rowSelected` | `Object \| null \| Array` | Fila(s) seleccionada(s). También se emite vacío al montar y al refrescar |
| `rowDoubleClick` | `Object` | Fila con doble click |
| `createRequest` | `Object` | (v1.1) Solicitud de alta cuando no hay `crud.openModal` |
| `editRequest` | `Object` | (v1.1) Solicitud de edición cuando no hay `crud.openModal` |
| `deleteRequest` | `{ ids, action }` | (v1.1) Solicitud de borrado cuando no hay `crud.confirmDelete` |

## Dark mode

La librería incluye estilos para modo oscuro activados por el atributo
`[data-bs-theme="dark"]` (mismo convenio que Bootstrap).

## Métodos (vía `ref`)

| Método | Descripción |
|--------|-------------|
| `loadData(data?)` | Recarga datos |
| `applyConfig()` | Re-aplica configuración |
| `refresh()` | Recarga y resetea selección |

---

## Preferencias de columnas

Las preferencias (orden, ancho, visibilidad) se guardan automáticamente con debounce.
El valor guardado bajo la clave `te_cfg_<id>` es un JSON con la forma:

```json
{ "columnOrder": ["campo1", "campo2"], "columnWidths": { "campo1": "15rem" }, "hiddenFields": ["campo3"] }
```

`hiddenFields` lista los campos ocultos por el usuario; al cargar se aplican sobre las columnas
del `config`, siempre que quede al menos una visible.

Por defecto se usan **localStorage** (autónomo, sin servidor). Puedes inyectar tu propio
adaptador — por ejemplo un store Pinia del host — vía `config.preferencesStore`, siempre
que exponga:

```js
{
  misValores: object,
  valor(key): any,
  guardarValores(data): Promise|void,
  fetchMisPreferencias(): Promise|void,
}
```

También puedes registrar un adaptador global:

```js
import { setGlobalPreferencesAdapter } from '@greenborn/vue-table-editor'
setGlobalPreferencesAdapter(miAdaptador)
```

Y crear adaptadores de localStorage con clave propia:

```js
import { createLocalStoragePrefsAdapter } from '@greenborn/vue-table-editor'
const adapter = createLocalStoragePrefsAdapter('mi_clave')
```

---

## Demo local

```bash
cd vue-table-editor
npm install
npm run dev
```

Incluye dos ejemplos: server-side (lazy, con API simulada) y cliente-side con edición inline.

## Build de la librería

```bash
npm run build
```

Genera `dist/vue-table-editor.js`, `dist/vue-table-editor.umd.cjs` y `dist/vue-table-editor.css`.

## Licencia

MIT