<script setup>
defineProps({
  mensaje: { type: String, required: true },
  alReintentar: { type: Function, required: true },
})
</script>

<template>
  <main class="container py-5 text-center" role="alert">
    <h1 class="h4">No se pudo abrir la tienda</h1>
    <p class="text-body-secondary">{{ mensaje }}</p>
    <button type="button" class="btn btn-primary" @click="alReintentar()">Reintentar</button>
  </main>
</template>
