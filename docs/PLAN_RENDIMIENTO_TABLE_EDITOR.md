# Plan de mejoras de rendimiento: `@greenborn/vue-table-editor`

Fecha: 2026-12-27. Estado: **F0 a F4 hechas** (2026-12-27), sin commitear. Las medidas de layout de F0 a F3 se tomaron sin el CSS del componente (ver F4). La 2.1.0 base ya está commiteada y sin publicar en npm (última publicada: 2.0.0).

## 1. Contexto

- El relevamiento y las mediciones se hicieron sobre la versión 2.0.0. Después apareció la 2.1.0, hoy commiteada (selección limitada a filas visibles, validación de números en la edición inline). **Las mediciones no se repitieron sobre la 2.1.0.**
- Las referencias `archivo:línea` corresponden a la 2.1.0 anterior a F1. Salvo aclaración, son de `vue-table-editor/src/components/TableEditor.vue`.
- La 2.1.0 se commiteó antes de empezar; las fases F0 a F4 están sin commitear sobre ella.

### Cómo se midió

Chromium headless, Vue 3.5.40 en modo producción, 12 columnas, medianas, en un escritorio de 16 hilos (en celulares los tiempos serán mayores). "Script" es JS y render de Vue; "layout" es estilo y layout forzado. Los scripts de medición eran temporales y **no se conservaron**: hay que rehacerlos (tarea F0).

### Uso en los consumidores

- La mayoría de las tablas usa `lazy: true`, que activa el scroll infinito por defecto, y pocas lo desactivan. **El DOM que crece sin límite es el caso habitual.**
- `inlineEditing` se usa muy poco.

### Problema principal

Toda la tabla es un solo componente, así que cualquier cambio de estado vuelve a renderizar todas las filas y celdas. Con 25 filas no se nota (unos 3 ms), con 200 consume un cuadro de 60 fps (unos 15 ms) y con 1000 se siente trabado (unos 70 ms).

## 2. Hallazgos

| # | Hallazgo | Impacto | Evidencia | Esfuerzo | Riesgo | Fase |
|---|---|---|---|---|---|---|
| H1 | Re-render completo ante cualquier interacción | Alto | Medido | Medio | Bajo a medio | F2 |
| H2 | Sin virtualización | Alto | Medido | Alto | Bajo si es opcional | F4 |
| H3 | El debounce no posterga el filtrado en cliente | Alto con miles de filas | Medido | Bajo | Bajo | F1 |
| H4 | Control de redimensionado en cada celda | Alto en montaje y orden | Medido | Bajo a medio | Bajo a medio | F2 |
| H5 | Orden y filtro sobre proxies profundos | Medio; alto desde ~10.000 filas | Medido | Bajo (5a) / medio (5b) | Bajo (5a) / alto (5b) | F1 |
| H6 | La primera carga espera las preferencias | Medio (tiempo percibido) | Medido | Bajo a medio | Bajo a medio | F3 |
| H7 | La medición de la columna de acciones fuerza layout | Medio | Render extra medido; resto deducido | Bajo | Bajo | F1 |
| H8 | Trabajo repetido por celda | Medio-bajo | Mayormente deducido | Bajo | Bajo | F1 / F2 |
| H9 | Puntos menores | Bajo o puntual | Deducido | Bajo | Bajo a medio | F1 / F3 |

### H1. Re-render completo

**Dónde:** el `<tr>` de datos (`:230`) y la tarjeta móvil (`:66`) están en el mismo componente que el resto del template.

**Disparadores:** selección, `inlineEditValue`, `globalFilterValue`, `columnWidths` en cada `pointermove` (`:960`), `dropSide` / `dragOverField` (`:999`) y `colsDropdownOpen` (`:30`).

Script en ms, actual → prototipo con la fila como componente hijo:

| Acción | 25 filas | 200 filas | 1000 filas |
|---|---|---|---|
| Seleccionar fila | 2,9 → 1,0 | 16,1 → 1,3 | 74,8 → 2,6 |
| Tecla en la edición inline | 2,8 → 0,4 | 16,7 → 0,5 | 79,3 → 0,4 |
| Confirmar la edición inline | 3,8 → 1,5 | 25,7 → 2,0 | 75,7 → 2,7 |
| Tecla en la búsqueda global (lazy) | - | 15,4 → 1,3 | 63,1 → 1,7 |
| `pointermove` al redimensionar | 3,6 → 0,7 | 14,4 → 0,8 | 74,6 → 2,0 |
| `dragover` al reordenar | - | 13,8 → 1,0 | 67,4 → 1,6 |
| Abrir el selector de columnas | - | 16,6 → 2,3 | 67,0 → 2,5 |

