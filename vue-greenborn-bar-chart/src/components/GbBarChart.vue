<template>
  <div class="gb-bar-chart">
    <div v-if="hayDatos && mostrarLeyenda" class="gb-bar-chart__leyenda">
      <div v-for="(serie, si) in series" :key="`ley-${si}`" class="gb-bar-chart__leyenda-item">
        <span class="gb-bar-chart__leyenda-color" :style="{ background: colorSerie(serie) }"></span>
        <span>{{ serie.name }}</span>
      </div>
    </div>

    <div v-if="!hayDatos" class="gb-bar-chart__vacio">
      <svg class="gb-bar-chart__vacio-icono" viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor" aria-hidden="true">
        <path d="M4 11H2v3h2v-3zm5-4H7v7h2V7zm5-5h-2v12h2V2zm-2-1a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1h-2zM6 7a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7zm-5 4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1v-3z" />
      </svg>
      {{ textoVacio }}
    </div>

    <svg
      v-else
      :viewBox="`0 0 ${ANCHO} ${alto}`"
      class="gb-bar-chart__svg"
      role="img"
      :aria-label="titulo || 'Gráfico de barras'"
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
          class="gb-bar-chart__grid"
        />
        <text
          v-for="tick in ticksY"
          :key="`label-y-${tick}`"
          :x="PAD_IZQ - 8"
          :y="y(tick) + 3"
          text-anchor="end"
          class="gb-bar-chart__eje-texto"
        >
          {{ fmt(tick) }}
        </text>
        <!-- Línea base (valor cero, o el borde del rango si el cero queda fuera) -->
        <line :x1="PAD_IZQ" :x2="ANCHO - PAD_DER" :y1="yBase" :y2="yBase" class="gb-bar-chart__base" />
      </g>

      <g v-for="(serie, si) in series" :key="`serie-${si}`">
        <g v-for="(valor, i) in serie.values" :key="`barra-${si}-${i}`">
          <rect
            v-if="esNumero(valor)"
            :x="xBarra(i, si)"
            :y="barra(valor).y"
            :width="anchoBarra"
            :height="barra(valor).alto"
            :rx="radioEfectivo(barra(valor).alto)"
            :fill="colorBarra(serie, i)"
            class="gb-bar-chart__barra"
            :class="{ 'gb-bar-chart__barra--interactiva': interactivo }"
            @click="emitir('click', $event, si, i)"
            @dblclick="emitir('dblclick', $event, si, i)"
          >
            <title>{{ textoTooltip(serie, si, i) }}</title>
          </rect>
          <text
            v-if="mostrarValores && esNumero(valor)"
            :x="xBarra(i, si) + anchoBarra / 2"
            :y="valor >= 0 ? barra(valor).y - 4 : barra(valor).y + barra(valor).alto + 11"
            text-anchor="middle"
            class="gb-bar-chart__valor"
          >
            {{ fmt(valor) }}
          </text>
        </g>
      </g>

      <g>
        <text
          v-for="marca in marcasX"
          :key="`label-x-${marca.indice}`"
          :x="marca.x"
          :y="alto - 10"
          text-anchor="middle"
          class="gb-bar-chart__eje-texto"
        >
          {{ marca.texto }}
        </text>
      </g>
    </svg>
  </div>
</template>

<script setup>
import { computed, getCurrentInstance } from 'vue'

const ANCHO = 800
const PAD_IZQ = 46
const PAD_DER = 14
const PAD_SUP = 18
const PAD_INF = 32
// Proporción de cada banda (una por etiqueta) que ocupa el grupo de barras.
const OCUPACION_BANDA = 0.7
const COLOR_DEFECTO = '#0d6efd'
// Máximo de etiquetas del eje X dibujadas; si hay más se muestran saltando de a k para que no se pisen.
const MAX_MARCAS_X = 12

const props = defineProps({
  // [{ name, color?, colors?: string[], values: number[] }]. `colors` pinta cada barra por separado (gana sobre `color`).
  series: { type: Array, default: () => [] },
  labels: { type: Array, default: () => [] },
  // Límites del eje Y. null => se calculan a partir de los datos. Las barras siempre incluyen el cero salvo que yMin/yMax lo excluyan.
  yMax: { type: Number, default: null },
  yMin: { type: Number, default: null },
  ySufijo: { type: String, default: '' },
  // Cantidad de decimales de ticks y tooltips (null => automático, hasta 2).
  yDecimales: { type: Number, default: null },
  // Función opcional (valor) => string que reemplaza el formateo por defecto (ticks, valores y tooltips).
  formato: { type: Function, default: null },
  // Función opcional ({ serie, serieIndex, index, label, value, texto }) => string | string[] con el tooltip de la barra.
  tooltip: { type: Function, default: null },
  // Alto en unidades del viewBox (el ancho es 800).
  alto: { type: Number, default: 260 },
  // Ancho máximo de cada barra, en unidades del viewBox.
  maxBarra: { type: Number, default: 36 },
  // Radio de las esquinas de la barra, en unidades del viewBox.
  radio: { type: Number, default: 4 },
  // null => leyenda solo si hay más de una serie.
  leyenda: { type: Boolean, default: null },
  // Dibuja el valor sobre cada barra.
  mostrarValores: { type: Boolean, default: false },
  titulo: { type: String, default: '' },
  textoVacio: { type: String, default: 'Sin registros para graficar.' },
})

const emit = defineEmits(['click', 'dblclick'])

