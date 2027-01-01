# Plan de correcciones: `@greenborn/vue-table-editor`

Auditoría del 2027-01-01 sobre la 2.1.0 (publicada en npm; el código de `main` es idéntico al tag `vue-table-editor-v2.1.0`). Estado: **T01-T17, Z1 y Z2 hechas, sin commitear; faltan Z3 a Z5**.

## 1. Contexto común (incluir en el prompt de cada agente)

- Raíz del monorepo: `/media/debian/Datos_EX4/Trabajo/Greenborn/test_desarrollo_agentes/opencode_dev/greenborn_1`. Las rutas son relativas a ella.
- Abreviaturas: **TE** = `vue-table-editor/src/components/TableEditor.vue`, **PL** = `vue-table-editor/src/core/dataPipeline.js`, **TR** = `vue-table-editor/src/components/TableRow.vue`. Las líneas son de la 2.1.0 y se corren con cada tarea: ubicar el código por el nombre de la función.
- JavaScript puro, sin TypeScript. Sin `||` como fallback de parámetros. Todo `catch` registra en consola. Sin dependencias nuevas.
- No comitear, no publicar, no cambiar versiones ni documentación fuera de las tareas Z. No matar procesos ni levantar servicios.
- Cada tarea T agrega sus tests en un archivo propio, `vue-table-editor/test/correcciones-<ID>.test.js`, con los auxiliares de `test/util.js` (no modificar ese archivo).
- Verificación de toda tarea T: `cd vue-table-editor && npm test`. Base: 153 tests en verde. Un test existente sólo se modifica si la tarea lo dice.
- **Confirmado** = reproducido con un test temporal (jsdom) el 2027-01-01. **Leído** = deducido del código, sin ejecutar: el agente debe escribir primero un test que falle y, si no falla, informar y no cambiar nada.
- Al terminar, el agente informa archivos tocados, resultado de los tests y cambios de comportamiento para el README. El coordinador actualiza la tabla de estado (sección 7); los agentes no editan este archivo.

## 2. Decisiones del usuario

| # | Pregunta | Opciones | Recomendación | Bloquea |
|---|---|---|---|---|
| D1 | `valueFormatters` se ignora en columnas `date`, `datetime`, `boolean`, `color`, `json` y en todo campo terminado en `_at` o `At` | A: documentarlo y avisar una vez por consola. B: que el formateador tenga prioridad | **A**. B cambia lo que ven los consumidores: `vue-greenborn-crud` define un formateador para todos los campos (`src/helpers.js`, `formateadoresCeldas`) y sus fechas y booleanos pasarían a verse crudos | T13 |
| D2 | `pageSize`, `pageSizeOptions`, `scrollHeight`, `showPaginator` y `showFilterRow` sólo cambian con `applyConfig()`; el resto de `config` es reactivo | A: documentar cuáles requieren `applyConfig()`. B: observarlos | **A** | Z1 (texto) |
| D3 | Filtro activo en una columna que se oculta: en cliente deja de aplicarse, en `lazy` se sigue enviando sin que se vea | A: ocultar la columna borra su filtro en ambos modos (en `lazy`, recarga). B: seguir filtrando en ambos. C: documentar | **A** | T11 |
| D4 | `lazy` con `data` inicial: `refresh()` vuelve a mostrar `data` y no consulta `api.list` | A: `data` es sólo la primera carga; después manda `api.list`. B: documentar que no se combinan | **A** (ya hay un test que usa esa combinación) | T08 |
| D5 | Un guardado inline que falla revierte la celda sin avisar | A: aviso en pantalla y evento `error` con `type: 'save'`. B: sólo el evento | **A**, como carga y borrado. Con A, `TablaAdmin.vue` de la tienda mostraría también su propio aviso | T09 |
| D6 | `permisos: { create: false }` no oculta el botón, ni siquiera con `permissionsCheck` | A: `false` siempre lo oculta. B: documentar | **A**. En los consumidores externos revisados ninguno pasa `false` (ver T12) | T12 |
| D7 | "Editar" con varias filas seleccionadas emite `modelo: null` | A: deshabilitarlo si hay más de una. B: documentar que se use `selectedRows` | **A** | T14 |
| D8 | Versión | A: una sola 2.2.0 con todo. B: 2.1.1 con T01 a T04 y 2.2.0 con el resto | **A**; B si urge corregir el paginador de `vue-greenborn-crud` | Z3 |
| D9 | ¿Qué consumidores se actualizan? (obligatorio preguntar, AGENTS.md) | Ver Z5 | Primero los que usan `vue-greenborn-crud` | Z5 |
| D10 | ¿Se corrigen los README desactualizados de `vue-greenborn-crud` y `vue-greenborn-flujos`? Tocar un paquete exige subir su versión y publicarlo | A: junto con su próxima versión. B: ahora, publicando un parche de cada uno | **A** | Z4 |

