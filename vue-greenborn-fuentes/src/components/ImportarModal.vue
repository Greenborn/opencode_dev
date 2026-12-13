<script setup>
import GbImportarFuentes from './GbImportarFuentes.vue'

defineProps({ parametros: { type: Object, required: true } })
</script>

<template>
  <GbImportarFuentes
    :biblioteca="parametros.biblioteca"
    :puede-reemplazar="parametros.puede('editar')"
    @terminada="parametros.alCambiar()"
  />
</template>
