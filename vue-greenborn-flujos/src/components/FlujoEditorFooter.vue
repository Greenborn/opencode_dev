<template>
  <div class="d-flex justify-content-end gap-2">
    <button type="button" class="btn btn-secondary" @click="parametros.cerrar()">Cancelar</button>
    <button
      type="button"
      class="btn btn-success"
      :disabled="estado.guardando"
      @click="estado.guardar?.()"
    >
      {{ estado.guardando ? 'Guardando...' : 'Guardar' }}
    </button>
  </div>
</template>

<script setup>
import { computed } from 'vue';

// Pie del modal del editor: invoca las funciones que registra el cuerpo en `_modalState`.
const props = defineProps({
  parametros: { type: Object, required: true },
});

const estado = computed(() => props.parametros._modalState);
</script>
