<template>
  <GbFileExplorer :carpetas="carpetas" :archivos="archivos" :carpeta-actual="actual" @navegar="actual = $event" />
</template>

<script setup>
  import { computed, ref } from 'vue'
  import GbFileExplorer from '../components/GbFileExplorer.vue'

  const actual = ref(null)
  const carpetas = [{ id: 1, padre_id: null, nombre: 'Logos' }, { id: 2, padre_id: 1, nombre: 'Archivo' }, { id: 3, padre_id: null, nombre: 'Fondos' }]
  const color = (c) => `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="${c}"/></svg>`
  const archivos = computed(() => [
    { id: 1, nombre: 'portada-campaña-primavera.jpg', miniatura: color('teal'), detalle: '160 × 100' },
    { id: 2, nombre: 'banner.png', miniatura: color('tomato'), detalle: '160 × 100' },
    { id: 3, nombre: 'sin-miniatura.pdf' },
  ])
</script>
