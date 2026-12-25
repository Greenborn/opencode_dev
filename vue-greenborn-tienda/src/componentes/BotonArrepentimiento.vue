<script setup>
const props = defineProps({ pedido: { type: String, default: null } })
</script>

<template>
  <RouterLink :to="props.pedido === null ? '/arrepentimiento' : { path: '/arrepentimiento', query: { pedido: props.pedido } }"
    class="btn btn-outline-secondary btn-sm" data-boton-arrepentimiento>Botón de arrepentimiento</RouterLink>
</template>
