<template>
  <div class="gb-line-chart">
    <div v-if="hayDatos" class="gb-line-chart__leyenda">
      <div v-for="serie in series" :key="serie.name" class="gb-line-chart__leyenda-item">
        <span class="gb-line-chart__leyenda-color" :style="{ background: serie.color || '#0d6efd' }"></span>
        <span>{{ serie.name }}</span>
      </div>
    </div>

    <div v-if="!hayDatos" class="gb-line-chart__vacio">
      <svg class="gb-line-chart__vacio-icono" viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor" aria-hidden="true">
        <path d="M0 0h1v15h15v1H0V0Zm14.817 3.113a.5.5 0 0 1 .07.704l-4.5 5.5a.5.5 0 0 1-.74.037L7.06 6.767l-3.656 5.027a.5.5 0 0 1-.808-.588l4-5.5a.5.5 0 0 1 .758-.06l2.609 2.61 4.15-5.073a.5.5 0 0 1 .704-.07Z" />
      </svg>
      Sin registros para graficar en esta página.
    </div>

    <svg
      v-else
      :viewBox="`0 0 ${ANCHO} ${alto}`"
      class="gb-line-chart__svg"
      role="img"
      :aria-label="titulo || 'Gráfico de líneas'"
      preserveAspectRatio="xMidYMid meet"
    >
      <g>
        <line
          v-for="tick in ticksY"
          :key="`grid-${tick}`"
          :x1="PAD_IZQ"
          :x2="ANCHO - PAD_DER"
          :y1="y(tick)"
          :y2="y(tick)"
          class="gb-line-chart__grid"
        />
        <text
          v-for="tick in ticksY"
          :key="`label-y-${tick}`"
          :x="PAD_IZQ - 8"
          :y="y(tick) + 3"
          text-anchor="end"
          class="gb-line-chart__eje-texto"
        >
          {{ fmt(tick) }}
        </text>
      </g>

      <g v-for="(serie, si) in series" :key="`serie-${si}`">
        <polyline
          v-for="(tramo, ti) in tramos(serie.values)"
          :key="`tramo-${si}-${ti}`"
          :points="tramo"
          fill="none"
          :stroke="serie.color || '#0d6efd'"
          :stroke-width="serie.dashed ? 1.5 : 2"
          :stroke-dasharray="serie.dashed ? '5 4' : null"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <g v-for="(valor, i) in serie.values" :key="`punto-${si}-${i}`">
          <circle
            v-if="esNumero(valor) && serie.values.length <= maxPuntos"
            :cx="x(i, serie.values.length)"
            :cy="y(valor)"
            r="2.5"
            :fill="serie.color || '#0d6efd'"
          >
            <title>{{ labels[i] }}: {{ fmt(valor) }}</title>
          </circle>
        </g>
      </g>

      <g>
        <text
          v-for="marca in marcasX"
          :key="`label-x-${marca.indice}`"
          :x="marca.x"
          :y="alto - 10"
          :text-anchor="marca.ancla"
          class="gb-line-chart__eje-texto"
        >
          {{ marca.texto }}
        </text>
      </g>
    </svg>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const ANCHO = 800
const PAD_IZQ = 46
const PAD_DER = 14
const PAD_SUP = 14
const PAD_INF = 32

const props = defineProps({
  series: { type: Array, default: () => [] },
  labels: { type: Array, default: () => [] },
  // Límites del eje Y. null => se calculan a partir de los datos (yMin con piso en 0 si hay solo valores >= 0 y yMin no se fija).
  yMax: { type: Number, default: null },
  yMin: { type: Number, default: null },
  ySufijo: { type: String, default: '%' },
  // Cantidad de decimales de ticks y tooltips (null => automático, hasta 2).
  yDecimales: { type: Number, default: null },
  // Función opcional (valor) => string que reemplaza el formateo por defecto (ticks y tooltips).
  formato: { type: Function, default: null },
  // Alto en unidades del viewBox (el ancho es 800).
  alto: { type: Number, default: 260 },
  // Se dibujan círculos por punto solo si la serie tiene esta cantidad de valores o menos.
  maxPuntos: { type: Number, default: 80 },
  titulo: { type: String, default: '' },
})

const hayDatos = computed(() =>
  props.series.some((serie) => Array.isArray(serie.values) && serie.values.length > 0)
)

function esNumero(v) {
  return typeof v === 'number' && Number.isFinite(v)
}

