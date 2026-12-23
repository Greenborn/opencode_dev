# @greenborn/vue-greenborn-node-editor

Lienzo de grafos (nodos, puertos y conexiones) al estilo n8n, para Vue 3, en SVG/DOM nativo y sin dependencias de terceros.

Separa dos cosas:

- **Grafo** (este paquete): modelo, validación, serialización, deshacer/rehacer y el lienzo interactivo. No ejecuta nada.
- **Motor de flujo** (fuera de este paquete): interpreta el grafo y ejecuta los nodos.

## Instalación

```bash
npm i @greenborn/vue-greenborn-node-editor
```

Requiere Vue ^3.3 como peer dependency.

## Uso con v-model

```vue
<script setup>
import { ref } from 'vue'
import { crearGrafo } from '@greenborn/vue-greenborn-node-editor'
import { GrafoLienzo } from '@greenborn/vue-greenborn-node-editor/vue'
import '@greenborn/vue-greenborn-node-editor/style.css'

const grafo = crearGrafo()
const json = ref(null) // { version: 1, nodos, conexiones }
</script>

<template>
  <GrafoLienzo v-model="json" :grafo="grafo" style="height: 500px" />
</template>
```

`modelValue` es el JSON de `grafo.serializar()`. Se emite `update:modelValue` en cada cambio.

## Uso con grafo e historial

```vue
<script setup>
import { crearGrafo, crearHistorial } from '@greenborn/vue-greenborn-node-editor'
const grafo = crearGrafo()
const historial = crearHistorial(grafo)
</script>
<template>
  <GrafoLienzo :grafo="grafo" :historial="historial" @cambio="guardar" />
</template>
```

Si no se pasa `historial`, el componente crea uno propio.

## Props de GrafoLienzo

| Prop | Tipo | Defecto | Descripción |
|---|---|---|---|
| `grafo` | Object | requerido | Resultado de `crearGrafo()` |
| `historial` | Object | `null` | Resultado de `crearHistorial(grafo)` |
| `modelValue` | Object | `null` | JSON del grafo (v-model) |
| `soloLectura` | Boolean | `false` | Desactiva edición |
| `cuadricula` | Boolean | `true` | Muestra la cuadrícula |
| `zoomMin` / `zoomMax` | Number | `0.25` / `2.5` | Límites de zoom |
| `zoomPaso` | Number | `1.1` | Factor por paso de zoom |
| `dimensiones` | Object | `null` | Medidas de nodos y puertos |
| `generarId` | Function | `crypto.randomUUID()` | Generador de ids |
| `seleccionPorRectangulo` | Boolean | `true` | Marquesina de selección |
| `etiquetas` | Object | `{}` | Textos accesibles (p. ej. `lienzo`) |

## Eventos

`cambio`, `update:modelValue`, `error-validacion`, `vista`, `nodo-movido`, `conexion-creada`, `seleccion`, `nodos-eliminados`, `conexion-eliminada`, `historial`.

## Slots

- `nodo`: reemplaza el contenido de un nodo (recibe los datos del nodo y su estado).

## Métodos expuestos (expose)

Vía `ref`: `ajustarVista()`, `restablecerVista()`, `zoomRueda(deltaY, punto)`, `panearVista(dx, dy)`, `cancelarArrastre()`, `refrescar()`, y los refs `nodos`, `conexiones`, `vista`, `seleccion`, junto con el resto de las operaciones de `useLienzo`.

## Controles opcionales

`ControlesLienzo` muestra los botones Acercar, Alejar, Ajustar vista y Restablecer vista. Es autónomo: recibe el lienzo en la prop `controlesDe` (el `ref` de `GrafoLienzo`) y emite `acercar`, `alejar`, `ajustar` y `restablecer`. Prop opcional `centro` (punto del zoom) y `etiquetas` para traducir.

```vue
<div style="position: relative">
  <GrafoLienzo ref="lienzo" :grafo="grafo" />
  <ControlesLienzo v-if="lienzo" :controles-de="lienzo" style="position: absolute; top: 8px; right: 8px" />
</div>
```

## Atajos de teclado

| Tecla | Acción |
|---|---|
| Supr / Retroceso | Borra la selección |
| Ctrl+Z | Deshace |
| Ctrl+Y / Ctrl+Shift+Z | Rehace |
| Escape | Cancela el arrastre o la conexión en curso |
| Rueda | Zoom |
| Shift/Ctrl/Cmd + clic | Suma a la selección |

## Gestos táctiles

| Gesto | Acción |
|---|---|
| Un dedo sobre el fondo | Desplaza la vista |
| Un dedo sobre un nodo | Selecciona y arrastra el nodo |
| Arrastrar desde un puerto | Crea una conexión (no hace falta tocar justo encima) |
| Tocar cerca de una conexión | La selecciona |
| Dos dedos | Zoom y desplazamiento |