**Cambio:** componente interno `TableRow.vue` que reciba la fila, los indicadores de selección y resaltado, el campo en edición y un objeto de contexto estable. Lo mismo para la tarjeta móvil. El DOM y las clases no cambian.

**Contras medidos:** el montaje de 1000 filas pasa de 291 a 338 ms, y "marcar todo" de 68 a 118 ms. H4 compensa el del montaje.

**Cuidado:** hoy `btn.isVisible()`, `btn.isDisabled()`, `getLabel()` y los `valueFormatters` se reevalúan en cada render. Si un consumidor lee ahí estado **no reactivo**, la fila dejaría de refrescarse. Hay que revisarlo en los consumidores y avisarlo en el README.

**Descartado:** `v-memo`, porque la edición inline muta `row[field]` sin cambiar la identidad de la fila y la celda no se actualizaría.

### H2. Sin virtualización

**Dónde:** `displayRows` (`:612-619`) y la acumulación de páginas (`:1503`).

- 1000 filas con edición inline son unos 64.000 elementos: montaje de 291 ms de script y 661 ms de layout; ordenar, 173 + 507 ms.
- Lazy infinito con páginas de 50: seleccionar sube de 33 ms (550 filas) a 73 (1050) y 110 (1550); el layout por página, de 29 a 46 ms.
- Deducido: cada página repinta las anteriores, así que el costo acumulado es cuadrático.

**Cambio:** `config.virtualScroll`, **opcional y apagado por defecto**, con filas de altura fija y espaciadores.

**Cuidados:** rayado con `nth-child`, formateadores HTML de alto variable, contenedores sin altura (scrollea la página), Ctrl+F y la conciliación de la selección de la 2.1.0, que se basa en `displayRows` (las filas virtualizadas fuera de pantalla deben seguir contando como visibles).

### H3. Debounce que no posterga

**Dónde:** `:46-47`, `:219`, `filteredRows` (`:572`) y los timers (`:893-913`). El `v-model` cambia el filtro al instante; el timer solo posterga `page = 1` y la carga lazy.

- Por tecla, con página de 25: 19 ms con 5.000 filas y **95 ms con 20.000**.
- Hasta que vence el timer (300/400 ms) se ve la página anterior sobre el resultado nuevo.

**Cambio:** separar el texto del input del valor aplicado, y aplicar valor y página juntos al vencer el timer (en los `select`, de inmediato). El filtrado se verá unos 200-300 ms después de tipear.

### H4. Un `te-resize-handle` por celda

**Dónde:** `:277` (celdas de datos) y `src/styles/table-editor.css:65-66`. Con 1000×12 son 12.000 `div` extra, cada uno con 3 listeners.

| | Con handle | Sin handle |
|---|---|---|
| Layout del montaje, 1000 filas | 676 ms | 382 ms |
| Layout del montaje, 200 filas | 115 ms | 77 ms |
| Layout al ordenar, 1000 filas | 567 ms | 355 ms |

**Cambio:** depende de la decisión D1.
- Quitar el handle de las celdas y dejarlo en el encabezado (esfuerzo bajo, cambia una función visible).
- O un único listener delegado en `<tbody>` que detecte la cercanía al borde (`onResizeStart`, `:937`, ya comprueba los 11 px) y dibujar la línea con CSS (esfuerzo medio).

### H5. Orden y filtro sobre proxies profundos

**Dónde:** `rows = ref([])` (`:396`) y `filteredRows` (`:572-607`). Cada lectura `row[campo]` pasa por un proxy, y `toLowerCase()` y `localeCompare` se ejecutan en cada comparación.

| 20.000 filas | Actual | Filas sin proxy (`markRaw`) |
|---|---|---|
| Tecla de búsqueda | 95 ms | 44 ms |
| Ordenar texto | 95 ms | 35 ms |
| Ordenar número | 80 ms | 28 ms |

Que el consumidor use `shallowRef` no ayuda (88-91 ms): el componente vuelve a envolver los datos.

