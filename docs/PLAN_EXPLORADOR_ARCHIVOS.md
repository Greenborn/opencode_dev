# Plan de correcciones: explorador de archivos

Origen: revisión del 2026-12-25 de `vue-greenborn-file-explorer` 0.5.0 (FE), `vue-greenborn-tree-view` 1.0.1 (TV) y `vue-greenborn-directory-picker` 1.0.1 (DP). No hay paquete back.

Cada tarea la resuelve un subagente distinto (`model: sonnet`). Las líneas citadas corresponden al estado revisado.

## Reglas para todos los subagentes

- Editar solo los archivos listados en la tarea. Leer antes `AGENTS.md`.
- Sin TypeScript, sin `alert()`, sin dependencias nuevas y sin `catch` que no registre el error.
- Cambios retrocompatibles: hay consumidores en uso.
- No subir versiones, publicar, commitear ni tocar proyectos consumidores (eso es T09 a T11).
- No matar procesos. Las demos usan el puerto 5175; si está ocupado, informarlo y no liberarlo.
- Al terminar, informar qué cambió, cómo se verificó y qué quedó sin verificar. Actualizar el estado en la tabla.

## Orden y estado

| Tarea | Título | Severidad | Depende de | Estado |
|---|---|---|---|---|
| T01 | TV: `refrescar()` conserva la expansión | Alta | - | Hecha (sin publicar) |
| T02 | TV: registrar errores en consola | Media | T01 | Hecha (sin publicar) |
| T03 | TV: control externo del árbol y teclado | Media | T02 | Hecha (sin publicar) |
| T04 | FE: árbol sincronizado con la carpeta actual | Media | T03 | Hecha (sin publicar) |
| T05 | FE: Enter en los encabezados de columna | Media | T04 | Hecha (sin publicar) |
| T06 | FE: menú contextual coherente y foco | Baja | T05 | Hecha |
| T12 | FE: menú contextual con gestos táctiles | Media | T06 | Parcial (solo pulsación larga táctil en iconos y lista) |
| T07 | DP: valor inicial y `refrescar()` | Baja | T03 | Hecha (sin publicar) |
| T08 | Empaquetado y workflows de los tres | Baja | - | Hecha (sin commitear; falta el trusted publisher) |
| T09 | Documentación, versiones y build | - | T01 a T08 y T12 | Parcial (falta comprobar las demos en navegador) |
| T10 | Publicación | - | T09 | Pendiente |
| T11 | Consumidores | Media | T10 | Pendiente (requiere consultar al usuario) |

Estado contrastado con `src/` el 2027-01-01, sobre cambios sin commitear: TV 1.1.0, DP 1.1.0 y FE 0.8.0 locales; en npm 1.0.1, 1.0.1 y 0.7.0. Pasan los tests de los tres (TV 7, DP 6, FE 39) y los `dist` son posteriores a `src/`. No se probó en navegador. Las versiones y líneas citadas en las tareas son las del 2026-12-25.

Resuelto además, fuera del enunciado original:
- TV: un error de carga conserva los nodos anteriores y permite reintentar; cambiar la referencia de `cargarNodos` recarga el árbol.
- DP: botón "Reintentar" (`textoReintentar`) si falla la raíz; al cambiar `cargarDirectorios` se reinicia la selección y se emite `update:modelValue`.
- FE: si `carpetaActual` no está en `carpetas`, «Inicio» y «Subir» vuelven a la raíz; los ids se comparan como texto.
- FE: las miniaturas que ignoran `signal` ya no bloquean la cola tras cambiar de carpeta; los encabezados de la vista de lista vuelven a quedar fijos.
- Tienda 0.2.3: `CategoriasVista` usa `idSeleccionado` de TV (antes una prop inexistente). Su peer sigue en `^1.0.1`: subirlo a `^1.1.0` cuando TV esté publicado.

Pendiente de T12: lápiz, pulsación larga en el árbol propia (hoy depende de `contextmenu` del navegador), supresión del `click` posterior, botón `⋮`, hoja inferior y abrir con un toque.

En paralelo: la cadena T01→T03, y T08. Después de T03: la cadena T04→T05→T06→T12 (mismo archivo) y T07.

## Tareas

### T01. TV: `refrescar()` conserva la expansión
- **Problema (reproducido sobre `dist`):** `cargar()` pone `cargando = true` y el `v-if` desmonta todos los nodos. Con `A, B, C` visibles, tras `refrescar()` queda solo `A`. Además, cada nodo vacía `hijos`, por lo que se pierde el estado de los nietos.
- **Archivos:** `vue-greenborn-tree-view/src/components/GbTreeView.vue` (64-78), `GbTreeNode.vue` (103-109), test nuevo en `vue-greenborn-tree-view/test/`, script `test` en su `package.json`.
- **Cambio:** recargar sin desmontar (mostrar "Cargando..." solo en la carga inicial). Reemplazar los hijos sin vaciarlos antes, conservando instancias por `campoId`, y refrescar recursivamente los nodos abiertos. Un nodo cerrado solo invalida su caché.
- **Aceptación:** con tres niveles abiertos, tras `refrescar()` siguen abiertos y muestran altas, bajas y renombres. Un error de recarga se informa sin romper el árbol.
- **Consumidor afectado hoy:** `precios/front` (`CategoriasArbol.vue:68,71`, `AbmAliasCategorias.vue:404`).

