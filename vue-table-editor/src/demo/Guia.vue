<template>
  <section class="guia">
    <h2>{{ titulo }}</h2>
    <p class="guia-titulo">Qué probar y qué hay que observar</p>
    <ol><slot /></ol>
  </section>
</template>

<script setup>
defineProps({ titulo: { type: String, required: true } })
</script>
