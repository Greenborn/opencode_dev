# Plan de mejoras de rendimiento: `@greenborn/vue-table-editor`

Fecha: 2026-12-27. Estado: **sin ejecutar**.

## 1. Contexto

- El relevamiento y las mediciones se hicieron sobre la versión 2.0.0. Después apareció en el árbol de trabajo la 2.1.0, sin commitear (selección limitada a filas visibles, validación de números en la edición inline). **Las mediciones no se repitieron sobre la 2.1.0.**
- Las referencias `archivo:línea` corresponden a la 2.1.0 en curso. Salvo aclaración, son de `vue-table-editor/src/components/TableEditor.vue`.
- Antes de empezar, la 2.1.0 debe estar commiteada, para no mezclar cambios.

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

El paquete no tiene tests.

- [ ] Tests de selección (incluida la conciliación de la 2.1.0), edición inline con rollback, acciones de fila y toolbar, filtro, orden, paginación, scroll infinito y actualización en vivo.
- [ ] Benchmark reproducible dentro del paquete (25, 200, 1000 y 20.000 filas; 12 columnas).
- [ ] Línea base sobre la 2.1.0.

### F1. Mejoras rápidas, riesgo bajo

- [ ] H3: separar valor tipeado y valor aplicado.
- [ ] H5a: dos `computed`, clave de orden precalculada, `Intl.Collator`.
- [ ] H7: medir solo la primera fila.
- [ ] H8: descriptor por columna y caché de íconos.
- [ ] H9: CSV con `Blob`, limpieza del redimensionado al desmontar.

### F2. Cambio principal

- [ ] H1: `TableRow.vue` y tarjeta móvil.
- [ ] H4: según D1.
- [ ] H8: interpolación en celdas sin HTML.
- [ ] H9: `requestAnimationFrame` en el redimensionado.
- [ ] Revisar consumidores que dependan del re-render completo y documentarlo en el README.

### F3. Carga y red

- [ ] H6: preferencias y datos en paralelo.
- [ ] H9: `AbortSignal` en `list` y borrado en paralelo (opcional).

### F4. Virtualización (solo si D2 es afirmativa)

- [ ] H2: `config.virtualScroll` opcional.

## 4. Criterios de aceptación

- Tests de F0 en verde antes y después de cada fase.
- Con 1000 filas, seleccionar, tipear en la edición inline y redimensionar cuestan menos de 5 ms de script.
- El montaje de 1000 filas no es más lento que la línea base.
- Una tecla de búsqueda no filtra antes de que venza el debounce.
- La API pública no cambia, salvo adiciones y lo que se decida en D1.

## 5. Publicación

Cada entrega sube la versión, actualiza README y `PAQUETES.md`, y se publica con el workflow por tag (ver `AGENTS.md`). Antes de tocar el paquete hay que consultar `PROYECTOS_PAQUETES_GREENBORN.md` y preguntar qué consumidores actualizar.

## 6. Decisiones pendientes

| # | Decisión |
|---|---|
| D1 | ¿Se conserva el redimensionado arrastrando desde las celdas de datos (listener delegado) o alcanza con el encabezado? |
| D2 | ¿Se implementa la virtualización opcional? Conviene solo con más de ~500 filas visibles. |
| D3 | ¿Las fases salen como 2.2.0 en adelante, o alguna se suma a la 2.1.0 antes de publicarla? |