### T02. TV: registrar errores en consola
- **Problema:** `GbTreeView.vue:62-63` y `GbTreeNode.vue:96-97` muestran el error en pantalla pero no lo registran.
- **Cambio:** agregar `console.error` con el prefijo `[gb-tree-view]` y el nodo afectado.
- **Aceptación:** un `cargarNodos` que rechaza muestra el mensaje y deja el error en consola.

### T03. TV: control externo del árbol y teclado
- **Problema:** el consumidor no puede expandir una ruta ni fijar el nodo seleccionado (`seleccionado` es estado interno). El árbol no se puede operar con teclado (`GbTreeNode.vue:3-7`).
- **Archivos:** `GbTreeView.vue`, `GbTreeNode.vue`, demo y tests de TV.
- **Cambio:**
  - Prop opcional `idSeleccionado`. Sin ella, se mantiene el comportamiento actual.
  - Método expuesto `expandir(ids)`, que abre en orden los nodos de una ruta, cargando lo necesario.
  - Filas enfocables: flechas, Enter y roles `tree`/`treeitem`.
- **Aceptación:** `expandir([a, b])` deja visible a `c`; `idSeleccionado` mueve el resaltado sin emitir `seleccionar`; el árbol se recorre solo con teclado.

### T04. FE: árbol sincronizado con la carpeta actual
- **Problema:** la `:key` derivada de todas las carpetas (`GbFileExplorer.vue:27,272`) remonta el árbol colapsado al crear, renombrar o borrar. Navegar desde la grilla o la ruta no lo expande, y el resaltado queda en la última fila pulsada.
- **Archivos:** `vue-greenborn-file-explorer/src/components/GbFileExplorer.vue`, demo, `package.json` (rango de TV a `^1.1.0` en peer y dev; usar `file:../vue-greenborn-tree-view` hasta que TV se publique).
- **Cambio:** quitar la `:key`, llamar a `refrescar()` cuando cambie `firmaArbol`, pasar `idSeleccionado` y expandir la ruta al cambiar `carpetaActual`.
- **Aceptación:** crear, renombrar o borrar no colapsa el árbol; al entrar en una carpeta por la grilla o la ruta, el árbol la muestra y la resalta. En la raíz no queda resaltado.

### T05. FE: Enter en los encabezados de columna
- **Problema (por lectura, reproducir primero):** el `keydown` de un encabezado llega a la grilla; con un ítem seleccionado, `onTecla` hace `preventDefault()` y abre el ítem en vez de ordenar (`GbFileExplorer.vue:42,47,307`).
- **Cambio:** `onTecla` ignora los eventos originados en `.gb-fe__fila--cabecera` (Enter, flechas y Backspace).
- **Aceptación:** Enter y Espacio sobre un encabezado ordenan; Enter sobre un ítem lo sigue abriendo.

### T06. FE: menú contextual coherente y foco
- **Problema:** el menú del árbol emite un `item` sin `detalle`, `tamano` ni `modificado` (`:467`), a diferencia de la grilla (`:246-249`). Al cerrar el menú no vuelve el foco (`:447-449`).
- **Cambio:** construir el ítem carpeta con una sola función para grilla y árbol; devolver el foco al elemento de origen al cerrar con Escape o elegir una acción. Completar el comentario de `:109`.
- **Decisión:** el clic derecho en el árbol sigue sin emitir `seleccionar`, porque el ítem no está en la grilla. Solo se documenta.
- **Aceptación:** ambos orígenes emiten la misma forma de `item`; el foco vuelve a la fila o miniatura.

### T12. FE: menú contextual con gestos táctiles
- **Situación actual:** el menú (`menuContextual`) se abre con clic derecho, Shift+F10 o la tecla Menú. En táctil depende de que el navegador emita `contextmenu` al mantener pulsado, algo que Safari en iOS no hace (comprobar en dispositivo).
- **Archivos:** `GbFileExplorer.vue`, módulo nuevo `vue-greenborn-file-explorer/src/gestos.js`, su test en `test/` y la demo.
- **Alcance:** carpetas y archivos en la vista de iconos, en la de lista y en el árbol lateral.
- **Cambio:**
  - Pulsación larga (unos 500 ms) con Pointer Events nativos, sin librerías, para `pointerType` táctil o lápiz. Se cancela al moverse más de unos 10 px, al desplazar, con `pointercancel`, al levantar antes de tiempo o con un segundo dedo.
  - Al activarse: abre el mismo menú y con las mismas acciones que el clic derecho, y suprime el `click`, `dblclick` y `contextmenu` posteriores para no abrirlo dos veces ni navegar.
  - El menú no debe cerrarse al levantar el dedo ni quedar tapado por él. En pantallas angostas se muestra como hoja inferior, con opciones de al menos 44 px.
  - Botón visible `⋮` en cada elemento en punteros gruesos (`pointer: coarse`), como alternativa que no exige conocer el gesto. No anidar un `button` dentro de otro.
  - Evitar la selección de texto y el menú nativo sobre los elementos que tengan acciones, sin bloquear el desplazamiento.
  - Tocar abre la carpeta o el archivo (`abrir`), porque el doble toque no es fiable. Con ratón no cambia nada.