- **5a (se hace):** separar filtro y orden en dos `computed`, precalcular la clave de orden una vez por fila y usar `Intl.Collator`. Prueba aislada con 20.000 textos: 42 → 29 ms.
- **5b (no se hace por ahora):** `shallowRef` + `toRaw`. Rompe la reactividad de `row[field] = ...`, de `afterEdit(row)` y de los consumidores que mutan filas, y cambia la identidad de las filas emitidas. Solo como opción o versión mayor.

### H6. La primera carga espera las preferencias

**Dónde:** `:1600-1605`. `await fetchMisPreferencias()` bloquea `loadData()`. Con un adaptador que tarda 300 ms, la primera fila aparece a los 309 ms, contra 54 ms sin demora. Afecta a adaptadores que consultan al servidor.

**Cambio:** pedir preferencias y datos en paralelo, y esperar las preferencias solo antes de aplicar columnas. Evitar el parpadeo de columnas y que un guardado temprano pise las preferencias.

### H7. Medición de la columna de acciones

**Dónde:** `:1542-1545` y `measureActionsColumn` (`:1577`). Cada cambio de `displayRows` lee `scrollWidth` de todos los `.te-actions-wrap`. Al montar provoca un render completo extra (3 actualizaciones contra 2, con 200 filas y 3 acciones).

**Cambio:** `isVisible` y `getLabel` no reciben la fila, así que alcanza con medir la primera fila y repetir solo si cambian los botones.

### H8. Trabajo repetido por celda

- `v-html` en todas las celdas (`:87`, `:271`) aunque el contenido sea texto. Usando interpolación cuando no hay HTML, el script de montaje baja de 278 a 250 ms (1000 filas) y de 62 a 50 (200), medido. Las columnas `color`, `columnasHtml` y `escaparHtml=false` siguen necesitando `v-html`. Cuidar el escape.
- `getInlineEditCfg(col)` se llama varias veces por celda (`:260`, `:272`), y `unwrapCell` crea un objeto en cada llamada. El tipo de columna se vuelve a deducir en cada celda (`formatCell`, `:711`). Precalcular un descriptor por columna.
- `normalizeIcon` recrea el objeto `aliases` en cada llamada (`src/core/icons.js:46`). Sacarlo a constante y cachear el SVG por nombre.
- El lápiz de edición es `button` + `span` + SVG por celda editable (`:272-275`). Podría ser un ícono CSS.

### H9. Puntos menores

| Punto | Dónde | Cambio | Riesgo |
|---|---|---|---|
| Borrado múltiple en serie | `:1227-1229` | Paralelizar con límite | Medio si el backend asume orden |
| CSV como `data:` URI | `:1274` | `Blob` + `URL.createObjectURL` | Bajo |
| Pedidos lazy obsoletos sin cancelar | `loadLazyData` (`:1328`) | `AbortSignal` como segundo argumento de `list` (aditivo) | Bajo |
| `watch` profundo sobre `rowActions` | `:1550-1553` | Revisar si hace falta `deep` | Bajo |
| Redimensionado | `:957-961` | Acumular `pointermove` con `requestAnimationFrame` (el layout sigue costando 42-53 ms con 1000 filas aun con H1) | Bajo |

La indexación de todas las filas en `rebindSelection`, detectada en la 2.0.0, **ya no existe en la 2.1.0**: `reconcileSelection` (`:772`) retorna temprano sin selección. No requiere tarea.

### Sin problemas

- **Fugas:** ninguna relevante; listeners, observer y timers se limpian al desmontar. Detalle: desmontar durante un redimensionado deja `te-resizing` y el cursor en `<body>` (se corrige en F1).
- **Claves de `v-for`:** correctas; solo el respaldo por índice es frágil, para filas sin id.
- **Peso:** sin dependencias aparte de Vue; 46 KB minificado / 14,7 KB gzip de JS y 3,5 KB gzip de CSS (2.0.0).
- **Formato de fechas:** 0,7 µs por llamada; no vale la pena cachear.

## 3. Fases

### F0. Base para medir y no romper

