<template>
  <div v-if="parametros.html && !parametros.texto_plano" class="gmm-dialog-confirm" v-html="parametros.texto"></div>
  <div v-else class="gmm-dialog-confirm gmm-texto-plano">{{ parametros.texto }}</div>
</template>

<script setup>
defineProps(['parametros'])
</script>