# @greenborn/vue-greenborn-file-explorer

Explorador de archivos para Vue 3: árbol de carpetas, grilla con miniaturas y vista de lista ordenable,
ruta navegable, buscador, menú contextual, botones propios en la barra y teclado (flechas, que avanzan
de a un ítem, Enter, Backspace, Escape). No asume backend:
el consumidor provee los datos y resuelve las acciones.

```bash
npm install @greenborn/vue-greenborn-file-explorer @greenborn/vue-greenborn-tree-view
```

```vue
<GbFileExplorer :carpetas="carpetas" :archivos="archivos" :carpeta-actual="carpetaId"
  @navegar="cargar" @seleccionar="item => seleccionado = item" @abrir="ver" />
```

```js
import { GbFileExplorer } from '@greenborn/vue-greenborn-file-explorer'
import '@greenborn/vue-greenborn-file-explorer/style.css'
```

Importar también el CSS del árbol:

```js
import '@greenborn/vue-greenborn-tree-view/style.css'
```

El `style.css` del explorador incluye una copia de esos estilos, pero queda fija a la versión de
`vue-greenborn-tree-view` con la que se compiló y puede no aplicarse a otra versión instalada.

## Props

| Prop | Default | Descripción |
|---|---|---|
| `carpetas` | `[]` | Todas las carpetas `{ id, padre_id, nombre, modificado? }`; raíz con `padre_id: null` |
| `archivos` | `[]` | Archivos de la carpeta actual (ver «Archivos» abajo) |
| `carpetaActual` | `null` | Id de la carpeta mostrada (`null` es la raíz). Si no está en `carpetas`, «Inicio» y «Subir» vuelven a la raíz |
| `nombreRaiz` | `'Inicio'` | Nombre de la raíz en la ruta |
| `mostrarArbol` | `true` | Panel lateral (se oculta en pantallas angostas) |
| `cargando` | `false` | Muestra el aviso de carga |
| `textoVacio` | `'Esta carpeta está vacía'` | Aviso de carpeta vacía |
| `textoCargando` | `'Cargando...'` | Aviso de carga (listado y árbol) |
| `textoSinResultados` | `'Sin resultados'` | Aviso cuando el buscador no encuentra nada |
| `textoBuscar` | `'Buscar en esta carpeta'` | Placeholder y nombre accesible del buscador |
| `textoArbolVacio` | `'Sin elementos'` | Aviso del árbol sin carpetas |
| `etiquetaListado` | `'Contenido de la carpeta'` | Nombre accesible de la lista de elementos |
| `ayuda` | `{}` | Atributos `data-help`: `{ ruta, buscador, arbol, listado, zoom }` |
| `iconosArbol` | `true` | Íconos de carpeta (cerrada/abierta) en el árbol |
| `mostrarZoom` | `true` | Botones para cambiar el tamaño de las miniaturas |
| `zoom` | `1` | Escala de miniaturas (0.75 a 2.5), usable con `v-model:zoom` |
| `vista` | `'iconos'` | `'iconos'` (grilla) o `'lista'` (detalle con columnas). Usar con `v-model:vista` |
| `orden` | `'nombre'` | Columna de orden: `'nombre'`, `'tipo'`, `'fecha'` o `'tamano'`. Usar con `v-model:orden` |
| `direccion` | `'asc'` | `'asc'` o `'desc'`. Usar con `v-model:direccion` |
| `permitirSoltar` | `false` | Acepta archivos arrastrados desde el sistema (ver abajo) |
| `menuContextual` | `[]` | Acciones del menú contextual de ítems y carpetas del árbol (ver abajo) |
| `botones` | `[]` | Botones propios de la barra de herramientas (ver abajo) |

Los ids (`id`, `padre_id`, `carpetaActual`) se comparan como texto: `1` y `'1'` son la misma carpeta.

## Árbol lateral

Requiere `@greenborn/vue-greenborn-tree-view` 1.1 o posterior. Al crear, renombrar o borrar carpetas el
árbol se refresca conservando los nodos expandidos; al cambiar `carpetaActual` se expande hasta ella y el
resaltado la sigue (en la raíz no se resalta ninguna). El teclado del árbol es el de ese paquete.

## Teclado y foco

- Flechas: elemento anterior o siguiente. Enter: abre el elemento enfocado. Backspace: sube un nivel,
  también en una carpeta vacía. Escape: quita la selección.
- Al entrar o subir con el teclado, el foco pasa al primer elemento de la carpeta nueva (o a la lista si
  está vacía).
- En la vista de lista, Enter y Espacio sobre un encabezado ordenan.

