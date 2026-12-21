<script setup>
import { computed } from 'vue'
import { dimensionesDeNodo, posicionPuerto } from '../core/geometria.js'
import { ETIQUETAS_DEFECTO, formatear } from './textos.js'

const props = defineProps({
  nodo: { type: Object, required: true, validator: (n) => { if (!n || typeof n.id !== 'string') { console.error('NodoVista: nodo inválido'); return false } return true } },
  config: { type: Object, required: true },
  seleccionado: { type: Boolean, default: false },
  arrastrable: { type: Boolean, default: false },
  puertoResaltado: { type: Object, default: null },
  etiquetas: { type: Object, default: () => ({}) },
})
const textos = computed(() => ({ ...ETIQUETAS_DEFECTO, ...props.etiquetas }))
const etiquetaNodo = computed(() => formatear(textos.value.nodo, { tipo: props.nodo.tipo, titulo: titulo.value }))
function etiquetaPuerto(p) {
  const plantilla = p.lado === 'entrada' ? textos.value.puertoEntrada : textos.value.puertoSalida
  return formatear(plantilla, { nombre: p.nombre, id: props.nodo.id })
}

const dim = computed(() => dimensionesDeNodo(props.nodo, props.config))
const titulo = computed(() => (props.nodo.datos && props.nodo.datos.titulo ? props.nodo.datos.titulo : props.nodo.id))
const puertos = computed(() => {
  const r = props.config.radioPuerto
  const lista = []
  for (const lado of ['entrada', 'salida']) {
    const ps = lado === 'entrada' ? props.nodo.entradas : props.nodo.salidas
    ps.forEach((p, i) => {
      const pos = posicionPuerto(props.nodo, lado, i, props.config)
      lista.push({
        ...p, lado, cx: pos.x, cy: pos.y,
        // Los nombres de puerto van por fuera del nodo: entradas a la izquierda, salidas a la derecha.
        tx: lado === 'entrada' ? pos.x - r - 6 : pos.x + r + 6,
        ancla: lado === 'entrada' ? 'end' : 'start',
      })
    })
  }
  return lista
})

function claseResaltado(p) {
  const r = props.puertoResaltado
  if (r === null || r.puerto !== p.id) return ''
  return r.ok ? 'gb-ne-puerto--ok' : 'gb-ne-puerto--error'
}
</script>

<template>
  <g
    :class="['gb-ne-nodo', { 'gb-ne-nodo--seleccionado': seleccionado, 'gb-ne-nodo--arrastrable': arrastrable }]"
    :aria-selected="seleccionado ? 'true' : 'false'"
    role="group"
    tabindex="0"
    :aria-label="etiquetaNodo"
    :data-nodo-id="nodo.id"
  >
    <rect class="gb-ne-nodo-cuerpo" :x="nodo.x" :y="nodo.y" :width="dim.ancho" :height="dim.alto" rx="6" />
    <rect class="gb-ne-cabecera" :x="nodo.x" :y="nodo.y" :width="dim.ancho" :height="config.altoCabecera" rx="6" />
    <text class="gb-ne-titulo" :x="nodo.x + 10" :y="nodo.y + 14">{{ titulo }}</text>
    <text class="gb-ne-tipo" :x="nodo.x + 10" :y="nodo.y + 27">{{ nodo.tipo }}</text>
    <foreignObject
      v-if="$slots.nodo"
      :x="nodo.x + 10"
      :y="nodo.y + config.altoCabecera + 6"
      :width="dim.ancho - 20"
      :height="dim.alto - config.altoCabecera - 12"
    >
      <slot name="nodo" :nodo="nodo" :seleccionado="seleccionado" />
    </foreignObject>
    <template v-for="p in puertos" :key="p.lado + p.id">
      <circle
        :class="['gb-ne-puerto', claseResaltado(p)]"
        role="button"
        tabindex="0"
        :aria-label="etiquetaPuerto(p)"
        :data-nodo-id="nodo.id"
        :data-puerto-id="p.id"
        :data-lado="p.lado"
        :cx="p.cx"
        :cy="p.cy"
        :r="config.radioPuerto"
      />
      <text class="gb-ne-puerto-etiqueta" :x="p.tx" :y="p.cy + 4" :text-anchor="p.ancla">{{ p.nombre }}</text>
    </template>
  </g>
</template>