Sin decisiones se pueden hacer T01 a T07, T10, T14 (salvo el punto c), T15 a T17 y Z2.

## 3. Orden y paralelismo

Casi todo está en TE, que sólo puede editar **un agente a la vez**.

| Carril | Tareas, en orden | Archivos |
|---|---|---|
| A (en serie) | T01 → T02 → T03 → T04 → T05 → T06 → T07 → T08 → T09 → T10 → T11 → T12 → T13 → T14 → T17 | TE |
| B (paralelo a A) | T15 | PL |
| C (paralelo a A y B) | T16 | TR |
| D (paralelo a todos) | Z2 | `AGENTS.md`, `PAQUETES.md`, otros documentos |
| Cierre | Z1 → Z3 → Z4/Z5 | README, versión, publicación |

Dependencias reales (el resto del orden de A es sólo para no solapar TE): T06 requiere T05; T08 requiere T07; T17 requiere T15. Una tarea bloqueada por una decisión se saltea sin frenar las siguientes, salvo esas dependencias. Con varios agentes en el mismo árbol, correr `npm test` completo al cerrar cada carril: durante el trabajo ajeno puede fallar por cambios de otro.

## 4. Tareas de código

### T01 (CRÍTICA, confirmado). `applyConfig()` pisa el tamaño de página elegido
- **Hallazgo:** TE:714 asigna `pageSize` desde `config` en cada `applyConfig()`. `vue-greenborn-crud` lo llama cada vez que cambia su config (`src/components/CrudModulo.vue`, `watch(tableConfig)`), y ésta cambia con cada respuesta porque `data.paginacion` es un objeto nuevo.
- **Escenario:** en `CrudModulo`, elegir 50 filas: llegan 50, pero el selector vuelve a 25 y dice "Mostrando 1 a 25 de 100". "Siguiente" pide `page=2, pageSize=25`: repite las filas 26 a 50.
- **Cambio:** recordar el último `config.pageSize` aplicado y asignar sólo si el valor de `config` es distinto de ése.
- **Archivos:** TE, test propio.
- **Aceptación:** con `config.pageSize: 25`, elegir 50 y llamar a `applyConfig()` conserva 50 y "1 a 50"; si luego `config.pageSize` pasa a 100, `applyConfig()` aplica 100; el montaje aplica el valor inicial.

### T02 (ALTA, confirmado). Si falla la primera página del scroll infinito, se carga la segunda
- **Hallazgo:** TE:1636 pone `hasMorePages = true` antes de pedir la página 1. Si falla queda en `true`, y el observador (TE:1794) pide la 2. `loadMoreInfinite` (TE:1812) además no aplica `fields_def`.
- **Escenario:** `lazy` con scroll infinito (el valor por defecto), la primera respuesta es `{ status: false }`. Al activarse el observador se pide la página 2: desaparece el error y quedan filas sin columnas, sin las de la página 1.
- **Cambio:** en `loadLazyData`, `hasMorePages = false` al iniciar; sólo una carga correcta lo recalcula. No cambiar el valor inicial del `ref` (`true`): lo necesita el caso `lazy` con `data` inicial (`test/carga.test.js`).
- **Archivos:** TE, test propio.
- **Aceptación:** tras fallar la página 1 (por `status: false` y por excepción), `llegarAlFinal()` no hace pedidos y el error sigue visible; `refresh()` exitoso restablece el scroll infinito.

### T03 (MEDIA, confirmado). "Cargar más" reintenta según cómo falle
- **Hallazgo:** con `status: false` (TE:1826) se reintenta al volver a scrollear; con una excepción (TE:1844) `hasMorePages = false` lo impide hasta refrescar.
- **Escenario:** un corte de red momentáneo (excepción) en la página 2 deja la lista trunca; el mismo fallo informado como `status: false` se recupera.
- **Cambio:** quitar `hasMorePages.value = false` del `catch`. Sin rearmar el observador en el fallo, para no reintentar en bucle.
- **Archivos:** TE, test propio.
- **Aceptación:** en ambos casos la primera llegada al final falla, no hay pedidos automáticos, y la segunda llegada pide de nuevo la página 2 y acumula las filas.

