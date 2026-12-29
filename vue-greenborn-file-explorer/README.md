# @greenborn/vue-greenborn-file-explorer

Explorador de archivos para Vue 3: árbol de carpetas, grilla con miniaturas, ruta navegable,
buscador y teclado (flechas izquierda/derecha, Enter, Backspace, Escape). No asume backend:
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

## Props

| Prop | Default | Descripción |
|---|---|---|
| `carpetas` | `[]` | Todas las carpetas `{ id, padre_id, nombre }`; raíz con `padre_id: null` |
| `archivos` | `[]` | Archivos de la carpeta actual (ver «Archivos» abajo) |
| `carpetaActual` | `null` | Id de la carpeta mostrada |
| `nombreRaiz` | `'Inicio'` | Nombre de la raíz en la ruta |
| `mostrarArbol` | `true` | Panel lateral (se oculta en pantallas angostas) |
| `cargando` | `false` | Muestra el aviso de carga |
| `textoVacio` | `'Esta carpeta está vacía'` | Aviso de carpeta vacía |
| `ayuda` | `{}` | Atributos `data-help`: `{ ruta, buscador, arbol, listado, zoom }` |
| `iconosArbol` | `true` | Íconos de carpeta (cerrada/abierta) en el árbol |
| `mostrarZoom` | `true` | Botones para cambiar el tamaño de las miniaturas |
| `zoom` | `1` | Escala de miniaturas (0.75 a 2.5), usable con `v-model:zoom` |
| `vista` | `'iconos'` | `'iconos'` (grilla) o `'lista'` (detalle con columnas). Usar con `v-model:vista` |
| `orden` | `'nombre'` | Columna de orden: `'nombre'`, `'tipo'`, `'fecha'` o `'tamano'`. Usar con `v-model:orden` |
| `direccion` | `'asc'` | `'asc'` o `'desc'`. Usar con `v-model:direccion` |
| `permitirSoltar` | `false` | Acepta archivos arrastrados desde el sistema (ver abajo) |
| `menuContextual` | `[]` | Acciones del menú contextual de ítems y carpetas del árbol (ver abajo) |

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

- `acciones`: botones propios, en la misma fila que el buscador.
- `inicio-barra`: controles propios al principio de la botonera (ej. un selector).
- `estado`: contenido adicional en el pie (ej. cuota usada).
- `icono-carpeta` `{ nodo, abierta }`: reemplaza el ícono del árbol.

El buscador ignora mayúsculas y acentos (la ñ se distingue de la n).

## Eventos

- `navegar(id)`: el consumidor carga la carpeta y actualiza `carpetaActual`.
- `seleccionar(item | null)`: `item = { tipo: 'carpeta' | 'archivo', id, nombre, dato, ... }`.
- `abrir(item)`: doble clic o Enter sobre un archivo.
- `soltar-archivos(archivos, carpetaActual)`: se soltaron archivos del sistema (`File[]`).
- `update:vista`, `update:orden`, `update:direccion`: cambios de vista y de orden hechos por el usuario.
- `accion({ id, item })`: se eligió una acción del menú contextual sobre `item`.

## Vista de lista y orden

En la vista de lista cada ítem muestra nombre, tipo, fecha de modificación y tamaño. Clic en el
encabezado de una columna la ordena (un segundo clic invierte la dirección). Las carpetas quedan
siempre antes que los archivos. Los archivos deben traer `tamano` (bytes) y `modificado` (Date,
ISO o timestamp) para esas columnas; si faltan se muestran como «—».

```vue
<GbFileExplorer v-model:vista="vista" v-model:orden="orden" v-model:direccion="direccion" />
```

## Menú contextual

Clic derecho sobre un ítem de la grilla (o sobre una carpeta del árbol), Shift+F10 o la tecla Menú
abren el menú. El paquete solo dibuja el menú y avisa con `accion`; la lógica la provee el consumidor.
Cada entrada de `menuContextual` es:

```js
const menuContextual = [
  { id: 'abrir', texto: 'Abrir', icono: '↗', tipos: ['archivo'] },
  { id: 'renombrar', texto: 'Renombrar', icono: '✎', deshabilitada: (item) => item.dato.bloqueado },
  { separador: true },
  { id: 'eliminar', texto: 'Eliminar', icono: '🗑', peligro: true },
]
```

- `ejecutar(item)`: opcional; se llama al elegir la acción (además del evento `accion`).
- `tipos`: `'carpeta'` y/o `'archivo'`. Sin `tipos` aplica a ambos.
- `deshabilitada(item)`: función que indica si la acción queda deshabilitada para ese ítem.
- Si ninguna acción aplica a un ítem, no se abre el menú y queda el menú nativo del navegador.
- Teclado dentro del menú: flechas arriba/abajo, Enter para elegir, Escape o Tab para cerrar.

```vue
<GbFileExplorer :menu-contextual="menuContextual" @accion="({ id, item }) => ejecutar(id, item)" />
```

En pantallas táctiles el menú se abre al mantener apretado el ítem.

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

La selección es simple y se limpia al cambiar los datos. Colores y medidas se ajustan con las
variables CSS `--gb-fe-*`.
