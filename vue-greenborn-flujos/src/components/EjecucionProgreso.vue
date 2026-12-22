<template>
  <div class="ejecucion-progreso border rounded p-2 mb-2 bg-body">
    <div class="d-flex justify-content-between align-items-center gap-2 mb-1">
      <strong class="text-truncate">{{ ejecucion.flujo_nombre }}</strong>
      <div class="d-flex align-items-center gap-2">
        <span class="badge" :class="claseEstado">{{ textoEstado }}</span>
        <button
          v-if="puedeCancelar && ejecucion.estado === 'en_curso'"
          type="button"
          class="btn btn-sm btn-danger"
          @click="$emit('cancelar', ejecucion.ejecucion_id)"
        >
          Cancelar
        </button>
      </div>
    </div>

    <div
      class="progress mb-2"
      role="progressbar"
      aria-label="Progreso de la ejecución"
      :aria-valuenow="progreso.porcentaje"
      aria-valuemin="0"
      aria-valuemax="100"
      style="height: 14px"
    >
      <div class="progress-bar" :style="{ width: `${progreso.porcentaje}%` }">
        {{ progreso.terminados }}/{{ progreso.total }}
      </div>
    </div>

    <ol class="list-unstyled mb-0 small">
      <li v-for="paso in pasosOrdenados" :key="paso.orden" class="mb-1">
        <div class="d-flex align-items-center gap-2">
          <span class="badge" :class="claseEstadoPaso(paso.estado)">{{ textoEstadoPaso(paso.estado) }}</span>
          <span class="text-truncate">{{ paso.nodo_id }}</span>
          <span v-if="paso.codigo_salida !== null && paso.codigo_salida !== undefined" class="text-secondary">
            (código {{ paso.codigo_salida }})
          </span>
        </div>
        <pre v-if="mostrarSalida && paso.salida" class="salida-paso bg-body-tertiary rounded p-2 mt-1 mb-0">{{ paso.salida }}</pre>
      </li>
    </ol>

    <div v-if="ejecucion.error" class="text-danger small mt-1">{{ ejecucion.error }}</div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { calcularProgreso } from '../progreso.js';
import { CLASE_ESTADO_EJECUCION, CLASE_ESTADO_PASO, TEXTO_ESTADO_EJECUCION, TEXTO_ESTADO_PASO } from '../textos.js';

const props = defineProps({
  ejecucion: { type: Object, required: true },
  mostrarSalida: { type: Boolean, default: true },
  puedeCancelar: { type: Boolean, default: false },
});

defineEmits(['cancelar']);

const progreso = computed(() => calcularProgreso(props.ejecucion));
const pasosOrdenados = computed(() => [...(props.ejecucion.pasos ?? [])].sort((a, b) => a.orden - b.orden));
const textoEstado = computed(() => TEXTO_ESTADO_EJECUCION[props.ejecucion.estado] ?? props.ejecucion.estado);
const claseEstado = computed(() => CLASE_ESTADO_EJECUCION[props.ejecucion.estado] ?? 'text-bg-light');

function textoEstadoPaso(estado) {
  return TEXTO_ESTADO_PASO[estado] ?? estado;
}

function claseEstadoPaso(estado) {
  return CLASE_ESTADO_PASO[estado] ?? 'text-bg-light';
}
</script>

<style scoped>
.salida-paso {
  max-height: 160px;
  overflow: auto;
  white-space: pre-wrap;
  font-size: 0.8rem;
}
</style>