### T04 (ALTA, confirmado). `csvFetchAll` exporta incompleto sin avisar
- **Hallazgo:** TE:1541 pide `max(totalRecords, pageSize)` con el `totalRecords` de la carga anterior, aunque `applyPendingFilters()` acabe de cambiar el filtro, y no compara lo recibido con el total.
- **Escenario:** 100 registros, `pageSize: 10`, búsqueda que deja 1. Borrar la búsqueda y pulsar CSV antes de 300 ms: pide 10 y exporta 10 de 100. También queda incompleto si el backend limita `pageSize` (leído).
- **Cambio:** tras la primera respuesta, si su total supera las filas recibidas: (1) si el total supera el tamaño pedido, repetir con `pageSize` = total; (2) si aun así faltan, el servidor limita: pedir las páginas 2 en adelante con `pageSize` = cantidad recibida en la página 1, hasta el total o una página vacía. Si al final faltan filas, no descargar y usar `reportLoadError('csv', …)`. Un fallo en cualquier pedido se informa igual. Respetar `lazyProtocol: 'legacy'` (`rows`).
- **Archivos:** TE, test propio.
- **Aceptación:** el escenario exporta 100 filas; un `list` que limita a 30 exporta las 100; un servidor que declara 100 y deja de entregar en 60 avisa y no descarga; el caso normal sigue haciendo un solo pedido.

### T05 (MEDIA, confirmado). Objetos JSON exportados y buscados como `[object Object]`
- **Hallazgo:** la tabla muestra `JSON.stringify` en columnas `json` (TE:772), pero el CSV (TE:1564), la búsqueda global (TE:604) y los filtros (TE:613-615) usan `String(v)`. Además `csvEscape` (TE:1576) no entrecomilla `\r`.
- **Escenario:** columna con `{"a":5}`: el CSV dice `[object Object]`; buscar "object" la encuentra (leído) y buscar "a" con comillas no.
- **Cambio:** función única que convierta un valor en texto (objetos que no sean `Date` con `JSON.stringify`; el resto como hoy) y usarla en los tres lugares. Entrecomillar también ante `\r`.
- **Archivos:** TE, test propio.
- **Aceptación:** el CSV contiene `"{""a"":5}"`; buscar `"a"` encuentra la fila y buscar `object` no; `a\rb` sale entre comillas; los tests de CSV existentes no cambian.

### T06 (MEDIA, confirmado). Una celda editada con `format` ordena y exporta como texto. Requiere T05
- **Hallazgo:** al confirmar, TE:1314 guarda el texto formateado en `row[field]` y el número en `row.__raw[field]`. El orden (TE:628), la búsqueda, los filtros y el CSV leen sólo `row[field]`, mientras que el editor usa `__raw` (TE:1252).
- **Escenario:** precios 100, 5 y 20 con `format: v => '$ ' + v`. Editar 100 a 7 y ordenar: 5, 20, `$ 7`. El CSV mezcla `5`, `20` y `$ 7`.
- **Cambio:** función `valorDato(row, field)` = `row.__raw?.[field]` si está definido, si no `plainValue(row[field])`; usarla en orden, búsqueda, filtros y CSV.
- **Cuidado:** el consumidor puede traer `__raw` propio (`vue-greenborn-tienda/src/admin/componentes/catalogo/TablaAdmin.vue`; allí no hay orden, búsqueda ni CSV).
- **Archivos:** TE, test propio.
- **Aceptación:** el escenario ordena 5, 7, 20 y el CSV exporta `7`; si el guardado falla, tras el rollback ordena con 100.

### T07 (MEDIA, confirmado). Respuestas viejas pisan datos nuevos fuera del modo lazy
- **Hallazgo:** `loadLazyData` descarta respuestas obsoletas con `lazySeq`. `loadData` con `api.list` sin `lazy` (TE:1683-1700) no lo hace, y vacía la selección después de la respuesta en vez de antes (como sí hace `lazy`, TE:1680). `loadData(dataOverride)` tampoco invalida una carga en vuelo.
- **Escenarios:** (a) dos `refresh()` seguidos y la primera respuesta llega última: queda la vieja. (b) `lazy` con una carga en vuelo y se reasigna `data`: al llegar la respuesta reemplaza los datos en vivo.
- **Cambio:** usar la misma secuencia en los tres caminos. Al recibir `dataOverride`: invalidar, abortar `lazyAbort` y dejar `loading` e `isLoadingMore` en `false` (los `finally` comparan la secuencia y ya no lo harían). Sin `lazy`, `clearSelection()` antes de pedir y nada después. No emitir errores tras desmontar.
- **Archivos:** TE, test propio.
- **Aceptación:** tests de (a) y (b) con promesas diferidas; el indicador de carga se apaga; una selección hecha durante la recarga sin `lazy` se conserva si la fila sigue; `rowSelected` se sigue emitiendo vacío al montar y al refrescar; `carga.test.js` sin cambios.

