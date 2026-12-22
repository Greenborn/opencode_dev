<template>
  <div>
    <p class="small text-secondary mb-2">
      Iniciada: {{ formatear(ejecucion.iniciado_en) }}
      · Terminada: {{ formatear(ejecucion.terminado_en) }}
      · Disparo: {{ ejecucion.disparo }}
    </p>
    <EjecucionProgreso :ejecucion="ejecucion" />
  </div>
</template>

<script setup>
import EjecucionProgreso from './EjecucionProgreso.vue';

// Cuerpo de modal: recibe la ejecución completa (con pasos y salidas) en `parametros`.
const props = defineProps({
  parametros: { type: Object, required: true },
});

const ejecucion = props.parametros.ejecucion;

function formatear(valor) {
  return valor ? new Date(valor).toLocaleString('es-AR') : '-';
}
</script>
