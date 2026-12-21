<script setup>
import { computed } from 'vue'
import { trazoBezier } from '../core/geometria.js'
import { ETIQUETAS_DEFECTO, formatear } from './textos.js'

const props = defineProps({
  conexion: { type: Object, required: true },
  desde: { type: Object, required: true },
  hasta: { type: Object, required: true },
  seleccionada: { type: Boolean, default: false },
  etiquetas: { type: Object, default: () => ({}) },
})
const etiqueta = computed(() => formatear({ ...ETIQUETAS_DEFECTO, ...props.etiquetas }.conexion, {
  origenNodo: props.conexion.origen.nodo,
  origenPuerto: props.conexion.origen.puerto,
  destinoNodo: props.conexion.destino.nodo,
  destinoPuerto: props.conexion.destino.puerto,
}))
const d = computed(() => trazoBezier(props.desde, props.hasta))
</script>

<template>
  <path
    :class="['gb-ne-conexion', { 'gb-ne-conexion--seleccionada': seleccionada }]"
    :d="d"
    fill="none"
    role="img"
    :aria-label="etiqueta"
    :data-conexion-id="conexion.id"
  />
</template>
