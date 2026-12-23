<template>
  <div class="d-flex justify-content-end gap-2 p-2">
    <button type="button" class="btn btn-secondary" @click="parametros.cerrar()">Cancelar</button>
    <button type="button" class="btn btn-success" data-help="flujos-config-aceptar" @click="parametros._modalState.aplicar?.()">
      Aceptar
    </button>
  </div>
</template>

<script setup>
defineProps({
  parametros: { type: Object, required: true },
});
</script>