// El cursor de mano solo si alguien escucha los eventos (un listener en el padre llega como prop onClick/onDblclick).
const interactivo = computed(() => {
  const p = getCurrentInstance()?.vnode.props || {}
  return Boolean(p.onClick || p.onDblclick)
})

const hayDatos = computed(() =>
  props.series.some((serie) => Array.isArray(serie.values) && serie.values.some(esNumero))
)

const mostrarLeyenda = computed(() => (props.leyenda === null ? props.series.length > 1 : props.leyenda))

function esNumero(v) {
  return typeof v === 'number' && Number.isFinite(v)
}

function colorSerie(serie) {
  return serie.color || COLOR_DEFECTO
}

function colorBarra(serie, i) {
  return (Array.isArray(serie.colors) && serie.colors[i]) || colorSerie(serie)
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
    // Las barras nacen del cero: el rango automático siempre lo incluye.
    const dMin = todos.length ? Math.min(0, ...todos) : 0
    const dMax = todos.length ? Math.max(0, ...todos) : 1
    if (min === null) min = dMin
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
  // Se parte de un múltiplo del paso para que el cero siempre sea una marca cuando está dentro del rango.
  for (let t = Math.ceil(min / paso - 1e-9) * paso; t <= max + paso * 1e-6 && ticks.length < 20; t += paso) {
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

function y(valor) {
  const { min, max } = rango.value
  const proporcion = Math.max(0, Math.min(1, (valor - min) / (max - min)))
  return PAD_SUP + (1 - proporcion) * (props.alto - PAD_SUP - PAD_INF)
}

// Valor donde nacen las barras: el cero, acotado al rango visible.
const yBase = computed(() => y(Math.max(rango.value.min, Math.min(rango.value.max, 0))))

function barra(valor) {
  const yValor = y(valor)
  return { y: Math.min(yValor, yBase.value), alto: Math.abs(yValor - yBase.value) }
}

function radioEfectivo(alto) {
  return Math.min(props.radio, anchoBarra.value / 2, alto / 2)
}

const cantidadBandas = computed(() => Math.max(props.labels.length, ...props.series.map((s) => (s.values || []).length), 1))
const anchoBanda = computed(() => (ANCHO - PAD_IZQ - PAD_DER) / cantidadBandas.value)
const anchoBarra = computed(() => {
  const n = Math.max(props.series.length, 1)
  return Math.min(props.maxBarra, (anchoBanda.value * OCUPACION_BANDA) / n)
})

function xBarra(indice, serieIndex) {
  const n = props.series.length
  const grupo = anchoBarra.value * n
  const inicio = PAD_IZQ + indice * anchoBanda.value + (anchoBanda.value - grupo) / 2
  return inicio + serieIndex * anchoBarra.value
}

const marcasX = computed(() => {
  const total = props.labels.length
  if (!total) return []
  const salto = Math.ceil(total / MAX_MARCAS_X)
  const marcas = []
  for (let i = 0; i < total; i += salto) {
    marcas.push({ indice: i, texto: props.labels[i], x: PAD_IZQ + (i + 0.5) * anchoBanda.value })
  }
  return marcas
})

function infoBarra(serie, serieIndex, indice) {
  const value = serie.values[indice]
  return { serie, serieIndex, index: indice, label: props.labels[indice], value }
}

function textoTooltip(serie, serieIndex, indice) {
  const info = infoBarra(serie, serieIndex, indice)
  const etiqueta = info.label === undefined ? '' : `${info.label}: `
  // Con una sola serie el nombre sobra; con varias identifica la barra.
  const nombre = props.series.length > 1 && serie.name ? `${serie.name} = ` : ''
  const texto = `${etiqueta}${nombre}${fmt(info.value)}`
  if (!props.tooltip) return texto
  const personalizado = props.tooltip({ ...info, texto })
  return Array.isArray(personalizado) ? personalizado.join('\n') : personalizado
}

// Payload de click/dblclick: { serieIndex, index, label, value, serie, event }.
function emitir(nombre, event, serieIndex, indice) {
  const serie = props.series[serieIndex]
  emit(nombre, { ...infoBarra(serie, serieIndex, indice), event })
}
</script>

<style scoped>
.gb-bar-chart {
  width: 100%;
}
.gb-bar-chart__leyenda {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}
.gb-bar-chart__leyenda-item {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.875rem;
}
.gb-bar-chart__leyenda-color {
  display: inline-block;
  width: 12px;
  height: 12px;
  border-radius: 2px;
}
.gb-bar-chart__vacio {
  text-align: center;
  color: var(--gb-bar-chart-muted-color, #6c757d);
  padding: 3rem 0;
}
.gb-bar-chart__vacio-icono {
  margin-right: 0.25rem;
}
.gb-bar-chart__svg {
  display: block;
  width: 100%;
  overflow: visible;
}
.gb-bar-chart__grid {
  stroke: var(--gb-bar-chart-border-color, #dee2e6);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}
.gb-bar-chart__base {
  stroke: var(--gb-bar-chart-muted-color, #6c757d);
  stroke-width: 1;
}
.gb-bar-chart__eje-texto,
.gb-bar-chart__valor {
  fill: var(--gb-bar-chart-muted-color, #6c757d);
  font-size: 11px;
  font-family: system-ui, sans-serif;
}
.gb-bar-chart__barra {
  transition: opacity 0.15s;
}
.gb-bar-chart__barra:hover {
  opacity: 0.8;
}
.gb-bar-chart__barra--interactiva {
  cursor: pointer;
}
</style>