- [x] Tests de selección (incluida la conciliación de la 2.1.0), edición inline con rollback, acciones de fila y toolbar, filtro, orden, paginación, scroll infinito y actualización en vivo. 111 tests en `vue-table-editor/test/` (`npm test`); los de acciones, filtro, paginación, scroll infinito y parte de la actualización en vivo están en `interaccion.test.js`.
- [x] Benchmark reproducible dentro del paquete (25, 200, 1000 y 20.000 filas; 12 columnas): `npm run bench` (`bench/main.js` y `bench/run.mjs`; no se publica).
- [x] Línea base sobre la 2.1.0.

#### Línea base (2.1.0, 2026-12-27)

> El benchmark no cargaba la hoja de estilos: las cifras de layout (y en menor medida las de script) de F0 a F3 no
> representan la tabla con su CSS. Las corregidas están en los resultados de F4.

Entorno: Chromium 154 headless (ventana 1366×768), Vue en modo producción, Node 24.13, AMD Ryzen 7 5700G (16 hilos). `npm run bench -- --json` da los valores sin redondear; `CHROMIUM=<ruta>` cambia el navegador.

Condiciones: 12 columnas, todas con edición inline, 3 acciones de fila, selección múltiple y alto de tabla de 600 px. Medianas (15 muestras con 25 y 200 filas, 7 con 1000, 9 en las tablas paginadas), descartando la primera. "Layout" es estilo y layout, incluido el que el componente fuerza al medir la columna de acciones y al enfocar el editor; no incluye pintado. La búsqueda usa textos que solo coinciden en la última columna (recorre las 12).

Estos valores **no son comparables uno a uno** con las tablas de la sección 2 (otra configuración: aquí hay unos 114.000 elementos con 1000 filas, contra 64.000). Las fases se comparan contra esta línea base, medida en la misma máquina. Entre corridas la variación observada llega a ~10 %.

Todas las filas renderizadas (ms, script / layout):

| Acción | 25 filas | 200 filas | 1000 filas |
|---|---|---|---|
| Montaje | 19,6 / 26,4 | 147,9 / 214,5 | 792,8 / 1119,0 |
| Seleccionar fila | 2,4 / 0,1 | 18,1 / 0,1 | 117,1 / 0,1 |
| Marcar todo | 2,3 / 0,1 | 19,0 / 1,0 | 114,0 / 4,4 |
| Abrir edición inline | 3,2 / 4,4 | 19,8 / 31,3 | 116,4 / 158,0 |
| Tecla en la edición inline | 2,8 / 0,5 | 17,8 / 2,5 | 112,8 / 12,6 |
| Confirmar edición inline | 3,5 / 3,9 | 17,9 / 28,5 | 107,8 / 139,6 |
| `pointermove` al redimensionar | 3,1 / 4,1 | 17,8 / 29,7 | 115,9 / 152,5 |
| `dragover` al reordenar | 2,2 / 0,4 | 16,7 / 2,2 | 107,9 / 14,2 |
| Abrir selector de columnas | 3,2 / 0,4 | 17,8 / 0,4 | 108,9 / 0,4 |
| Ordenar texto | 5,7 / 12,0 | 35,1 / 100,8 | 211,5 / 537,0 |
| Ordenar número | 5,4 / 13,5 | 35,3 / 99,6 | 203,6 / 506,1 |
| Tecla en la búsqueda global | 2,6 / 0,2 | 18,0 / 0,5 | 125,4 / 1,4 |
| Tecla en la búsqueda global (lazy) | 2,3 / 0,2 | 16,3 / 0,3 | 109,5 / 0,3 |

Modo cliente con página de 25 (ms, script / layout):

| Acción | 1000 filas | 20.000 filas |
|---|---|---|
| Montaje | 16,2 / 23,9 | 16,4 / 24,0 |
| Tecla en la búsqueda global | 6,4 / 0,3 | 83,8 / 0,3 |
| Ordenar texto | 17,5 / 13,4 | 101,0 / 12,4 |
| Ordenar número | 15,6 / 12,1 | 101,2 / 12,3 |

Sin medir: scroll infinito (acumulación de páginas), demora de la primera carga con preferencias lentas (H6), vista móvil, memoria, pintado y dispositivos móviles. El montaje no incluye el costo de crear los datos.

Al hacer F1 (H3) la tecla de búsqueda dejará de filtrar: habrá que sumar al benchmark la medición de la aplicación del filtro al vencer el debounce.

### F1. Mejoras rápidas, riesgo bajo