## Variables CSS

Se definen en `.gb-ne-lienzo` y tienen tema oscuro automático: `--gb-ne-fondo`, `--gb-ne-cuadricula`, `--gb-ne-nodo-fondo`, `--gb-ne-nodo-borde`, `--gb-ne-seleccion`, `--gb-ne-puerto`, `--gb-ne-puerto-ok`, `--gb-ne-puerto-error`, `--gb-ne-conexion`, `--gb-ne-conexion-seleccionada`, `--gb-ne-texto`, `--gb-ne-marquesina`.

## Colores

Los colores se controlan con la prop `tema`: un objeto `{ clave: valor }` con claves en camelCase. Cada clave se convierte en una variable CSS `--gb-ne-*` aplicada en el contenedor del lienzo. Las claves desconocidas se ignoran con `console.error`; si `tema` no es un objeto plano se lanza un `Error`.

```vue
<script setup>
import { GrafoLienzo, temaClaro, temaOscuro } from '@greenborn/vue-greenborn-node-editor'
const tema = { ...temaOscuro, seleccion: '#ff7a00' }
</script>

<template>
  <GrafoLienzo v-model="modelo" :grafo="grafo" :tema="tema" />
</template>
```

`temaClaro` y `temaOscuro` son objetos con todas las claves, listos para usar o como base.

| Clave | Variable CSS |
|---|---|
| `fondo` | `--gb-ne-fondo` |
| `cuadricula` | `--gb-ne-cuadricula` |
| `nodoFondo` | `--gb-ne-nodo-fondo` |
| `nodoBorde` | `--gb-ne-nodo-borde` |
| `seleccion` | `--gb-ne-seleccion` |
| `puerto` | `--gb-ne-puerto` |
| `puertoOk` | `--gb-ne-puerto-ok` |
| `puertoError` | `--gb-ne-puerto-error` |
| `conexion` | `--gb-ne-conexion` |
| `conexionSeleccionada` | `--gb-ne-conexion-seleccionada` |
| `texto` | `--gb-ne-texto` |
| `marquesina` | `--gb-ne-marquesina` |

También se pueden sobrescribir con CSS puro, sin usar la prop:

```css
:root { --gb-ne-fondo: #101820; }
.mi-lienzo .gb-ne-lienzo { --gb-ne-nodo-fondo: #fffbe6; --gb-ne-seleccion: #ff7a00; }
```

El tema oscuro se activa solo con `prefers-color-scheme: dark`, salvo que se pase `tema`: en ese caso los valores del objeto tienen prioridad.

## Demo

```bash
npm run dev   # http://localhost:5175
```

## Pruebas

```bash
npm test               # núcleo
npm run test:componente # componentes Vue
```

## Limitaciones

- No ejecuta flujos ni valida tipos de datos entre puertos (sin motor de ejecución).
- El contenido del slot `nodo` usa `foreignObject`, con soporte irregular en Safari.
- Sin virtualización: pensado para grafos de cientos de nodos, no de miles.
- El grafo no detecta cambios hechos fuera del componente (por ejemplo `grafo.agregarNodo` directo); hay que llamar a `refrescar()`.
- El historial guarda instantáneas completas del grafo.

## API del núcleo (independiente de Vue)

```js
import { crearGrafo, crearHistorial } from '@greenborn/vue-greenborn-node-editor';

const grafo = crearGrafo();
const historial = crearHistorial(grafo);

historial.ejecutar((g) => {
  g.agregarNodo({ id: 'inicio', tipo: 'manual', x: 0, y: 0, salidas: [{ id: 'out', nombre: 'Salida' }] });
  g.agregarNodo({
    id: 'accion',
    tipo: 'http',
    x: 240,
    y: 0,
    entradas: [{ id: 'in', nombre: 'Entrada' }],
    datos: { url: 'https://ejemplo.test' },
  });
  g.conectar({
    id: 'c1',
    origen: { nodo: 'inicio', puerto: 'out' },
    destino: { nodo: 'accion', puerto: 'in' },
  });
});

historial.deshacer();
const json = grafo.serializar(); // guardar
grafo.cargar(json);             // restaurar
```

## Reglas del grafo

- Cada nodo tiene `id` único, `tipo`, posición `x`/`y` y puertos `entradas` y `salidas` con `id` y `nombre`.
- Una conexión va de una **salida** a una **entrada**.
- Una entrada admite **una** conexión entrante. Una salida admite varias salientes.
- No hay conexiones de un nodo consigo mismo ni duplicadas.
- Los argumentos requeridos se validan; si falta uno o es inválido, la operación lanza un `Error` con el motivo.
- `serializar()` devuelve `{ version: 1, nodos, conexiones }`, apto para JSON. `cargar()` rechaza versiones distintas.