- **Retrocompatibilidad:** sin acciones aplicables no hay botón `⋮` ni se interfiere con el navegador.
- **Aceptación:** en Android e iOS (o emulación táctil, indicando cuál se usó), mantener pulsado abre el menú una sola vez, desplazar la lista no lo abre y un toque corto abre el elemento. Los tests cubren activación y cancelaciones del gesto.
- **Supuesto:** "gestos" se entiende como pulsación larga. Deslizar (swipe) queda fuera porque compite con el desplazamiento.

### T07. DP: valor inicial y `refrescar()`
- **Problema:** no admite valor inicial ni `v-model` y no expone `refrescar()` (`GbDirectoryPicker.vue:45-52`).
- **Archivos:** componente, demo, `package.json` (TV `^1.1.0`).
- **Cambio:** prop opcional `modelValue` (ruta), evento `update:modelValue` y `refrescar()` expuesto. Se conserva `seleccionar`.
- **Aceptación:** con `modelValue` la ruta aparece seleccionada; sin él, el comportamiento actual no cambia.

### T08. Empaquetado y workflows
- **Archivos:** `LICENSE` (FE), `package.json` y `package-lock.json` de los tres, `publicar.sh` de TV y DP, `.github/workflows/`.
- **Cambio:** agregar `LICENSE` MIT a FE; agregar `repository.directory` a los tres; corregir la versión del lock de FE (dice 0.1.0); crear workflow OIDC y `publicar.sh` para TV y DP según `docs/PUBLICACION.md`.
- **Aceptación:** `npm pack --dry-run` de FE incluye `LICENSE`; `./publicar.sh --dry-run` funciona en TV y DP.
- **Requiere al usuario:** configurar el trusted publisher de TV y DP en npmjs.com (owner `Greenborn`, repo `opencode_dev`).

### T09. Documentación, versiones y build
- **README de FE:** flechas arriba y abajo (avanzan de a un ítem), `modificado` en `carpetas`, vista de lista y orden en la introducción y en `description`, comportamiento del árbol y del menú, y gestos táctiles (T12).
- **README de DP y FE (corregido el 2027-01-01):** el `dist` incluye una copia del CSS de TV, pero son estilos `scoped` fijos a la versión compilada y pueden dejar de aplicarse con otra. El README de DP recomienda importar también `@greenborn/vue-greenborn-tree-view/style.css`. El de FE todavía dice que no hace falta salvo con un árbol más nuevo.
- **README de TV:** `idSeleccionado`, `expandir`, `refrescar`, teclado.
- **Contratos:** documentar en cada README qué emite `seleccionar` (item o null en FE, ruta en DP, nodo en TV). No se unifican para no romper consumidores.
- **Versiones:** TV 1.1.0, DP 1.1.0, FE 0.8.0. Actualizar `PAQUETES.md`, `AGENTS.md` si aplica y `docs/PUBLICACION.md` (`node scripts/publicaciones.mjs doc`).
- **Build:** tests y `npm run build` en orden TV, DP, FE. Probar las demos en el navegador, también en ancho móvil y solo con teclado.

### T10. Publicación
- Tags: `vue-greenborn-tree-view-v1.1.0`, `vue-greenborn-directory-picker-v1.1.0` y `file-explorer-v0.8.0`.
- Orden: TV, después DP y FE, mediante tag y workflow (sin tokens). Antes de crear y subir los tags, confirmar con el usuario.
- Antes del tag de FE, cambiar su devDependency `file:../vue-greenborn-tree-view` a `^1.1.0` y regenerar el lock. DP ya declara `^1.1.0`.
- **Aceptación:** `npm view` muestra las tres versiones nuevas.

### T11. Consumidores
- **Antes de tocar nada, preguntar al usuario** si desea actualizarlos.
- **Estado (2027-01-01):** FE: `sgi-frontend` declara `^0.6.0`, y `sgi-frontend-clientes` y `petapp_top/mascotas_perdidas` `^0.4.0`; ninguno admite 0.7.0 ni 0.8.0. TV: `precios/front`, `sgi-frontend`, `sgi-frontend-clientes`, `sgi-tiendas-demo` y `mascotas_perdidas` tienen rangos que admiten 1.1.0, sin actualizar todavía. DP: `sgi-frontend` (`^1.0.0`). `Lab/analizador_codigo` usa copias en `vendor/` de TV y DP 1.0.0.
- **Siempre (aunque no se actualicen):** mantener al día `PROYECTOS_PAQUETES_GREENBORN.md` (corregido el 2027-01-01).

## Sin verificar en la revisión

En la revisión del 2026-12-25 no se levantaron demos ni se probó en navegador, y no se ejecutaron builds. La lista de consumidores sale de `PROYECTOS_PAQUETES_GREENBORN.md`, sin volver a escanear todos los proyectos.
