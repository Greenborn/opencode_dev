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
| `archivos` | `[]` | Archivos de la carpeta actual `{ id, nombre, miniatura?, detalle? }` |
| `carpetaActual` | `null` | Id de la carpeta mostrada |
| `nombreRaiz` | `'Inicio'` | Nombre de la raíz en la ruta |
| `mostrarArbol` | `true` | Panel lateral (se oculta en pantallas angostas) |
| `cargando` | `false` | Muestra el aviso de carga |
| `textoVacio` | `'Esta carpeta está vacía'` | Aviso de carpeta vacía |
| `ayuda` | `{}` | Atributos `data-help`: `{ ruta, buscador, arbol, listado, zoom }` |
| `iconosArbol` | `true` | Íconos de carpeta (cerrada/abierta) en el árbol |
| `mostrarZoom` | `true` | Botones para cambiar el tamaño de las miniaturas |
| `zoom` | `1` | Escala de miniaturas (0.75 a 2.5), usable con `v-model:zoom` |
| `menuContextual` | `[]` | Acciones del menú contextual de ítems y carpetas del árbol (ver abajo) |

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
- `accion({ id, item })`: se eligió una acción del menú contextual sobre `item`.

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

- `tipos`: `'carpeta'` y/o `'archivo'`. Sin `tipos` aplica a ambos.
- `deshabilitada(item)`: función que indica si la acción queda deshabilitada para ese ítem.
- Si ninguna acción aplica a un ítem, no se abre el menú y queda el menú nativo del navegador.
- Teclado dentro del menú: flechas arriba/abajo, Enter para elegir, Escape o Tab para cerrar.

```vue
<GbFileExplorer :menu-contextual="menuContextual" @accion="({ id, item }) => ejecutar(id, item)" />
```

La selección es simple y se limpia al cambiar los datos. Colores y medidas se ajustan con las
variables CSS `--gb-fe-*`.
