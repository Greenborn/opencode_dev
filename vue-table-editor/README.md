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

> Versión 2.2.0. Ver [Cambios de comportamiento en la 2.2.0](#cambios-de-comportamiento-en-la-220).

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

En modo `lazy`, `list` recibe como segundo argumento un `AbortSignal` (opcional de usar), que se aborta cuando la
respuesta deja de servir (otra página, orden, filtro o recarga, o la tabla se desmonta). El rechazo del pedido cancelado
no se muestra como error ni emite `error`; solo se registra en consola:

```js
list: (params, signal) => api.get('/productos/list', { params, signal }).then(r => r.data),
```

No se pasa en el modo sin `lazy` ni en la descarga de `csvFetchAll`. Sin `lazy`, `list` se llama **sin ningún
argumento**: una firma como `({ page }) => …` falla. Un interceptor propio que avise en pantalla ante
cualquier rechazo debe ignorar las cancelaciones.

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
- Desde la 2.1.0 lo escrito se aplica, en modo cliente y `lazy`, al dejar de escribir (búsqueda global 300 ms, filtro
  de columna 400 ms), volviendo a la primera página; un `select` se aplica de inmediato. Ordenar, paginar, cambiar el
  tamaño de página, `refresh()` y exportar (salvo `lazy` sin `csvFetchAll`, que exporta lo cargado) aplican antes lo
  pendiente; si al pedir otra página había un filtro pendiente, se muestra la primera.
- Ocultar una columna borra su filtro, en modo cliente y `lazy` (que vuelve a la primera página y recarga).
- La búsqueda global y los filtros en modo cliente comparan el **dato**, no el texto mostrado: "Sí"/"No", la fecha en
  formato local o lo que devuelva un `valueFormatters` no se encuentran. Los objetos se comparan como JSON. En una
  celda editada con `format` se usa el valor guardado en `row.__raw`.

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
  valueFormatters: { estado: (row) => `<span class="badge">${escaparHtml(row.estado)}</span>` }, // import { escaparHtml } from '@greenborn/vue-table-editor'
}
```

`:escapar-html="false"` vuelve a insertar todas las celdas como HTML. Usalo sólo si ningún dato proviene de usuarios u orígenes no confiables.

### Migrar de 1.x a 2.x

En 1.x el resultado de `valueFormatters` se insertaba como HTML; en 2.x se muestra como texto. Si no se migra, las
etiquetas se ven escritas en la celda (`<span class="badge">…`).

1. Buscá en el proyecto los `valueFormatters` (y los `formatter` de `fields_def` usados con `greenbornDataPipeline`,
   que modifican el dato antes de mostrarlo).
2. Si el formateador **devuelve HTML**, agregá su columna a `config.columnasHtml` y escapá con `escaparHtml`
   (exportado desde 2.1.0) todo dato que interpole:

```js
import { escaparHtml } from '@greenborn/vue-table-editor'

// Antes (1.x)
const config = {
  valueFormatters: { cliente: (row) => `<strong>${row.cliente}</strong>` },
}

// Después (2.x)
const config = {
  columnasHtml: ['cliente'],
  valueFormatters: { cliente: (row) => `<strong>${escaparHtml(row.cliente)}</strong>` },
}
```

3. Si el formateador **devuelve texto y escapa a mano**, quitá el escape (si no, se ve `&amp;`).
4. Si una columna **sin formateador** trae HTML desde el backend, agregá un formateador que lo sanee y listala en `columnasHtml`.
5. Revisá las URL y atributos que arme un formateador HTML: escapar no impide, por ejemplo, un `href="javascript:…"`.

`escaparHtml(valor)` convierte `& < > " '` en entidades; `null` y `undefined` dan cadena vacía.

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

`isVisible` (en `BtnConfig`) oculta el botón; desde la 2.1.0 también en los botones propios de la toolbar.