### T08 (MEDIA, confirmado; requiere D4 y T07). `lazy` con `data` inicial
- **Hallazgo:** `loadData()` prioriza `props.data` (TE:1668), así que `refresh()` nunca llama a `api.list`, mientras que ordenar, filtrar y paginar sí. Con paginador, `totalRecords` queda en 0.
- **Escenario:** `lazy: true, infiniteScroll: false` con `data` de 2 filas: dice "Mostrando 0 a 0 de 0" y no deja avanzar. Tras borrar un registro, `refresh()` lo vuelve a mostrar.
- **Cambio (D4 = A):** en `lazy` con `api.list`, `props.data` se usa sólo en el montaje; `refresh()` y `loadData()` sin argumentos piden a `api.list`. Si `data` trae `totalRecords` o `total`, usarlo; si no lo trae, no fijar `hasMorePages` en `false`.
- **Archivos:** TE, test propio.
- **Aceptación:** `refresh()` llama a `api.list`; con `data.totalRecords: 12` y `pageSize: 2` dice "1 a 2 de 12" y se puede avanzar; el test de `lazy` con `data` inicial sigue en verde; sin `lazy`, `refresh()` sigue usando `data`.

### T09 (MEDIA, confirmado; requiere D5). Guardado inline fallido sin aviso
- **Hallazgo:** `runInlineSave` (TE:1376) revierte y sólo registra en consola. Los fallos de carga, CSV y borrado se muestran y emiten `error`.
- **Escenario:** `inlineEditing.api` devuelve `{ status: false }`: la celda vuelve sola al valor anterior, sin mensaje ni evento.
- **Cambio (D5 = A):** emitir `error` con `{ type: 'save', message, row, field, value }` más `response` o `error`, y mostrar el aviso existente `inlineError` (se cierra a los 6 s). Con B, sólo el evento. No avisar si la tabla está desmontada.
- **Archivos:** TE, test propio.
- **Aceptación:** un evento y un aviso por fallo, con `status: false` y con excepción; la celda sigue revirtiendo; sin eventos si el guardado es correcto.

### T10 (MEDIA, confirmado). Página mostrada que no corresponde a las filas
- **Hallazgo:** `goToPage` y `onPageSizeChange` cambian `page` y `pageSize` antes de pedir; si la carga `lazy` falla no se restauran.
- **Escenario:** página 1 de 3 con 2 filas por página; falla la página 2: dice "Mostrando 3 a 4 de 6" con las filas 1 y 2.
- **Cambio:** guardar la página y el tamaño de la última carga correcta y restaurarlos si falla la carga vigente (no si fue reemplazada), sin disparar otro pedido. No aplica al scroll infinito ni a la primera carga.
- **Archivos:** TE, test propio.
- **Aceptación:** tras el fallo dice "1 a 2 de 6", sigue el error a la vista, no hay pedidos extra y "Siguiente" vuelve a pedir la página 2. Igual con el tamaño de página.

### T11 (MEDIA, confirmado; requiere D3). Filtro de una columna oculta
- **Hallazgo:** en cliente sólo se filtra por columnas visibles (TE:607); `listParams` (TE:1617) envía todos los filtros aplicados.
- **Escenario:** filtrar la columna `a` por "x" y ocultarla: en cliente reaparecen todas las filas; en `lazy` se sigue enviando `filters={"a":"x"}` sin control a la vista.
- **Cambio (D3 = A):** al ocultar una columna con filtro, borrar su valor en `columnFilters` y `appliedColumnFilters` (incluido uno pendiente de debounce), volver a la página 1 y, en `lazy`, recargar. Sin filtro no se recarga. Mismo criterio si queda oculta al aplicar preferencias.
- **Archivos:** TE, test propio.
- **Aceptación:** en ambos modos, ocultar quita el filtro y al volver a mostrarla el campo está vacío; ocultar una columna sin filtro no genera pedidos.