## Archivos

| Campo | Obligatorio | Descripción |
|---|---|---|
| `id` | sí | Identificador del archivo |
| `nombre` | sí | Nombre mostrado |
| `miniatura` | no | URL (string) que se usa directamente en el `<img>`. Tiene prioridad sobre `miniaturaDiferida` |
| `miniaturaDiferida` | no | `{ clave, cargar }`, para miniaturas que requieren un pedido autenticado (ver abajo) |
| `detalle` | no | Texto para el título y el pie |
| `tamano` | no | Bytes (vista de lista) |
| `modificado` | no | Date, ISO o timestamp (vista de lista) |

## Miniaturas diferidas

```js
const archivo = {
  id: 7,
  nombre: 'foto.jpg',
  miniaturaDiferida: {
    clave: 'cli-3-7', // identifica la versión del contenido: si el archivo cambia, cambia la clave
    cargar: async (clave, signal) => {
      const { data } = await api.get('/miniatura/7', { responseType: 'blob', signal })
      return URL.createObjectURL(data)
    },
  },
}
```

- `cargar(clave, signal)` devuelve una `Promise` con una blob URL. También se admite un `Blob`
  `image/*` (el paquete crea la URL) o `null` si no hay miniatura.
- La blob URL pasa a ser del paquete, que la revoca: devolver una nueva en cada llamada.
- Solo en la vista de iconos y para los ítems visibles (o a menos de 200 px), con 4 cargas
  simultáneas como máximo. Lo que sale de pantalla antes de empezar se descarta.
- Caché por `clave` de hasta 200 miniaturas. Al cambiar de carpeta o desmontar se aborta `signal`,
  se vacía la caché y se revocan las URLs.
- Las cargas en curso que ignoran `signal` no retrasan las de la carpeta nueva; su resultado se
  descarta al llegar.
- Si la carga falla, devuelve `null` o la imagen no se puede mostrar, queda el ícono por defecto y
  no se reintenta hasta cambiar de carpeta.

## Arrastrar y soltar archivos

Con `permitir-soltar`, toda la superficie del componente acepta archivos del sistema, sin indicador
visual. Las carpetas soltadas se ignoran. El paquete no sube nada: avisa con `soltar-archivos` y el
consumidor hace la subida y muestra el progreso.

```vue
<GbFileExplorer :permitir-soltar="puedeSubir" @soltar-archivos="(archivos, carpetaId) => subir(archivos, carpetaId)" />
```

## Slots

- `acciones`: contenido libre en la barra, después de los `botones`.
- `inicio-barra`: controles propios al principio de la botonera (ej. un selector).
- `estado`: contenido adicional en el pie (ej. cuota usada).
- `icono-carpeta` `{ nodo, abierta }`: reemplaza el ícono del árbol.

El buscador ignora mayúsculas y acentos (la ñ se distingue de la n).

## Eventos

- `navegar(id)`: el consumidor carga la carpeta y actualiza `carpetaActual`.
- `seleccionar(item | null)`: `item = { tipo: 'carpeta' | 'archivo', id, nombre, dato, tamano, modificado }`
  (`modificado` en milisegundos o `null`); los archivos suman `detalle`, `miniatura` y `miniaturaDiferida`.
- `abrir(item)`: doble clic o Enter sobre un archivo.
- `soltar-archivos(archivos, carpetaActual)`: se soltaron archivos del sistema (`File[]`).
- `update:zoom`, `update:vista`, `update:orden`, `update:direccion`: cambios de zoom, vista y orden hechos
  por el usuario.
- `accion({ id, item })`: se eligió una acción del menú contextual sobre `item`.
- `boton({ id, seleccionado, carpetaActual })`: se pulsó un botón de `botones`.

## Botones de la barra

```js
const botones = [
  { id: 'nueva', texto: 'Nueva carpeta', icono: '＋', ejecutar: ({ carpetaActual }) => crear(carpetaActual) },
  { separador: true },
  { id: 'eliminar', icono: '🗑', titulo: 'Eliminar', peligro: true,
    deshabilitado: ({ seleccionado }) => !seleccionado },
]
```

```vue
<GbFileExplorer :botones="botones" @boton="({ id, seleccionado }) => ejecutar(id, seleccionado)" />
```

| Campo | Descripción |
|---|---|
| `id` | Identificador, único |
| `texto`, `icono` | Contenido del botón (al menos uno) |
| `titulo` | Tooltip; si no hay `texto` es también la etiqueta accesible |
| `clase` | Clases CSS adicionales |
| `ayuda` | Valor de `data-help` |
| `peligro` | Color de acción destructiva |
| `visible`, `deshabilitado`, `presionado` | Booleano o función `({ seleccionado, carpetaActual })`. `presionado` lo marca como conmutador |
| `ejecutar` | Opcional; se llama al pulsar, además del evento `boton` |

