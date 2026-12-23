<template>
  <div class="d-flex justify-content-end gap-2 p-2">
    <button type="button" class="btn btn-secondary" @click="parametros.cerrar()">
      {{ parametros._modalState.editable === false ? 'Cerrar' : 'Cancelar' }}
    </button>
    <button
      v-if="parametros._modalState.editable !== false"
      type="button"
      class="btn btn-success"
      data-help="flujos-nodo-aplicar"
      @click="parametros._modalState.aplicar?.()"
    >
      Aplicar
    </button>
  </div>
</template>

<script setup>
defineProps({
  parametros: { type: Object, required: true },
});
</script>