### T12 (MEDIA, confirmado; requiere D6). `permisos.<accion>: false` muestra el botón
- **Hallazgo:** `hasPermission` (TE:678) devuelve `true` para todo valor falso. `FlujosAdmin.vue` e `HistorialEjecuciones.vue` de `vue-greenborn-flujos` pasan `{ crear: false, … }` creyendo apagar el CRUD (además las claves correctas son `create`, `edit`, `delete`); hoy no se nota porque su `api` sólo tiene `list`.
- **Escenario:** `:permisos="{ create: false }"` y `permissionsCheck: () => false`: "Nuevo" sigue visible.
- **Cambio (D6 = A):** `if (permiso === false) return false` al principio. `undefined`, `null` y `''` siguen sin restringir.
- **Impacto revisado:** de los consumidores externos, sólo `precios/front` (`AbmPreciosComunitarios.vue`, `AbmPreciosHoy.vue`) pasa `:permisos` a la tabla, y es un array: no tiene `create`, `edit` ni `delete`, así que hoy no restringe nada y el cambio no lo afecta. Informarlo al usuario como hallazgo de ese proyecto.
- **Archivos:** TE, test propio.
- **Aceptación:** con `false` se ocultan los tres botones, y el doble click con `editOnDoubleClick` no edita; los tests de permisos existentes no cambian.

### T13 (MEDIA, confirmado; requiere D1). Formateador ignorado en columnas con tipo
- **Hallazgo:** `formatCell` (TE:755) resuelve color, json, fecha y booleano antes de mirar el formateador (TE:782). `tipoColumna` (TE:740) trata como fecha todo campo terminado en `_at` o `At`, aunque declare `type: 'text'`. El README (`valueFormatters`, `columnasHtml`) no lo menciona.
- **Escenario:** `{ field: 'activo', type: 'boolean' }` con `valueFormatters.activo`: muestra "Sí" y nunca llama al formateador.
- **Cambio (D1 = A):** aviso único por campo con `warnOnce`, sólo si hay formateador en `config` y el tipo lo ignora. Para no llenar de avisos a `vue-greenborn-crud`, que define formateadores para todo, usar `console.log` y no `console.warn`. Con B: formateador primero, y corregir y publicar antes `formateadoresCeldas` en `vue-greenborn-crud`.
- **Archivos:** TE, test propio.
- **Aceptación (A):** un mensaje por campo aunque haya muchas filas; lo mostrado no cambia; sin formateador no hay mensaje.

### T14 (BAJA; confirmado salvo indicación). Inconsistencias menores de TE
Un test por punto. Sólo el punto c requiere D7; los demás pueden hacerse igual.
- **a.** `applyConfig` (TE:711) no vuelve a las etiquetas masculinas si `gender` pasa de `'F'` a `'M'`. Asignar ambas variantes.
- **b.** `applyConfig` (TE:719) conserva los botones de fila si `buttons.rowActions` deja de existir, pero su watcher (TE:1886) los quita (leído). Unificar: se quitan.
- **c.** "Editar" con varias filas emite `modelo: null` (TE:1444). Con D7 = A, deshabilitar el botón si hay más de una seleccionada.
- **d.** Si `crud.confirmDelete` lanza en forma síncrona (TE:1486), el error escapa sin aviso; si rechaza la promesa, se informa. Invocarlo dentro de la cadena de promesas.
- **e.** Activar `infiniteScroll` después del montaje no crea el observador (sólo `onMounted`, TE:2073): la lista queda en la primera tanda. Observar `infiniteScroll` (`flush: 'post'`): crear al activar, desconectar al desactivar.
- **f.** `campos` del payload de alta y edición incluye las columnas de `extraFields.list` (TE:1443, 1746), aunque el README las separa por acción. Excluirlas, y quitar la rama `'list'` de `crudPayload`, que nunca se usa.
- **g.** `defaultColumnProps` (TE:1759) pisa las propiedades de cada columna en vez de ser un valor por defecto. Aplicarlo como `{ ...dcp, ...c }` y **antes** de `processColumns` (`getProcessFieldDef` completa `sortable`, y después ya no habría nada que completar). Sin usos en los consumidores revisados.
- **h.** Pasar un array en `data` (el tipo de la prop lo admite, TE:269) no muestra nada ni avisa. Dejar sólo `Object` y registrar un error si `data` no trae `rows`.
- **Archivos:** TE, test propio.
- **Aceptación:** los escenarios descritos dan el resultado indicado; `interaccion.test.js` y `datos.test.js` sin cambios.

