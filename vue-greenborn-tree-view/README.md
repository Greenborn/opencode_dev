# @greenborn/vue-greenborn-tree-view

Vista de árbol genérica para Vue 3 con **carga diferida (lazy-load)**: trae primero los nodos
raíz y, recién cuando el usuario expande un nodo, pide sus hijos. No asume ningún backend ni
forma de dato en particular: el consumidor resuelve una función `cargarNodos(nodoPadre)` que
puede llamar a una API, filtrar un array local, etc.

## Instalación

```bash
npm install @greenborn/vue-greenborn-tree-view
```

```js
import { GbTreeView } from '@greenborn/vue-greenborn-tree-view'
import '@greenborn/vue-greenborn-tree-view/style.css'
```

## Uso básico

```vue
<template>
  <GbTreeView ref="arbol" :cargar-nodos="cargarNodos" @seleccionar="onSeleccionar" />
</template>

<script setup>
import { GbTreeView } from '@greenborn/vue-greenborn-tree-view'

// nodoPadre es null cuando se pide el nivel raiz.
async function cargarNodos(nodoPadre) {
  const parent_id = nodoPadre ? nodoPadre.id : ''
  const res = await miApi.get('/categorias/arbol', { params: { parent_id } })
  return res.data.rows // [{ id, name, tieneHijos, ... }, ...]
}

function onSeleccionar(nodo) {
  console.log('seleccionado', nodo)
}
</script>
```

Cada nodo necesita, como mínimo, el campo indicado por `campo-id` (default `id`) y,
opcionalmente, el campo indicado por `campo-tiene-hijos` (default `tieneHijos`) para mostrar el
ícono de expansión antes de cargar sus hijos. Si ese campo no está presente, el nodo se asume
expandible y, si al abrirlo no trae nada, se muestra el texto de `texto-sin-hijos`.

## Props

| Prop | Tipo | Default | Descripción |
|---|---|---|---|
| `cargarNodos` | `Function` | requerido | `async (nodoPadre) => nodo[]`. `nodoPadre` es `null` para el nivel raíz |
| `campoId` | `String` | `'id'` | campo único usado como `:key` y para comparar selección |
| `campoTieneHijos` | `String` | `'tieneHijos'` | campo booleano que indica si el nodo es expandible |
| `textoCargando` | `String` | `'Cargando...'` | texto mientras se pide un nivel |
| `textoVacio` | `String` | `'Sin elementos'` | texto cuando el árbol no tiene raíces |
| `textoSinHijos` | `String` | `'Sin subelementos'` | texto cuando un nodo expandido no trae hijos |
| `idSeleccionado` | cualquiera | sin definir | id del nodo resaltado, controlado desde fuera (`null`: ninguno). Sin la prop se resalta el último nodo elegido |

Si cambia la **referencia** de `cargarNodos`, el árbol se recarga (como `refrescar()`). Pasá una
función estable: una flecha escrita en la plantilla (`:cargar-nodos="(n) => ..."`) cambia en cada
render del padre y provoca recargas de más.

`campoId` debe ser único. La expansión se recuerda por la ruta de ids desde la raíz: un nodo que
cambia de padre vuelve cerrado.

## Emits

| Evento | Payload | Descripción |
|---|---|---|
| `seleccionar` | `nodo` | click en la fila de un nodo, o Enter/Espacio con el nodo enfocado |
| `update:idSeleccionado` | id | junto con `seleccionar`; permite `v-model:id-seleccionado` |

Cambiar `idSeleccionado` desde fuera mueve el resaltado sin emitir eventos ni expandir ramas (para
eso está `expandir`).

## Slots

| Slot | Scope | Descripción |
|---|---|---|
| `nodo` | `{ nodo, nivel, abierto, seleccionado }` | contenido de la fila; default: `nodo.label ?? nodo.name ?? nodo.nombre ?? nodo[campoId]` |
| `toggle` | `{ nodo, abierto, tieneHijos }` | ícono de expandir/colapsar; default: flecha / punto para hojas |

## Métodos expuestos (`ref` + `defineExpose`)

- `refrescar(): Promise<void>` — recarga el nivel raíz y las ramas abiertas sin desmontar ni
  colapsar el árbol. Las ramas cerradas descartan su caché y se piden al volver a abrirlas. Con
  llamadas superpuestas gana la más nueva. Si una recarga falla, se conservan los nodos anteriores
  y se muestra el error.
- `expandir(ids): Promise<boolean>` — abre en orden los nodos de una ruta de ids desde la raíz
  (`expandir([a, b])` deja visibles los hijos de `b`), cargando lo necesario. Resuelve `false` si
  algún id no existe, no tiene hijos o falla la carga.

Los errores de `cargarNodos` se registran con `console.error` (prefijo `[gb-tree-view]`).

## Teclado y accesibilidad

El árbol usa los roles `tree`, `treeitem` y `group`, con `aria-expanded`, `aria-selected` y
`aria-level`. Solo un nodo entra en el orden de tabulación.

| Tecla | Acción |
|---|---|
| Flecha arriba / abajo | nodo visible anterior / siguiente |
| Flecha derecha | abre el nodo; si ya está abierto, va al primer hijo |
| Flecha izquierda | cierra el nodo; si está cerrado, va al padre |
| Inicio / Fin | primer / último nodo visible |
| Enter / Espacio | selecciona |

## Estilos

Los estilos vienen con nombres de clase propios (`gb-tree-view__*`, sin depender de ningún
framework de UI) y exponen variables CSS para integrarse con cualquier paleta:

```css
:root {
  --gb-tree-view-hover-bg: #f1f3f5;
  --gb-tree-view-selected-bg: #cfe2ff;
  --gb-tree-view-toggle-color: #6c757d;
  --gb-tree-view-muted-color: #6c757d;
  --gb-tree-view-error-color: #dc3545;
  --gb-tree-view-focus-color: #0d6efd;
}
```

## Demo local

```bash
npm install
npm run dev
npm test
```