- [x] H3: separar valor tipeado y valor aplicado.
- [x] H5a: dos `computed`, clave de orden precalculada, `Intl.Collator`.
- [x] H7: medir solo la primera fila.
- [x] H8: descriptor por columna y caché de íconos.
- [x] H9: CSV con `Blob`, limpieza del redimensionado al desmontar.

#### Resultados de F1 (2026-12-27)

Misma máquina y condiciones que la línea base; una corrida (`npm run bench`). Tests: 111 antes, 121 después (nuevos en
`test/rendimiento.test.js`; `interaccion` y `seleccion` ahora esperan el debounce y `datos` lee el CSV desde el `Blob`).

Valores en ms de script, línea base → F1:

| Acción | 25 filas | 200 filas | 1000 filas |
|---|---|---|---|
| Montaje (script) | 19,6 → 16,3 | 147,9 → 108,2 | 792,8 → 642,0 |
| Montaje (layout) | 26,4 → 23,6 | 214,5 → 186,3 | 1119,0 → 1073,4 |
| Seleccionar fila | 2,4 → 2,0 | 18,1 → 13,9 | 117,1 → 86,2 |
| Tecla en la edición inline | 2,8 → 2,0 | 17,8 → 13,2 | 112,8 → 98,3 |
| `pointermove` al redimensionar | 3,1 → 2,0 | 17,8 → 13,9 | 115,9 → 84,3 |
| Ordenar texto | 5,7 → 4,3 | 35,1 → 31,4 | 211,5 → 184,4 |
| Ordenar número | 5,4 → 4,3 | 35,3 → 30,9 | 203,6 → 183,9 |
| Tecla en la búsqueda global | 2,6 → 2,0 | 18,0 → 13,4 | 125,4 → 87,3 |
| Aplicar el filtro al vencer el timer (nueva) | 2,1 | 15,6 | 91,4 |

Modo cliente con página de 25 (script):

| Acción | 1000 filas | 20.000 filas |
|---|---|---|
| Tecla en la búsqueda global | 6,4 → 1,7 | 83,8 → 2,0 |
| Aplicar el filtro al vencer el timer (nueva) | 4,7 | 86,4 |
| Ordenar texto | 17,5 → 15,2 | 101,0 → 52,8 |
| Ordenar número | 15,6 → 14,4 | 101,2 → 28,0 |

- El costo de filtrar con 20.000 filas no bajó (sigue en unos 86 ms, una vez por pausa y ya no por tecla); bajarlo
  requiere 5b.
- Con todas las filas renderizadas, cualquier cambio de estado todavía repinta todo (F2); la meta de menos de 5 ms no
  aplica a F1.
- H8 quedó en F1 con el descriptor por columna (tipo e `inlineEditing`), `cellStyle` sin objeto intermedio y la caché de
  íconos; la interpolación sin `v-html` sigue en F2.

### F2. Cambio principal

- [x] H1: `TableRow.vue` y tarjeta móvil (`TableCard.vue`).
- [x] H4: listener delegado (D1).
- [x] H8: interpolación en celdas sin HTML.
- [x] H9: `requestAnimationFrame` en el redimensionado.
- [x] Revisar consumidores que dependan del re-render completo y documentarlo en el README.

#### Resultados de F2 (2026-12-27)

Misma máquina y condiciones; una corrida (`npm run bench`, que ahora ejecuta el `requestAnimationFrame` del
redimensionado dentro de la muestra). Tests: 121 antes, 133 después (`test/filas.test.js`).

Script / layout en ms, línea base → F2:

| Acción | 25 filas | 200 filas | 1000 filas |
|---|---|---|---|
| Montaje | 19,6 / 26,4 → 16,0 / 18,8 | 147,9 / 214,5 → 74,1 / 156,4 | 792,8 / 1119,0 → 421,0 / 777,9 |
| Seleccionar fila (script) | 2,4 → 0,7 | 18,1 → 0,9 | 117,1 → 2,4 |
| Marcar todo (script) | 2,3 → 2,5 | 19,0 → 15,3 | 114,0 → 86,7 |
| Tecla en la edición inline (script) | 2,8 → 0,2 | 17,8 → 0,3 | 112,8 → 0,3 |
| `pointermove` al redimensionar (script) | 3,1 → 0,6 | 17,8 → 0,7 | 115,9 → 2,0 |
| `dragover` al reordenar (script) | 2,2 → 0,5 | 16,7 → 0,6 | 107,9 → 1,8 |
| Ordenar texto | 5,7 / 12,0 → 2,4 / 10,5 | 35,1 / 100,8 → 16,6 / 89,5 | 211,5 / 537,0 → 86,9 / 454,9 |
| Tecla en la búsqueda global (script) | 2,6 → 0,4 | 18,0 → 0,7 | 125,4 → 2,0 |

