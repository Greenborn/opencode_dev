<template>
  <GbFileExplorer :carpetas="carpetas" :archivos="archivos" :carpeta-actual="actual" :menu-contextual="menuContextual"
    @navegar="actual = $event" @accion="({ id, item }) => ultima = `${id}: ${item.nombre}`" />
  <p class="mt-2 small">Última acción: {{ ultima || '—' }}</p>
</template>

<script setup>
  import { computed, ref } from 'vue'
  import GbFileExplorer from '../components/GbFileExplorer.vue'

  const actual = ref(null)
  const ultima = ref('')
  const menuContextual = [
    { id: 'abrir', texto: 'Abrir', icono: '↗' },
    { id: 'descargar', texto: 'Descargar', icono: '⭳', tipos: ['archivo'] },
    { id: 'renombrar', texto: 'Renombrar', icono: '✎', deshabilitada: (item) => item.nombre.startsWith('banner') },
    { separador: true },
    { id: 'eliminar', texto: 'Eliminar', icono: '🗑', peligro: true },
  ]
  const carpetas = [{ id: 1, padre_id: null, nombre: 'Logos' }, { id: 2, padre_id: 1, nombre: 'Archivo' }, { id: 3, padre_id: null, nombre: 'Fondos' }]
  const color = (c) => `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="${c}"/></svg>`
  const archivos = computed(() => [
    { id: 1, nombre: 'portada-campaña-primavera.jpg', miniatura: color('teal'), detalle: '160 × 100' },
    { id: 2, nombre: 'banner.png', miniatura: color('tomato'), detalle: '160 × 100' },
    { id: 3, nombre: 'sin-miniatura.pdf' },
  ])
</script>