### T15 (ALTA, confirmado). `greenbornDataPipeline`: subcolumnas vacías y formateador aplicado dos veces
- **Hallazgo:** (a) `getCamposJSONyFieldDef` (PL:29) crea columnas `campo.sub`, pero nadie escribe `row['campo.sub']`: siempre muestran "-". (b) `processRows` (PL:98) modifica las filas recibidas; con `data` en cliente, `refresh()` reprocesa las mismas y vuelve a aplicar `formatter`.
- **Escenarios:** (a) `{ field: 'd', isJson: true }` con `'{"a":5}'`: la columna `d.a` muestra "-". (b) `formatter: v => '$' + v` sobre `5`: `$5` y, tras `refresh()`, `$$5`.
- **Cambio:** `processRows` devuelve un array nuevo con copias superficiales y no toca las originales ni sus valores anidados; en cada copia escribe las subclaves con el mismo criterio que `getCamposJSONyFieldDef` (omite objetos, admite arrays), sin pisar una propiedad existente. Las funciones exportadas conservan su firma.
- **Efecto a informar para Z1:** la edición inline ya no modifica las filas originales de `data` cuando se usa este pipeline.
- **Archivos:** PL, test propio.
- **Aceptación:** `d.a` muestra `5`; dos `refresh()` mantienen `$5`; el array y las filas recibidos no cambian; los estilos por fila y celda siguen funcionando.

### T16 (MEDIA, confirmado). Los clicks dentro del editor inline actúan sobre la fila
- **Hallazgo:** el `<input>` del editor (TR:35) no detiene `click` ni `dblclick`, que llegan al `<tr>` (TR:7-8).
- **Escenario:** con el editor abierto, un click para mover el cursor alterna la selección. Doble click para elegir una palabra emite `rowDoubleClick` y, con `editOnDoubleClick`, abre el modal.
- **Cambio:** agregar `@click.stop` y `@dblclick.stop` al `<input>`.
- **Archivos:** TR, test propio.
- **Aceptación:** ninguno de los dos emite `rowSelected`, `rowDoubleClick` ni `editRequest`; fuera del editor nada cambia.

### T17 (MEDIA, confirmado; requiere T15). Las subcolumnas JSON dependen de la primera fila
- **Hallazgo:** TE:1716 pasa sólo `rowsArr[0]` a `processFields`. Si cambia la primera fila, cambia la firma de columnas (TE:1738) y se pierde el estado de la sesión que no esté guardado.
- **Escenario:** sin prop `id`, ocultar `id`; llega `data` cuya primera fila tiene `{"b":5}` en vez de `{"a":5}`: `id` reaparece y `d.a` desaparece, aunque otras filas lo tengan (esto último, leído).
- **Cambio:** pasar `rowsArr` como tercer argumento de `processFields` (aditivo) y que `greenbornDataPipeline` reúna las subclaves de todas las filas. En `applyColumns`, si cambian los campos y no hay preferencias guardadas, conservar ocultas, orden y anchos de los campos que siguen.
- **Archivos:** TE, PL, test propio.
- **Aceptación:** con subclaves distintas por fila aparecen todas; el escenario conserva `id` oculta; un `processFields` propio de dos argumentos sigue funcionando; `columnas.test.js` sin cambios.

## 5. Tareas de documentación, versión y publicación

### Z1 (MEDIA). README y demo del paquete. Después de las T; requiere D2
- **Archivos:** `vue-table-editor/README.md`; `vue-table-editor/src/demo/escenarios/Errores.vue` (texto de T03).
- **Cambios:**
  - README:25-26 dice que la 2.1.0 no está publicada (lo está desde el 2026-12-28) y así quedó en npm. Quitar el estado de publicación en vez de actualizarlo, para que no vuelva a envejecer.
  - Nueva sección "Cambios de comportamiento en la 2.2.0", con lo informado por cada T. Documentar el evento `error` `save` (T09) y, según D1, D2, D3, D4, D6 y D7, el comportamiento elegido.
  - Qué opciones requieren `applyConfig()` (D2), y que `pageSize` no pisa la elección del usuario (T01).
  - `valueFormatters` no se llama con valores vacíos (muestra "-") ni, según D1, en columnas con tipo.
  - El CSV y la búsqueda usan el dato y no el texto mostrado: "Sí", la fecha local o lo que devuelva un formateador no se exportan ni se encuentran.
  - En `rowActionsMode: 'toolbar'`, `onClick` recibe una fila si hay una seleccionada y un array si hay varias.
  - Sin `lazy`, `api.list` se llama sin argumentos: `({ page }) => …` falla.
  - La vista móvil no ofrece filtros por columna, orden ni "marcar todo".
  - `min` también vale para `currency` (README:370 dice "estos dos").
  - Campos de `BtnConfig` (`getLabel`, `isDisabled`, `class`), que también se aceptan como objeto plano. `filterable` y `editable`, que completa `getProcessFieldDef`, no tienen efecto en la tabla.