- Se cumple el criterio con 1000 filas: seleccionar, tipear y redimensionar cuestan menos de 5 ms de **script** y el
  montaje es más rápido que la línea base. El **layout** no entra en el criterio y sigue caro: unos 118 ms por cuadro
  al redimensionar y 132 ms al abrir o confirmar la edición (F4).
- Chromium headless con mouse y táctil reales: arrastre desde celdas de datos y encabezado, y mismo árbol de elementos
  que antes de F2 (salvo las asas de las celdas) en tabla, filtros, grupos, `escaparHtml=false`, modo toolbar, sin
  selección y vista móvil. Sin probar en un dispositivo físico ni en Firefox o Safari.
- Los listeners delegados se registran de forma nativa (directiva `vResizeEdge`): con `@click.capture` en el `tbody`,
  Vue descartaba el click de un botón recién renderizado si llegaba en el mismo milisegundo.
- Las filas reciben un contador que sube con cada carga de datos, para repintar aunque el objeto de la fila sea el mismo.
- Consumidores (7, solo lectura): sus callbacks leen la fila o estado reactivo. Excepciones, en `mercado_pago_iot`:
  `formatRelativeTime` (`DispositivosListView`) e `isUsuarioActivo` (`UsuariosListView`) dependen del reloj y dejan de
  recalcularse con cada interacción; se actualizan al recargar. En `sgi-frontend` (`ClienteFormModal`) `inputCuota` lee
  con `toRaw`, sin efecto visible porque el campo conserva lo escrito. Además, `ocr_para_bots/front_train`
  recolorea `.te-resize-handle` en su tema oscuro: al actualizar debe definir también `--te-resize-line`.

### F3. Carga y red

- [x] H6: preferencias y datos en paralelo.
- [x] H9: `AbortSignal` en `list` (modo lazy).
- Borrado en paralelo (opcional): **no se hace**.

#### Resultados de F3 (2026-12-27)

Misma máquina; `npm run bench -- --primera` (ms desde el montaje hasta la primera fila, 25 filas en lazy, mediana de 7).
Tests: 133 antes, 140 después (`test/carga.test.js`).

| Preferencias / api | Antes (F2) | F3 |
|---|---|---|
| 0 ms / 50 ms | 70,6 | 66,4 |
| 300 ms / 0 ms | 316,4 | 312,8 |
| 300 ms / 50 ms | 362,0 | 312,6 |
| 300 ms / 300 ms | 612,4 | 312,0 |

- La primera fila pasa de la suma de ambas demoras a la mayor. Con preferencias más lentas que los datos sigue mandando
  la preferencia: mostrar filas antes haría parpadear las columnas.
- Los datos se retienen (con el indicador de carga en lazy y api) y filas y columnas se aplican juntas; hasta entonces
  no hay columnas y por lo tanto nada que un guardado pueda pisar. Con `data` en modo cliente no hay ganancia.
- `AbortSignal` solo en los pedidos lazy (carga y "cargar más"); el CSV de `csvFetchAll` se deja terminar aunque se
  desmonte la tabla, como antes.
- Borrado en paralelo, descartado: los errores parciales se podrían reportar igual, pero `api.delete` es del consumidor
  y hoy puede contar con llamadas en serie y en el orden de la selección (borrar hijos antes que padres, bloqueos de
  escritura como `SQLITE_BUSY`, límites de frecuencia, tokens rotativos o un diálogo por llamada). No se puede verificar
  desde el paquete y la ganancia solo aparece en borrados masivos. Si hace falta, sumarlo como opción apagada.

### F4. Virtualización (D2: se implementa)

- [x] H2: `config.virtualScroll` opcional (`true` o `{ rowHeight, overscan }`), apagado por defecto.

#### Resultados de F4 (2026-12-27)

Tests: 140 antes, 153 después (`test/virtual.test.js` y un caso en `test/carga.test.js`). Comportamiento:

