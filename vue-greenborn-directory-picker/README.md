# @greenborn/vue-greenborn-directory-picker

Selector de directorios para Vue 3, construido sobre
[`@greenborn/vue-greenborn-tree-view`](https://github.com/Greenborn/opencode_dev/tree/main/vue-greenborn-tree-view).
No asume ningún backend ni forma de acceder al filesystem: el consumidor resuelve una función
`cargarDirectorios(nodoPadre)` (igual que `cargarNodos` en `@greenborn/vue-greenborn-tree-view`) que puede
llamar a una API, IPC de Electron, etc. El componente solo muestra el árbol de carpetas y emite
la ruta elegida cuando el usuario hace click sobre un nodo.

## Instalación

```bash
npm install @greenborn/vue-greenborn-directory-picker @greenborn/vue-greenborn-tree-view
```

```js
import { GbDirectoryPicker } from '@greenborn/vue-greenborn-directory-picker'
import '@greenborn/vue-greenborn-tree-view/style.css'
import '@greenborn/vue-greenborn-directory-picker/style.css'
```

Requiere `@greenborn/vue-greenborn-tree-view` ^1.1.0. Ver [Estilos](#estilos) sobre los dos CSS.

## Uso básico

```vue
<template>
  <GbDirectoryPicker :cargar-directorios="cargarDirectorios" @seleccionar="onSeleccionar" />
</template>

<script setup>
import { GbDirectoryPicker } from '@greenborn/vue-greenborn-directory-picker'

// nodoPadre es null cuando se pide el nivel raiz.
async function cargarDirectorios(nodoPadre) {
  const ruta = nodoPadre ? nodoPadre.ruta : undefined
  const res = await miApi.get('/sistema/directorios', { params: { ruta } })
  return res.data.rows // [{ ruta, nombre, tieneHijos }, ...]
}

function onSeleccionar(ruta) {
  console.log('ruta elegida', ruta)
}
</script>
```

Cada nodo necesita, como mínimo, el campo indicado por `campo-ruta` (default `ruta`, usado como
identificador único para el árbol subyacente) y el campo indicado por `campo-nombre` (default
`nombre`, lo que se muestra en la fila). Opcionalmente el campo de `campo-tiene-hijos` (default
`tieneHijos`) para mostrar el ícono de expansión antes de cargar sus hijos.

**`cargarDirectorios` debe ser una función estable.** Al cambiar su referencia se recarga el árbol
y se reinicia la selección. Una flecha escrita en la plantilla
(`:cargar-directorios="(n) => ..."`) cambia en cada render del padre y borraría lo elegido.

## Valor inicial y `v-model`

```vue
<GbDirectoryPicker ref="selector" v-model="ruta" :cargar-directorios="cargarDirectorios" />
```

`modelValue` es la ruta seleccionada (`null` o `''`: ninguna). Puede pasarse solo como valor
inicial (`:model-value="'/var'"`, sin escuchar cambios) o con `v-model`. La ruta se muestra como
seleccionada aunque su nodo todavía no esté cargado; la fila se resalta cuando el usuario expande
hasta ella (el árbol no se abre solo).

Al cambiar `cargarDirectorios` la selección queda vacía y se emite `update:modelValue` con `''`.
Si en el mismo cambio llega un `modelValue` distinto, se conserva ese valor.

## Errores y recarga

Los errores de `cargarDirectorios` se muestran en el árbol y se registran con `console.error`
(prefijo `[gb-directory-picker]`, además del registro de tree-view). Si falla la carga de la raíz
aparece el botón "Reintentar". Un nodo que falló se vuelve a pedir al cerrarlo y abrirlo.

Con una `ref` al componente, `refrescar(): Promise<void>` recarga la raíz y las ramas abiertas sin
colapsar el árbol ni cambiar la selección (aunque la carpeta elegida ya no exista).

## Props

| Prop | Tipo | Default | Descripción |
|---|---|---|---|
| `modelValue` | `String` \| `Number` \| `null` | sin definir | ruta seleccionada (valor inicial o `v-model`) |
| `textoReintentar` | `String` | `'Reintentar'` | texto del botón que aparece si falla la carga de la raíz |
| `cargarDirectorios` | `Function` | requerido | `async (nodoPadre) => nodo[]`. `nodoPadre` es `null` para el nivel raíz |
| `campoRuta` | `String` | `'ruta'` | campo único por nodo, usado como identificador y como valor emitido al seleccionar |
| `campoNombre` | `String` | `'nombre'` | campo mostrado en cada fila |
| `campoTieneHijos` | `String` | `'tieneHijos'` | campo booleano que indica si el nodo es expandible |
| `textoCargando` | `String` | `'Cargando...'` | texto mientras se pide un nivel |
| `textoVacio` | `String` | `'Sin directorios'` | texto cuando el árbol no tiene raíces |
| `textoSinHijos` | `String` | `'Sin subdirectorios'` | texto cuando un nodo expandido no trae subdirectorios |
| `textoSinSeleccion` | `String` | `'Ninguna'` | texto mostrado como ruta actual mientras no se eligió ninguna |

## Emits

| Evento | Payload | Descripción |
|---|---|---|
| `update:modelValue` | `ruta`, o `''` al reiniciarse | junto con `seleccionar`, y al cambiar `cargarDirectorios` con algo elegido |
| `seleccionar` | `ruta` (string, valor de `nodo[campoRuta]`) | se hizo click sobre la fila de un nodo (en cualquier nivel) |

El componente no incluye botones de confirmar/cancelar: queda a cargo de quien lo use (por
ejemplo, dentro de un modal) escuchar `seleccionar` y decidir cuándo confirmar la elección.

## Estilos

El `dist` de este paquete ya incluye una copia del CSS de
[`@greenborn/vue-greenborn-tree-view`](https://github.com/Greenborn/opencode_dev/tree/main/vue-greenborn-tree-view),
pero **fija a la versión con la que se compiló**. Son estilos `scoped`: si tu proyecto instala otra
versión de tree-view, esa copia puede dejar de aplicarse. Por eso conviene importar también
`@greenborn/vue-greenborn-tree-view/style.css`.

Variables CSS propias para integrarse con cualquier paleta:

```css
:root {
  --gb-directory-picker-muted-color: #6c757d;
  --gb-directory-picker-valor-color: #212529;
  --gb-directory-picker-border-color: #dee2e6;
}
```

## Demo local

```bash
npm install
npm run dev   # puerto 5175
npm test
npm run build
```

## Publicación

Orden obligatorio, porque el workflow instala tree-view desde npm:

1. Publicar `@greenborn/vue-greenborn-tree-view` 1.1.0.
2. Configurar el trusted publisher de este paquete en npmjs.com (owner `Greenborn`, repo
   `opencode_dev`, archivo `publish-vue-greenborn-directory-picker.yml`).
3. Con los cambios commiteados, `./publicar.sh` (`--dry-run` para verificar); crea el tag
   `vue-greenborn-directory-picker-v<versión>`.

La entrada de tree-view en `package-lock.json` se escribió sin `integrity` porque 1.1.0 no estaba
publicado; una vez publicado puede completarse con `npm install`.

Para desarrollar antes de eso:
`npm install --no-save --install-links ../vue-greenborn-tree-view` (con tree-view compilado).