// Paso "bonito" (1, 2, 2.5, 5 o 10 × 10^n) para que las marcas nunca se apilen.
function pasoBonito(valor) {
  const potencia = Math.pow(10, Math.floor(Math.log10(valor)))
  const fraccion = valor / potencia
  const paso = fraccion <= 1 ? 1 : fraccion <= 2 ? 2 : fraccion <= 2.5 ? 2.5 : fraccion <= 5 ? 5 : 10
  return paso * potencia
}

const rango = computed(() => {
  const todos = props.series.flatMap((serie) => (serie.values || []).filter(esNumero))
  let min = props.yMin
  let max = props.yMax
  if (min === null || max === null) {
    const dMin = todos.length ? Math.min(...todos) : 0
    const dMax = todos.length ? Math.max(...todos) : 100
    if (min === null) min = dMin >= 0 ? 0 : dMin
    if (max === null) max = dMax
  }
  if (!(max > min)) max = min + 1
  const paso = pasoBonito((max - min) / 4)
  // Con límites automáticos se redondea hacia fuera al paso para que la grilla cierre justo.
  if (props.yMin === null) min = Math.floor(min / paso) * paso
  if (props.yMax === null) max = Math.ceil(max / paso) * paso
  return { min, max, paso }
})

const ticksY = computed(() => {
  const { min, max, paso } = rango.value
  const ticks = []
  for (let t = min; t <= max + paso * 1e-6 && ticks.length < 20; t += paso) {
    ticks.push(Number(t.toPrecision(12)))
  }
  return ticks
})

function fmt(valor) {
  if (props.formato) return props.formato(valor)
  if (!esNumero(valor)) return ''
  const texto = props.yDecimales === null
    ? String(Number(valor.toFixed(2)))
    : valor.toFixed(props.yDecimales)
  return `${texto}${props.ySufijo}`
}

function x(indice, total) {
  if (total <= 1) return (PAD_IZQ + ANCHO - PAD_DER) / 2
  return PAD_IZQ + (indice / (total - 1)) * (ANCHO - PAD_IZQ - PAD_DER)
}

function y(valor) {
  const { min, max } = rango.value
  const proporcion = Math.max(0, Math.min(1, (valor - min) / (max - min)))
  return PAD_SUP + (1 - proporcion) * (props.alto - PAD_SUP - PAD_INF)
}

// Devuelve un string de puntos por cada tramo continuo: los null/NaN cortan la línea.
function tramos(values) {
  const total = values.length
  const resultado = []
  let actual = []
  values.forEach((valor, i) => {
    if (esNumero(valor)) {
      actual.push(`${x(i, total)},${y(valor)}`)
    } else if (actual.length) {
      resultado.push(actual.join(' '))
      actual = []
    }
  })
  if (actual.length) resultado.push(actual.join(' '))
  return resultado
}

const marcasX = computed(() => {
  const total = props.labels.length
  if (!total) return []
  const cantidad = Math.min(6, total)
  const indices = new Set()
  if (cantidad === 1) {
    indices.add(0)
  } else {
    for (let i = 0; i < cantidad; i += 1) {
      indices.add(Math.round((i * (total - 1)) / (cantidad - 1)))
    }
  }
  const ordenados = [...indices].sort((a, b) => a - b)
  return ordenados.map((indice, pos) => {
    let ancla = 'middle'
    if (pos === 0 && ordenados.length > 1) ancla = 'start'
    if (pos === ordenados.length - 1 && ordenados.length > 1) ancla = 'end'
    return { indice, texto: props.labels[indice], ancla, x: x(indice, total) }
  })
})
</script>

<style scoped>
.gb-line-chart {
  width: 100%;
}
.gb-line-chart__leyenda {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}
.gb-line-chart__leyenda-item {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.875rem;
}
.gb-line-chart__leyenda-color {
  display: inline-block;
  width: 12px;
  height: 12px;
  border-radius: 2px;
}
.gb-line-chart__vacio {
  text-align: center;
  color: var(--gb-line-chart-muted-color, #6c757d);
  padding: 3rem 0;
}
.gb-line-chart__vacio-icono {
  margin-right: 0.25rem;
}
.gb-line-chart__svg {
  display: block;
  width: 100%;
  overflow: visible;
}
.gb-line-chart__grid {
  stroke: var(--gb-line-chart-border-color, #dee2e6);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}
.gb-line-chart__eje-texto {
  fill: var(--gb-line-chart-muted-color, #6c757d);
  font-size: 11px;
  font-family: system-ui, sans-serif;
}
</style>