- Filas de alto fijo (`rowHeight` o el natural de la primera; lo que no entra se recorta) y espaciadores. Una fila oculta
  junto a cada espaciador mantiene la paridad de `nth-child`, sin cambiar el CSS del rayado.
- La fila en edición queda montada fuera de la ventana. `displayRows` no cambia, así que selección, "marcar todo",
  acciones y CSV abarcan las filas no dibujadas.
- Sin altura acotada se dibujan todas las filas y se avisa por consola. La vista móvil no se virtualiza.

Probado en Chromium 154 headless con rueda, mouse y teclado por CDP, 5.000 filas: ventana cubierta al scrollear y
saltar al final, altos uniformes y anchos estables, rayado, editor con texto conservado fuera de vista (Enter, blur y
actualización en vivo guardan en la fila correcta y el vivo no mueve el scroll), redimensionado desde celda, HTML de
alto variable, grupos y fila de filtros, tabla montada oculta, scroll infinito lazy (una página por llegada al final) y
contenedor sin altura. Sin probar en dispositivo físico, táctil con inercia, Firefox ni Safari.

Benchmark con la hoja de estilos cargada (se corrigió `bench/run.mjs`), una corrida, script / layout en ms. La columna
"2.1.0" es el componente commiteado medido con este mismo benchmark:

| 1000 filas | 2.1.0 | F0-F3 + F4 apagado | `virtualScroll` |
|---|---|---|---|
| Elementos | 114.281 | 102.281 | 3.751 |
| Montaje | 823,2 / 996,7 | 502,2 / 853,9 | 43,4 / 16,9 |
| Seleccionar fila | 116,6 / 0,3 | 2,6 / 0,3 | 0,8 / 0,2 |
| Tecla en la edición inline | 108,5 / 12,1 | 0,3 / 14,4 | 0,3 / 0,7 |
| `pointermove` al redimensionar | 107,7 / 49,8 | 1,8 / 47,0 | sin medir |
| Ordenar texto | 277,8 / 889,2 | 115,3 / 669,6 | 43,8 / 0,0 (el layout cae dentro del script) |
| Scroll de una fila | nativo | nativo | 1,5 / 1,9 |
| Scroll a otra pantalla | nativo | nativo | 19,1 / 22,1 |

Con 20.000 filas y `virtualScroll`: montaje 48,8 / 16,7, scroll de una fila 1,8 / 2,4, salto 20,3 / 24,0, ordenar 87,4.
Los criterios de aceptación con 1000 filas se siguen cumpliendo.

Límites: un salto de pantalla completa supera un cuadro de 60 fps; Ctrl+F, impresión, selección de texto, Tab y lectores
de pantalla sólo alcanzan las filas dibujadas; al tipear en un editor fuera de vista el navegador vuelve a mostrarlo;
el estado interno del HTML de los formateadores se pierde al salir de la vista; en modo lazy las filas cargadas se
siguen acumulando en memoria.

## 4. Criterios de aceptación

- Tests de F0 en verde antes y después de cada fase.
- Con 1000 filas, seleccionar, tipear en la edición inline y redimensionar cuestan menos de 5 ms de script.
- El montaje de 1000 filas no es más lento que la línea base.
- Una tecla de búsqueda no filtra antes de que venza el debounce.
- La API pública no cambia, salvo adiciones y lo que se decida en D1.

## 5. Publicación

Todas las fases salen dentro de la 2.1.0, sin subir la versión (D3). Antes de publicar se actualizan README y `PAQUETES.md`, y se publica con el workflow por tag (ver `AGENTS.md`). Antes de tocar el paquete hay que consultar `PROYECTOS_PAQUETES_GREENBORN.md` y preguntar qué consumidores actualizar.

## 6. Decisiones tomadas

Decididas por el usuario el 2026-12-27.

| # | Pregunta | Decisión |
|---|---|---|
| D1 | ¿Se conserva el redimensionado arrastrando desde las celdas de datos o alcanza con el encabezado? | Se conserva, con un listener delegado |
| D2 | ¿Se implementa la virtualización opcional? Conviene solo con más de ~500 filas visibles. | Sí (F4) |
| D3 | ¿Las fases salen como 2.2.0 en adelante, o dentro de la 2.1.0? | Todo sale dentro de la 2.1.0, sin subir la versión |