- **Aceptación:** cada afirmación se contrasta con el código final; `grep -n "sin publicar" vue-table-editor/README.md` no da resultados; `npm run build` compila (`dist` está ignorado por git).

### Z2 (MEDIA). Documentación del monorepo. Paralela a todo
- **Archivos y cambios:**
  - `AGENTS.md:83`: el paquete figura como `vue-table-editor`, sin `@greenborn/`. `AGENTS.md:112`: lista como pendientes `vue-greenborn-flujos` 0.5.0 y `vue-greenborn-crud` 0.4.2 "sin workflow"; ya se publicaron 0.6.0 y 0.5.0, y el workflow existe. Dejar sólo `vue-greenborn-tienda` 0.2.2.
  - `PAQUETES.md:48-49,61`: `vue-greenborn-crud` figura 0.4.2 (es 0.5.0) y `vue-greenborn-flujos` 0.5.0 (es 0.6.0), ambos "sin publicar". Corregir también la mención en la fila de la tienda.
  - `docs/PLAN_RENDIMIENTO_TABLE_EDITOR.md:3,7,9`: dice "sin commitear" y "sin publicar"; está hecho, commiteado y publicado en la 2.1.0. Corregir sólo el estado.
  - `.opencode/skills/init-frontend-vuejs/SKILL.md:73,772-830,1106`: usa el nombre sin scope y una API inexistente (`columns`, `total`, `actions`, `@load`, `@action`). Reescribir la sección a partir del README (`api`, `config`, `data: { rows, fields_def }`, `@greenborn/vue-table-editor/style.css`).
  - `PROYECTOS_PAQUETES_GREENBORN.md:184,195` (ignorado por git): `sgi-frontend` y `sgi-frontend-clientes` figuran con ^1.5.0 y usan ^2.1.0. La columna "Versión actual" de todas las filas del paquete dice 2.0.0.
- **Aceptación:** versiones contrastadas con cada `package.json` y con `npm view <paquete> version`; ningún código modificado.

### Z3 (obligatoria). Versión y publicación. Después de Z1; requiere D8 y autorización del usuario
1. Preguntar qué consumidores actualizar (D9) antes de seguir: es regla de `AGENTS.md`.
2. `cd vue-table-editor && npm version 2.2.0 --no-git-tag-version` (actualiza `package.json` y `package-lock.json`).
3. `npm test` y `npm run build` en verde. Además, `npm test` en `vue-greenborn-crud` y `vue-greenborn-flujos`, que lo usan por `file:`, y en `vue-greenborn-tienda`.
4. Prueba manual de la demo (`npm run dev`, puerto 5175, sólo si está libre y el usuario lo autoriza): Errores, Infinito, Edición y Columnas.
5. Con autorización, comitear y publicar: `vue-table-editor/publicar.sh --dry-run` y, sin problemas, `vue-table-editor/publicar.sh`. Crea el tag `vue-table-editor-v2.2.0`, que dispara `publish-vue-table-editor.yml` (OIDC). **Sin tokens de npm.**
6. Confirmar con `npm view @greenborn/vue-table-editor version`. Actualizar la versión en `PAQUETES.md` y `PROYECTOS_PAQUETES_GREENBORN.md`, y regenerar con `node scripts/publicaciones.mjs doc`.
- **Aceptación:** npm informa 2.2.0, el workflow termina bien y `docs/PUBLICACION.md` dice "Al día".

### Z4 (BAJA; requiere D10). Paquetes consumidores del monorepo
- `vue-greenborn-crud/README.md:21` dice 0.4.2 sin publicar y es 0.5.0 publicada. `vue-greenborn-flujos/README.md:7-8,13` dice 0.5.0 y es 0.6.0 publicada.
- `vue-greenborn-crud/src/composables/useCrud.js`: con `pk` distinta de `id` no pasa `trackBy`, así que la selección se pierde al recargar (leído). Agregar `trackBy: pk`.
- `vue-greenborn-flujos`, `FlujosAdmin.vue` e `HistorialEjecuciones.vue`: quitar o corregir las claves de `permisos` (ver T12).
- `vue-greenborn-tienda/.../TablaAdmin.vue`: el comentario sobre el doble envío del guardado pendiente ya no describe a la 2.1.0. Revisar si `enCurso` sigue haciendo falta.
- Cada paquete tocado: tests, subir versión y publicar con su workflow. Para que T01 llegue a los usuarios de `vue-greenborn-crud` conviene exigir `vue-table-editor` ^2.2.0 en su peer.

