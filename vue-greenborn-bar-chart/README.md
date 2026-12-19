# @greenborn/vue-greenborn-bar-chart

Gráfico de barras en SVG para Vue 3, sin librerías de gráficos de terceros. Dibuja barras simples o
agrupadas (varias series) sobre un eje Y configurable, con grilla, leyenda, valores negativos,
color por barra, tooltips nativos, valores opcionales sobre las barras y eventos `click` /
`dblclick`. Pensado para reemplazar los gráficos de barras de Chart.js del área administrativa
(conteos por día, variaciones porcentuales, estadísticas).

Hermano de `@greenborn/vue-greenborn-line-chart`: mismos nombres de props (`series`, `labels`,
`yMax`, `yMin`, `ySufijo`, `yDecimales`, `formato`, `alto`, `titulo`) y mismas variables CSS.

## Instalación

```bash
npm install @greenborn/vue-greenborn-bar-chart
```

```js
import { GbBarChart } from '@greenborn/vue-greenborn-bar-chart'
import '@greenborn/vue-greenborn-bar-chart/style.css'
```

## Uso básico

```vue
<template>
  <GbBarChart :series="series" :labels="labels" titulo="Precios cargados" />
</template>

<script setup>
import { GbBarChart } from '@greenborn/vue-greenborn-bar-chart'

const labels = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie']
const series = [{ name: 'Precios cargados', color: '#16a34a', values: [10, 25, 18, 40, 32] }]
</script>
```

### Color por barra, negativos, tooltip y eventos

```vue
<GbBarChart
  :series="[{ name: 'Variación (%)', values: variaciones, colors: variaciones.map(v => v >= 0 ? '#2e9e5b' : '#d64545') }]"
  :labels="periodos"
  y-sufijo="%"
  :tooltip="({ texto, index }) => [texto, `Productos comparados: ${comparados[index]}`]"
  @dblclick="({ index }) => abrirDetalle(periodos[index])"
/>
```

## Props

| Prop | Tipo | Default | Descripción |
|---|---|---|---|
| `series` | `Array` | `[]` | `[{ name, color?, colors?, values: number[] }]`. `color` default `#0d6efd`; `colors` es un array con un color por barra y gana sobre `color` |
| `labels` | `Array` | `[]` | etiquetas del eje X, una por cada posición de `values` |
| `yMax` | `Number` | `null` | máximo del eje Y. `null` = automático (redondeado a un paso "bonito") |
| `yMin` | `Number` | `null` | mínimo del eje Y. `null` = automático; el rango automático siempre incluye el cero |
| `ySufijo` | `String` | `''` | sufijo de ticks, valores y tooltips (ignorado si se pasa `formato`) |
| `yDecimales` | `Number` | `null` | decimales de ticks y tooltips; `null` = hasta 2 sin ceros sobrantes |
| `formato` | `Function` | `null` | `(valor) => string` para ticks, valores y tooltips (ej. miles con `toLocaleString`) |
| `tooltip` | `Function` | `null` | `({ serie, serieIndex, index, label, value, texto }) => string \| string[]`; reemplaza el texto del tooltip (un array se une en varias líneas) |
| `alto` | `Number` | `260` | alto del viewBox (el ancho es 800); el SVG escala al ancho del contenedor |
| `maxBarra` | `Number` | `36` | ancho máximo de cada barra (unidades del viewBox) |
| `radio` | `Number` | `4` | radio de las esquinas de las barras |
| `leyenda` | `Boolean` | `null` | `null` = leyenda solo si hay más de una serie; `true`/`false` la fuerzan |
| `mostrarValores` | `Boolean` | `false` | dibuja el valor sobre cada barra |
| `titulo` | `String` | `''` | usado como `aria-label` del SVG; si está vacío se usa "Gráfico de barras" |
| `textoVacio` | `String` | `'Sin registros para graficar.'` | texto del estado vacío |

Si ninguna serie tiene valores numéricos se muestra el estado vacío en vez del SVG. Los valores
`null`/`NaN` no dibujan barra. Las barras nacen de la línea del cero; si `yMin`/`yMax` lo dejan
fuera del rango, nacen del borde más cercano. Con más de 12 etiquetas el eje X muestra una de cada
*k* para que no se pisen (las barras y sus tooltips siguen siendo todas).

## Emits

| Evento | Payload |
|---|---|
| `click` | `{ serie, serieIndex, index, label, value, event }` |
| `dblclick` | `{ serie, serieIndex, index, label, value, event }` |

Ambos se emiten al interactuar con una barra. Solo se muestra cursor de mano si el padre escucha
alguno de los dos. `dblclick` es el evento nativo del navegador: no hace falta detectar dos clicks
seguidos como en Chart.js.

## Estilos

Todo el CSS vive en `<style scoped>` dentro del componente. Variables CSS para integrarse con
cualquier paleta:

```css
:root {
  --gb-bar-chart-muted-color: #6c757d;
  --gb-bar-chart-border-color: #dee2e6;
}
```

El `import '@greenborn/vue-greenborn-bar-chart/style.css'` sigue siendo necesario por convención
(mismo patrón que el resto de los paquetes Greenborn), aunque hoy ese archivo no agregue reglas propias.

## Límites

Solo barras verticales (agrupadas, no apiladas). Para líneas, `vue-greenborn-line-chart`; para
dona/torta no hay paquete propio todavía.

## Demo local

```bash
npm install
npm run dev
```

Abre en `http://localhost:5175`.