Campos de `BtnConfig`, que también se pueden pasar como objeto plano (en `toolbar` y `rowActions`): `key`, `icon`,
`severity`, `class` (clases CSS extra del botón), `label`, `getLabel()` (etiqueta dinámica; tiene prioridad sobre
`label`), `isVisible()`, `isDisabled()`, `onClick`, `helpKey` y `permissions`. `getLabel`, `isVisible` e `isDisabled` no
reciben la fila.

`onClick` de una acción de fila recibe la fila. Con `rowActionsMode: 'toolbar'`, recibe la fila si hay una sola
seleccionada y un array de filas si hay varias.

`permissions` (en `BtnConfig`) restringe un botón personalizado (toolbar o fila): si se define `config.permissionsCheck`, el botón se muestra sólo cuando `permissionsCheck(permissions)` devuelve verdadero. El valor se pasa tal cual. Sin `permissions` o sin `permissionsCheck` no se restringe. Desde la 1.7.0.

---

## Props

| Prop | Tipo | Default | Descripción |
|------|------|---------|-------------|
| `api` | Object | `null` | `{ list, create, edit, delete }` |
| `permisos` | Object | `{}` | `{ create, edit, delete }`: valores que se pasan a `config.permissionsCheck` para los botones integrados. `false` oculta siempre el botón (y, en `edit`, impide la edición por doble click). Otros valores sin contenido (`undefined`, `null`, `''`) no restringen, y sin `permissionsCheck` los demás tampoco |
| `config` | Object | `{}` | Configuración (ver abajo) |
| `data` | Object | `null` | `{ rows, fields_def }`. Sólo objeto: un array u otro objeto sin `rows` no muestra nada y registra un error. Con `lazy` y `api.list` es sólo la primera carga |
| `id` | String | `null` | Clave de persistencia de preferencias |
| `escaparHtml` | Boolean | `true` | Muestra el contenido de las celdas como texto (ver [Seguridad](#seguridad-contenido-de-las-celdas)) |

## Config (`config`)

| Campo | Tipo | Default | Descripción |
|-------|------|---------|-------------|
| `lazy` | Boolean | `false` | Carga server-side vía `api.list` |
| `trackBy` | String \| Function | — | Clave estable de fila: nombre de campo o `(row, index) => key` (ver [Selección](#selección) y [Edición inline](#edición-inline)) |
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
| `virtualScroll` | Boolean / Object | `false` | Dibuja sólo las filas a la vista: `true` o `{ rowHeight, overscan }`. Ver [Scroll virtual](#scroll-virtual) |
| `mobileListView` | Boolean | `false` | En viewports angostos muestra las filas como tarjetas (lista) en vez de tabla. Columna 1 = título, resto = etiqueta/valor, acciones de fila debajo. La edición inline no aplica en esta vista |
| `mobileBreakpoint` | Number | `768` | Ancho máximo (px) en que se activa la vista lista cuando `mobileListView` es `true` |
| `pageSize` | Number | `25` | Filas por página. No pisa el tamaño elegido por el usuario (ver [Opciones que requieren `applyConfig()`](#opciones-que-requieren-applyconfig)) |
| `pageSizeOptions` | Array | `[25,50,100,200]` | Opciones del selector |
| `hideToolbar` / `hideRefresh` / `hideCsvExport` | Boolean | `false` | Oculta elementos. Con `rowActionsMode: 'toolbar'` y acciones de fila, la toolbar se muestra igual |
| `hideToolbarEnd` | Boolean | `false` | Oculta el lado derecho de la toolbar (selector de columnas y búsqueda global) |
| `searchHelpKey` / `columnSelectorHelpKey` / `paginatorHelpKey` | String | — | Renderiza `data-help="<clave>"` en el buscador, el selector de columnas y el paginador (ayuda contextual) |
| `hideColumnSelector` | Boolean | `false` | Oculta el desplegable de visibilidad de columnas (la búsqueda global sigue visible) |
| `showPaginator` | Boolean | `true` | Muestra paginador |
| `defaultColumnProps` | Object | — | Valores por defecto para todas las columnas: lo que declare cada columna tiene prioridad |
| `columnOrder` | Array | — | Orden inicial de columnas; rige hasta que el usuario las reordene |
| `defaultColumnWidths` | Object | — | `{ [field]: ancho CSS }` (ej. `'12rem'`). Ancho inicial por columna cuando el usuario no lo cambió; permite calcularlo según el viewport. Sin valor se usa `15rem`. Los anchos que el usuario arrastra siempre tienen prioridad |
| `preferencesStore` | Object | — | Adaptador de preferencias (si no se pasa, usa localStorage) |
| `buttons` | Object | — | `{ toolbar: BtnConfig[], rowActions: BtnConfig[] }` |

### Opciones que requieren `applyConfig()`

`pageSize`, `pageSizeOptions`, `scrollHeight`, `showPaginator`, `showFilterRow` y `elementName.gender` se leen al montar
y al llamar a `applyConfig()` (vía `ref`): cambiarlos en `config` no tiene efecto hasta entonces.

`applyConfig()` sólo aplica `pageSize` si es distinto del último que tomó de `config`, así que no deshace lo que el
usuario eligió en el selector.

### Columnas y formato

- `valueFormatters` no se llama con valores vacíos (`null`, `undefined` o `''`): la celda muestra "-".
- Tampoco se llama en columnas con tipo: `form_type: 'color'` o `'json'`, `type: 'date'`, `'datetime'`, `'boolean'` o
  `'bool'`, y todo campo terminado en `_at` o `At` (aunque declare `type: 'text'`). Se avisa una vez por campo con
  `console.log`.
- Las propiedades `filterable` y `editable`, que completa `getProcessFieldDef`, no tienen efecto en la tabla: los
  filtros se configuran con `filter` / `columnFilterDefs` y la edición con `inlineEditing.campos`.

### Vista móvil

Con `mobileListView`, las tarjetas no ofrecen filtros por columna, orden ni "marcar todo".

### Opciones de alineación (v1.1)

Todas son **opcionales y aditivas**; sin ellas el comportamiento es idéntico al de la 1.0.

| Campo | Tipo | Default | Descripción |
|-------|------|---------|-------------|
| `rowActionsMode` | String | `'column'` | `'column'` (columna "Acciones" por fila) o `'toolbar'` (botones de fila en la toolbar, habilitados al seleccionar) |
| `cardActions` | Boolean | `false` | Sólo aplica con `rowActionsMode: 'toolbar'`: si es `true`, además de la toolbar, los botones de acción de fila se muestran dentro de cada mobile-card (vista `mobileListView`). La tabla de escritorio nunca muestra columna de acciones en modo `'toolbar'`. |
| `lazyProtocol` | String | `'standard'` | `'standard'` envía `{page,pageSize,sortField,sortOrder,search}` y, si hay filtros, `filters` (JSON `{campo: valor}`); `'legacy'` envía `rows` y `globalSearch` en lugar de `pageSize` y `search`, y cada filtro como `{value,matchMode:'contains'}`. La respuesta se normaliza aceptando tanto `status` como `stat`. |
| `dataPipeline` | Object | — | `{ processRows(rows,fields_def), processFields(fields_def,firstRow,rows), processColumns(cols) }`. Usa `greenbornDataPipeline(styling)` para replicar el pipeline JSON/formatters/estilos del frontend. |
| `styling` | Object | — | `{ rowClassFn, rowStyleFn, fieldClasses, fieldStyleFns }` para estilos dinámicos por fila/celda. Si usás `dataPipeline`, los estilos de fila y celda los aplica el pipeline (`greenbornDataPipeline(styling)`). |
| `extraFields` | Object | — | `{ create, edit, list }`: columnas adicionales. `list` se agrega a la tabla (no va en `campos` del alta ni de la edición); `create` y `edit` se agregan a `campos` de esa acción. |
| `permissionsCheck` | Function | — | `(permiso) => boolean`. Si se define, los botones CRUD built-in se ocultan cuando la prop `permisos.<accion>` no pasa el chequeo, y los personalizados cuando no pasa su `permissions`. |
| `crud.openModal` | Function | — | `(payload) => void`. Reemplaza los stubs de CRUD: recibe `{action,title,campos,modelo,onSubmit,guardado,selectedRows}`. Si no se define, se emiten `createRequest/editRequest`. |
| `crud.confirmDelete` | Function | — | `(ids) => Promise<boolean>\|boolean`. Si se define, ejecuta `api.delete` tras confirmar; si no, emite `deleteRequest`. Con varias filas seleccionadas llama a `api.delete({ id })` una vez por id. |
| `editOnDoubleClick` | Boolean | `false` | Al hacer doble click en una fila, abre la edición (requiere `api.edit` y permiso). |
| `csvFetchAll` | Boolean | `false` | En modo `lazy`, exportar a CSV pidiendo todas las filas al servidor antes de descargar. Sin esta opción se exportan solo las filas ya cargadas. Ver [Exportar a CSV](#exportar-a-csv). |

### Actualización en vivo (v1.2)

Para datos que se reemplazan periódicamente (polling, sockets), al reasignar la prop
`data` con forma `{ rows, fields_def }`:

- Si los campos de `fields_def` no cambiaron, se preserva el estado de sesión (orden/ancho/ocultas) y no se re-leen
  preferencias persistidas. Los cambios de `headerName`, filtros u otras propiedades sí se aplican (desde la 2.1.0),
  igual que los de `columnFilterDefs`.
- `config.trackBy` estabiliza las row keys: nombre de campo (ej. `'pid'`) o función
  `(row, index) => key`. Sin `trackBy` se usa `row.id`, `row.__uid` o el índice.
- La selección se conserva y se traslada a las filas nuevas (ver [Selección](#selección)).
- Hay que reasignar `data`: mutar las filas en el lugar no dispara la actualización.

```js
const config = {
  trackBy: 'pid',
}
```

- Si los campos cambian y no hay preferencias guardadas, los campos que siguen conservan visibilidad, orden y ancho.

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

`greenbornDataPipeline` trabaja con **copias superficiales** de las filas y no modifica las de `data`:

- Tras una edición inline en modo cliente, `refresh()` muestra el valor original, salvo que la aplicación actualice sus
  datos (por ejemplo en `api` u `onSave` de `inlineEditing`).
- Las filas de los eventos y callbacks no son `===` a las de `data`.
- En los campos `isJson`, cada copia incluye claves `campo.sub` (las que leen las subcolumnas): viajan al backend si se
  reenvía la fila completa.
- Una fila que sea instancia de una clase pierde su prototipo.
- Los valores anidados se comparten con la fila original, incluido un `__raw` que ya traiga: en ese caso la edición
  inline lo modifica también en `data`.

Las subcolumnas de un campo `isJson` salen de todas las filas de la carga (no se agregan las que aparezcan en páginas
siguientes del scroll infinito). `processFields(fields_def, firstRow, rows)` recibe esas filas en el tercer argumento;
sin él usa sólo `firstRow`.

## Selección

Desde la 2.1.0 la selección sólo contiene filas **visibles**, así "Editar" y "Borrar" nunca actúan sobre una fila oculta:

- Tras paginar, filtrar, ordenar o recargar datos (incluido `lazy`), las filas que siguen a la vista quedan
  seleccionadas; las demás se quitan y se emite `rowSelected` con la selección resultante. No se recuerda la
  selección de otras páginas.
- Para reconocer una fila entre cargas se usa el campo de `trackBy`, `row.id` o `row.__uid`; a falta de ellos,
  `trackBy` como función, llamada sin índice. Sin clave (o con claves repetidas) la fila se quita al reemplazarse.
- Si la fila seleccionada se reemplaza por un objeto nuevo, se emite `rowSelected` con él sólo si cambiaron sus datos
  (las propiedades internas `__*` no cuentan, salvo `__style`).
- Con más de una fila seleccionada (`multiple`), el botón "Editar" queda deshabilitado.
- Sin una fila seleccionada a la vista, "Editar" no emite `editRequest` ni llama a `crud.openModal`.

## Edición inline

```js
inlineEditing: {
  campos: { precio: { type: 'currency', format: (val) => '$ ' + val.toFixed(2) } },
  api: ({ id, field, value }) => guardar(id, field, value),
  debounce_ms: 1000,
}
```

- `type`: `'currency'`, `'integer'`, `'number'` (los tres admiten `min`) o texto si se omite. `afterEdit(row, field, val)` es opcional.
- Desde la 2.1.0 los valores numéricos se validan completos (formato es-AR); lo que no se entiende **no se guarda**:
  la celda conserva el valor, se muestra un aviso, se registra en consola y se emite `inlineEditRejected`
  (`{ row, field, text, reason }`). Lo mismo si es menor que `min`.
  - `number`: `10,5`, `1.234,56` y `10.5`. Un punto seguido de grupos de 3 dígitos (`1.234`) son miles, salvo que
    empiece en cero (`0.125`). El editor muestra el decimal con coma.
  - `integer`: `1234` o `1.234`; no admite decimales.
  - `currency`: como `number`, pero el punto decimal admite sólo 1 o 2 dígitos; tolera símbolos o códigos de moneda
    (`$`, `US$`, `ARS`, …) y `100.-`.
- Al abrir el editor, un texto como `"12.500"` (sin símbolo ni coma) en `number` o `currency` se toma como decimal y se
  muestra `12,500`; si el backend envía miles ya formateados, deben llevar símbolo, coma o más de un punto. En
  `integer`, `"5.00"` se muestra `5`; `"5.000"` son miles.
- El guardado envía como `id` el `row.id` o, si la fila no lo tiene, el campo nombrado en `trackBy` (un `trackBy`
  función no sirve como identificador). Con `api` definida y sin identificador el valor no se aplica: se muestra un aviso,
  se registra en consola y se emite `inlineEditRejected`. El borrado usa el mismo identificador; si alguna fila
  seleccionada no lo tiene, no se borra ninguna y se emite `error`.
- Una recarga o actualización en vivo conserva el editor abierto y lo escrito si la fila sigue a la vista (se la
  reconoce como en [Selección](#selección)); si no, la edición se descarta. Ordenar, paginar o `refresh()` la cierran.
- Si el guardado falla (excepción o respuesta con `status === false` / `stat === false`), la celda vuelve al valor
  anterior, se muestra un aviso (se cierra a los 6 s) y se emite `error` con `type: 'save'`. Si la tabla ya se desmontó no
  hay aviso ni evento.
- Esc cierra el editor sin modificar la fila.

## Scroll virtual

Apagado por defecto (sin él, el DOM y el comportamiento no cambian). Conviene sólo con muchas filas a la vista
(más de unas 500: `pageSize` grande o scroll infinito).

```js
config: {
  scrollHeight: '600px',          // o un contenedor con altura definida
  virtualScroll: true,            // o { rowHeight: 48, overscan: 10 }
}
```

- `rowHeight` (px): alto fijo de las filas. Si se omite, se toma el alto natural de la primera fila. `overscan` (10):
  filas de más que se dibujan arriba y abajo.
- **Todas las filas miden lo mismo.** El contenido más alto (HTML de `valueFormatters`, varias líneas, imágenes) se
  recorta. Un `rowHeight` menor que lo que ocupan los controles (unos 38 px con el lápiz de edición, 46 px con botones
  de acción) los recorta, y por debajo de unos 35 px la fila no se achica más. Un estilo propio que cambie el
  `padding` de las celdas o el alto de filas sueltas descuadra el cálculo (se avisa por consola si difieren).
- **La tabla necesita una altura acotada** (`scrollHeight`, o un contenedor con altura). Si no la tiene, la que
  scrollea es la página: se dibujan todas las filas, como sin la opción, y se avisa una vez por consola.
- La selección, "marcar todo", las acciones, el CSV y el rayado abarcan también las filas no dibujadas. La fila en
  edición queda montada aunque salga de la vista, y conserva lo escrito; al seguir tipeando, el navegador vuelve a
  mostrarla.
- **Ctrl+F del navegador sólo encuentra las filas dibujadas**, igual que la impresión de la página, la selección de
  texto de toda la tabla y los lectores de pantalla. Usar la búsqueda de la tabla. Con Tab sólo se recorren las filas
  dibujadas y un control enfocado pierde el foco si su fila sale de la vista (salvo el editor).
- El estado interno de lo que inserten los formateadores (un `<input>`, un video) se pierde al salir de la vista.
- Con `mobileListView`, las tarjetas móviles no se virtualizan.

## Cuándo se vuelve a dibujar una fila

Desde la 2.1.0 cada fila (y cada tarjeta móvil) es un componente propio: seleccionar, escribir, filtrar o redimensionar
ya no vuelve a dibujar todas. Una fila se redibuja si cambia su selección o su edición, algo **reactivo** que hayan
leído ella o sus callbacks (`isVisible`, `isDisabled`, `getLabel`, `valueFormatters`), o `config`; y todas, con cada
carga o actualización de `data` y con `applyConfig()`.

Si un callback lee algo **no reactivo** (una variable `let`, `localStorage`, `Date.now()`, `toRaw(...)`), la celda ya
no se actualiza con cualquier interacción como antes. Usá `ref`/`reactive`, o reasigná `data` cuando cambie. Lo mismo
vale para un texto relativo al reloj ("hace 5 minutos"): hay que leer un `ref` que avance.

## Exportar a CSV

El CSV lleva las columnas visibles con el **dato**, no con el texto mostrado: no se exportan "Sí"/"No", la fecha en
formato local ni lo que devuelva un `valueFormatters`. Los objetos salen como JSON y, en una celda editada con `format`,
sale el valor de `row.__raw`.

Con `lazy` y `csvFetchAll`, si la primera respuesta trae menos filas que su total se vuelve a pedir (con el total como
tamaño de página y, si el servidor lo limita, página por página). Si aun así faltan filas, o falla un pedido, no se
descarga nada y se emite `error` con `type: 'csv'`.

## Cambios de comportamiento en la 2.2.0

Carga y paginación:

- `applyConfig()` ya no pisa el tamaño de página elegido por el usuario (ver [Opciones que requieren `applyConfig()`](#opciones-que-requieren-applyconfig)).
- Scroll infinito: si falla la primera página no se piden las siguientes. Un fallo en "cargar más", sea excepción o
  `status: false`, no se reintenta solo: se vuelve a pedir esa página al volver a scrollear hasta el final.
- `lazy` con paginador: si falla una carga, la página y el tamaño vuelven a los de las filas a la vista.
- Con `lazy` y `api.list`, la prop `data` es sólo la primera carga: `refresh()` y `loadData()` sin argumentos piden a
  `api.list`. Si `data` trae `totalRecords` o `total`, se usa en el paginador. Reasignar `data` sigue actualizando la tabla.
- Las respuestas obsoletas se descartan también sin `lazy`, y reasignar `data` anula la carga en curso.
- Sin `lazy`, la selección se vacía antes de llamar a `api.list` y no al llegar la respuesta.
- `infiniteScroll` se puede activar o desactivar después del montaje.

Datos, filtros y CSV:

- `csvFetchAll` no descarga exportaciones incompletas (ver [Exportar a CSV](#exportar-a-csv)).
- Los objetos se buscan, filtran y exportan como JSON (antes `[object Object]`); el CSV entrecomilla los valores con `\r`.
- Orden, búsqueda, filtros y CSV usan `row.__raw[campo]` si está definido.
- Ocultar una columna borra su filtro.
- `greenbornDataPipeline` trabaja con copias: no modifica las filas de `data`, `refresh()` ya no vuelve a aplicar
  `formatter` sobre lo formateado y las subcolumnas JSON muestran su valor. Tiene efectos sobre la edición inline, la
  identidad de las filas y su contenido (ver **Pipeline legacy** en [Actualización en vivo](#actualización-en-vivo-v12)).
- `processFields(fields_def, firstRow, rows)` recibe todas las filas. Si cambian los campos y no hay preferencias
  guardadas, se conservan visibilidad, orden y anchos.

Botones, edición y opciones:

- Nuevo `error` con `type: 'save'` y aviso en pantalla cuando falla un guardado inline.
- `permisos.create`, `edit` o `delete` en `false` oculta el botón. No aplica a los botones personalizados con
  `permissions: false`, que no se restringen.
- "Editar" queda deshabilitado con varias filas seleccionadas.
- Los clicks dentro del editor inline ya no seleccionan la fila ni emiten `rowDoubleClick`.
- `campos` del alta y la edición ya no incluye las columnas de `extraFields.list`.
- `defaultColumnProps` es un valor por defecto: ya no pisa las propiedades de cada columna.
- La prop `data` sólo admite un objeto.
- `applyConfig()` vuelve a las etiquetas masculinas si `gender` deja de ser `'F'`, y quita las acciones de fila si
  `buttons.rowActions` deja de existir.
- Si `crud.confirmDelete` lanza de forma síncrona, se informa como cualquier fallo de borrado.
- Un `valueFormatters` en una columna con tipo se sigue ignorando y ahora se avisa por consola.

## Cambios de comportamiento en la 2.1.0

- Nueva opción `config.virtualScroll`, apagada por defecto (ver [Scroll virtual](#scroll-virtual)).
- Las preferencias y los datos se piden en paralelo (antes, los datos esperaban a las preferencias). Las filas y
  columnas se muestran cuando están ambos. Un `api.list` que dependa de algo que carga `fetchMisPreferencias` ya no
  puede contar con ese orden.
- En modo `lazy`, `api.list` recibe un `AbortSignal` como segundo argumento y los pedidos obsoletos se cancelan.
- Las filas se redibujan de forma independiente (ver [Cuándo se vuelve a dibujar una fila](#cuándo-se-vuelve-a-dibujar-una-fila)).
- Las celdas de datos ya no contienen `div.te-resize-handle` (quedan en el encabezado y la fila de filtros): se sigue
  redimensionando desde su borde derecho y la línea se dibuja con `background-image`. Un estilo propio con el atajo
  `background` en línea sobre la celda la oculta, sin afectar el arrastre. Sobre el borde, el click y el doble click
  no seleccionan la fila. El color de esa línea se cambia con la variable CSS `--te-resize-line` (un estilo sobre
  `.te-resize-handle` no alcanza a las celdas de datos).

- La selección sólo contiene filas visibles; puede emitirse `rowSelected` al paginar, filtrar, ordenar o recargar (ver [Selección](#selección)).
- La edición inline rechaza los números que no entiende en vez de interpretarlos en parte, y emite `inlineEditRejected` (ver [Edición inline](#edición-inline)).
- `loaded` se emite en cada carga (ver [Eventos](#eventos)).
- Nuevo evento `error` y aviso en pantalla ante fallos de carga o borrado.
- `isVisible` se respeta en los botones propios de la toolbar.
- En modo cliente, los textos numéricos se ordenan como números.
- El orden de columnas sólo se guarda si el usuario las reordenó, así `config.columnOrder` sigue rigiendo.
- Se exporta `escaparHtml`.
- En modo cliente, la búsqueda y los filtros de texto ya no filtran en cada tecla, sino al vencer el debounce (ver
  [Filtros por columna](#filtros-por-columna)).
- El CSV se descarga desde una URL `blob:` en vez de `data:` (una CSP restrictiva debe permitirla).
- La columna "Acciones" se mide con la primera fila y solo se vuelve a medir si cambian sus botones.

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
| `loaded` | `Boolean` | Datos cargados. Se emite en cada carga o actualización de `data` (no en las páginas siguientes del scroll infinito) |
| `rowSelected` | `Object \| null \| Array` | Fila(s) seleccionada(s). También se emite vacío al montar y al refrescar |
| `rowDoubleClick` | `Object` | Fila con doble click |
| `createRequest` | `Object` | (v1.1) Solicitud de alta cuando no hay `crud.openModal` |
| `editRequest` | `Object` | (v1.1) Solicitud de edición cuando no hay `crud.openModal` |
| `inlineEditRejected` | `{ row, field, text, reason }` | (v2.1) Valor no aceptado en la edición inline |
| `deleteRequest` | `{ ids, action }` | (v1.1) Solicitud de borrado cuando no hay `crud.confirmDelete` |
| `error` | `{ type, message, … }` | (v2.1) Fallo de carga, exportación, guardado o borrado. `type`: `'load'`, `'load-more'`, `'csv'` (con `response` o `error`), `'save'` (desde la 2.2.0; con `row`, `field`, `value` y `response` o `error`) o `'delete'` (con `ids` y, según el caso, `failures`, `rows` o `error`) |

Los fallos de carga y de borrado también se muestran sobre la tabla y se registran en consola. Si una carga falla, la
tabla vacía dice "No se pudieron cargar los datos" en vez de "Sin registros".

Desde la 2.1.0 `loaded` se emite en todas las cargas: un manejador que llame a `loadData()` o `refresh()` sin condición
entraría en un ciclo.

## Orden numérico

En modo cliente, los textos con forma de número (`"10"`, `"-2.5"`) se ordenan como números. El orden ascendente es:
vacíos, números y texto.

## Dark mode

La librería incluye estilos para modo oscuro activados por el atributo
`[data-bs-theme="dark"]` (mismo convenio que Bootstrap).

## Métodos (vía `ref`)

| Método | Descripción |
|--------|-------------|
| `loadData(data?)` | Muestra `data`; sin argumento recarga (con `lazy` y `api.list`, desde el servidor) |
| `applyConfig()` | Re-aplica configuración |
| `refresh()` | Recarga y resetea selección |

---

## Preferencias de columnas

Las preferencias (orden, ancho, visibilidad) se guardan automáticamente con debounce.
El valor guardado bajo la clave `te_cfg_<id>` es un JSON con la forma:

```json
{ "columnOrder": ["campo1", "campo2"], "columnWidths": { "campo1": "15rem" }, "hiddenFields": ["campo3"] }
```

`columnOrder` (junto con `"userOrder": true`) sólo se guarda si el usuario reordenó las columnas. Una columna nueva o
vuelta a mostrar ocupa su lugar relativo al orden original.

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

`fetchMisPreferencias` se llama al montar, a la vez que se piden los datos. La tabla no aplica columnas (ni guarda
preferencias) hasta que termina, así que conviene que no quede colgada. Si falla, se registra en consola y se muestran
los datos con lo que devuelva `valor(key)`.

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

Abre en http://localhost:5175 un menú de escenarios (selección, edición inline, botones, columnas, orden numérico, fallos, HTML, móvil y modo oscuro, redimensionado, debounce, scroll infinito y virtual), cada uno con qué observar y un visor de eventos.

## Tests

```bash
npm test   # vitest (jsdom): selección, datos, edición inline, números, columnas, interacción, rendimiento, filas, carga, scroll virtual y correcciones
```

El workflow de publicación los ejecuta antes de publicar.

## Build de la librería

```bash
npm run build
```

Genera `dist/vue-table-editor.js`, `dist/vue-table-editor.umd.cjs` y `dist/vue-table-editor.css`.

## Licencia

MIT