### Z5 (requiere D9 y Z3). Consumidores externos
| Proyecto (en `/media/debian/Datos_EX4/Trabajo`) | Declarada | Nota |
|---|---|---|
| `Greenborn/sistema-gestion-interno/sgi-frontend` y `sgi-frontend-clientes` | ^2.1.0 | Actualización directa |
| `Greenborn/precios/front` | ^1.5.0 | 1.x a 2.x. Pasa un array en `:permisos`, sin efecto (ver T12) |
| `Greenborn/mercado_pago_iot/frontend` | ^1.5.0 | 1.x a 2.x. Usa `csvFetchAll` (T04) y formateadores con HTML |
| `Greenborn/profesionales.top/frontend` | ^1.4.9 | 1.x a 2.x |
| `Greenborn/test_desarrollo_agentes/frontend` | ^1.5.0 | 1.x a 2.x |
| `Lab/ocr_para_bots/front_train` | ^1.5.0 | 1.x a 2.x |

De 1.x a 2.x, los formateadores con HTML deben listarse en `columnasHtml` (guía en el README). Una tarea por proyecto, siguiendo sus propias reglas, y sólo los que elija el usuario.

## 6. Sospechas y puntos no incluidos

- Sin reproducir: "marcar todo" quedaría tildado con la tabla vacía (TE:912); el indicador de carga se desplazaría con el contenido si la tabla está scrolleada (`.te-loading-overlay`); al cambiar de página no se vuelve arriba, mientras que el scroll infinito en cliente sí lo hace al ordenar o filtrar (TE:1895).
- Dos pestañas, o dos adaptadores con la misma clave, se pisan las preferencias: `guardarValores` escribe una copia leída al montar (leído, `preferenciasAdapter.js`).
- El CSV no neutraliza celdas que empiezan con `=`, `+`, `-` o `@` (confirmado que salen tal cual). Es un riesgo de inyección de fórmulas; corregirlo altera datos legítimos y necesita una decisión aparte.
- `lazyProtocol: 'legacy'` envía `matchMode: 'contains'` también para filtros `select`, que en cliente comparan el valor exacto. Está documentado; depende de los backends.
- No se revisó: comportamiento en navegador real (táctil, Firefox, Safari), accesibilidad, rendimiento, `bench/`, compatibilidad con Vue 3.3, ni el uso detallado en cada vista de los consumidores externos (sólo búsquedas de texto).

## 7. Estado (lo actualiza el coordinador)

Estados: pendiente, en curso, hecha, descartada, bloqueada (Dn).

| Tarea | Severidad | Estado | Agente / fecha | Tests | Notas |
|---|---|---|---|---|---|
| T01 | Crítica | hecha | Sonnet, 2027-01-01 | | |
| T02 | Alta | hecha | Sonnet, 2027-01-01 | | |
| T03 | Media | hecha | Sonnet, 2027-01-01 | | |
| T04 | Alta | hecha | Sonnet, 2027-01-01 | | |
| T05 | Media | hecha | Sonnet, 2027-01-01 | | |
| T06 | Media | hecha | Sonnet, 2027-01-01 | | Requiere T05 |
| T07 | Media | hecha | Sonnet, 2027-01-01 | | |
| T08 | Media | hecha | Sonnet, 2027-01-01 | | Requiere T07 |
| T09 | Media | hecha | Sonnet, 2027-01-01 | | |
| T10 | Media | hecha | Sonnet, 2027-01-01 | | |
| T11 | Media | hecha | Sonnet, 2027-01-01 | | |
| T12 | Media | hecha | Sonnet, 2027-01-01 | | |
| T13 | Media | hecha | Sonnet, 2027-01-01 | | |
| T14 | Baja | hecha | Sonnet, 2027-01-01 | | Sólo el punto c espera D7 |
| T15 | Alta | hecha | Sonnet, 2027-01-01 | | |
| T16 | Media | hecha | Sonnet, 2027-01-01 | | |
| T17 | Media | hecha | Sonnet, 2027-01-01 | | Requiere T15 |
| Z1 | Media | hecha | Sonnet, 2027-01-01 | | Después de las T |
| Z2 | Media | hecha | Sonnet, 2027-01-01 | | |
| Z3 | Obligatoria | pendiente | | | Requiere autorización |
| Z4 | Baja | bloqueada (D10) | | | |
| Z5 | Según D9 | bloqueada (D9) | | | Después de Z3 |

| Decisión | Respuesta | Fecha |
|---|---|---|
| D1 a D10 | recomendación de cada una (D8 = A: 2.2.0) | 2027-01-01 |
