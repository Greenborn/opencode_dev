<template>
  <GbFileExplorer :carpetas="carpetas" :archivos="archivos" :carpeta-actual="actual" :menu-contextual="menuContextual" :botones="botones" @boton="({ id, seleccionado }) => ultima = `${id}: ${seleccionado?.nombre ?? 'sin selección'}`" v-model:vista="vista" v-model:orden="orden" v-model:direccion="direccion"
    @navegar="actual = $event" @accion="({ id, item }) => ultima = `${id}: ${item.nombre}`" />
  <p class="mt-2 small">Última acción: {{ ultima || '—' }}</p>
</template>

<script setup>
  import { computed, ref } from 'vue'
  import GbFileExplorer from '../components/GbFileExplorer.vue'

  const actual = ref(null)
  const vista = ref('iconos')
  const orden = ref('nombre')
  const direccion = ref('asc')
  const ultima = ref('')
  const botones = [
    { id: 'nueva', texto: 'Nueva carpeta', icono: '＋' },
    { separador: true },
    { id: 'eliminar', icono: '🗑', titulo: 'Eliminar', peligro: true, deshabilitado: ({ seleccionado }) => !seleccionado },
  ]
  // Sin `tipos` la acción aplica a archivos y carpetas.
  const menuContextual = [
    { id: 'abrir', texto: 'Abrir', icono: '↗' },
    { id: 'descargar', texto: 'Descargar', icono: '⭳', tipos: ['archivo'] },
    { id: 'subcarpeta', texto: 'Nueva subcarpeta', icono: '＋', tipos: ['carpeta'] },
    { id: 'renombrar', texto: 'Renombrar', icono: '✎', deshabilitada: (item) => item.nombre.startsWith('banner') },
    { separador: true },
    { id: 'eliminar', texto: 'Eliminar', icono: '🗑', peligro: true },
  ]
  const carpetas = [{ id: 1, padre_id: null, nombre: 'Logos' }, { id: 2, padre_id: 1, nombre: 'Archivo' }, { id: 3, padre_id: null, nombre: 'Fondos' }]
  const color = (c) => `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="${c}"/></svg>`
  const cargarSimulada = (i) => new Promise((resolve, reject) => setTimeout(async () => {
    if (i % 10 === 9) return reject(new Error('fallo simulado'))
    const blob = await (await fetch(color(`hsl(${i * 37 % 360} 60% 45%)`))).blob()
    resolve(URL.createObjectURL(blob))
  }, 600))
  const archivos = computed(() => [
    { id: 1, nombre: 'portada-campaña-primavera.jpg', miniatura: color('teal'), detalle: '160 × 100', tamano: 245760, modificado: '2026-11-03T10:15:00' },
    { id: 2, nombre: 'banner.png', miniatura: color('tomato'), detalle: '160 × 100', tamano: 1887436, modificado: '2026-12-01T18:40:00' },
    { id: 3, nombre: 'sin-miniatura.pdf', tamano: 982016, modificado: '2026-10-20T09:05:00' },
    // Miniaturas diferidas: se piden recién al quedar visibles (una de cada diez falla).
    ...Array.from({ length: 60 }, (_, i) => ({
      id: 100 + i, nombre: `diferida-${i + 1}.png`, miniaturaDiferida: { clave: `demo-${i}`, cargar: () => cargarSimulada(i) },
    })),
  ])
</script>