`{ separador: true }` dibuja un separador (admite `visible`); los que quedan al principio, al final o
repetidos se descartan. Las funciones se reevalúan cuando cambian la selección, la carpeta o los datos
reactivos que lean.

### Sumar botones desde distintos módulos: `crearBotonesBarra`

```js
import { crearBotonesBarra } from '@greenborn/vue-greenborn-file-explorer'

const barra = crearBotonesBarra([{ id: 'nueva', texto: 'Nueva carpeta', ejecutar: crear }])
const quitar = barra.registrar({ id: 'subir', texto: 'Subir archivo', ejecutar: subirArchivo }) // admite una lista
// quitar() retira lo registrado
```

```vue
<GbFileExplorer :botones="barra.botones.value" />
```

## Vista de lista y orden

En la vista de lista cada ítem muestra nombre, tipo, fecha de modificación y tamaño. Clic en el
encabezado de una columna la ordena (un segundo clic invierte la dirección). Las carpetas quedan
siempre antes que los archivos. Los archivos deben traer `tamano` (bytes) y `modificado` (Date,
ISO o timestamp) para esas columnas; si faltan se muestran como «—».

```vue
<GbFileExplorer v-model:vista="vista" v-model:orden="orden" v-model:direccion="direccion" />
```

## Menú contextual

Clic derecho sobre un ítem (carpeta o archivo, en las vistas de iconos y de lista) o sobre cualquier
punto de la fila de una carpeta del árbol abre el menú. Sobre un ítem enfocado también lo abren
Shift+F10 y la tecla Menú, también en el árbol. El paquete solo dibuja el menú y avisa con `accion`; la lógica la provee el consumidor.
Cada entrada de `menuContextual` es:

```js
const menuContextual = [
  { id: 'abrir', texto: 'Abrir', icono: '↗' }, // sin `tipos`: archivos y carpetas
  { id: 'descargar', texto: 'Descargar', tipos: ['archivo'] }, // solo archivos
  { id: 'subcarpeta', texto: 'Nueva subcarpeta', tipos: ['carpeta'] }, // solo carpetas
  { id: 'renombrar', texto: 'Renombrar', icono: '✎', deshabilitada: (item) => item.dato.bloqueado },
  { separador: true },
  { id: 'eliminar', texto: 'Eliminar', icono: '🗑', peligro: true },
]
```

- `ejecutar(item)`: opcional; se llama al elegir la acción (además del evento `accion`).
- `tipos`: `'carpeta'` y/o `'archivo'`. Sin `tipos` aplica a ambos.
- `deshabilitada`: booleano o función `(item)` que indica si la acción queda deshabilitada para ese ítem.
- Si ninguna acción aplica a un ítem, no se abre el menú y queda el menú nativo del navegador.
- `item` es el elemento sobre el que se abrió el menú (`tipo`, `id`, `nombre`, `dato`), aunque haya otro
  seleccionado. Desde el árbol no cambia la selección de la grilla.
- Teclado dentro del menú: flechas arriba/abajo, Enter para elegir, Escape o Tab para cerrar. Al elegir una
  acción o cerrar con Escape o Tab el foco vuelve al ítem, se haya abierto con teclado, ratón o táctil.

```vue
<GbFileExplorer :menu-contextual="menuContextual" @accion="({ id, item }) => ejecutar(id, item)" />
```

En pantallas táctiles el menú se abre al mantener apretado el ítem de la grilla o de la lista.

### Acoplar acciones: `crearMenuContextual`

Permite que distintos módulos sumen acciones al mismo menú, cada una con su lógica:

```js
import { crearMenuContextual } from '@greenborn/vue-greenborn-file-explorer'

const menu = crearMenuContextual([{ id: 'abrir', texto: 'Abrir', ejecutar: (item) => abrir(item) }])
const quitar = menu.registrar({ id: 'compartir', texto: 'Compartir', tipos: ['archivo'], ejecutar: compartir })
// quitar() retira lo registrado
```

```vue
<GbFileExplorer :menu-contextual="menu.acciones.value" />
```

La selección es simple y se limpia al cambiar de carpeta, de búsqueda o el contenido de `carpetas` o
`archivos` (recibir otra referencia con el mismo contenido no la limpia, ni cierra el menú). Colores y medidas se ajustan con las
variables CSS `--gb-fe-*`.
