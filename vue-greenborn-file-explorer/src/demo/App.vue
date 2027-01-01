<template>
  <p><label><input v-model="personalizado" type="checkbox"> Textos y slot de ícono personalizados</label></p>
  <GbFileExplorer :carpetas="carpetas" :archivos="archivos" :carpeta-actual="actual" v-bind="textos"
    :menu-contextual="menu.acciones.value" :botones="barra.botones.value" permitir-soltar
    v-model:zoom="zoom" v-model:vista="vista" v-model:orden="orden" v-model:direccion="direccion"
    @navegar="actual = $event" @seleccionar="seleccionado = $event" @abrir="anotar(`abrir: ${$event.nombre}`)"
    @accion="({ id, item }) => anotar(`acción ${id}: ${item.nombre}`)" @boton="({ id }) => anotar(`botón ${id}`)"
    @soltar-archivos="soltados">
    <template #inicio-barra>
      <select class="demo-selector" aria-label="Ir a" @change="actual = $event.target.value ? Number($event.target.value) : null">
        <option value="">Ir a…</option>
        <option v-for="c in carpetas" :key="c.id" :value="c.id">{{ c.nombre }}</option>
      </select>
    </template>
    <template #acciones><button type="button" @click="actual = 999">Carpeta inexistente</button></template>
    <template #estado><span>zoom ×{{ zoom }} · {{ seleccionado ? seleccionado.tipo : 'sin selección' }}</span></template>
    <template v-if="personalizado" #icono-carpeta="{ abierta }"><span aria-hidden="true">{{ abierta ? '📂' : '📁' }}</span></template>
  </GbFileExplorer>
  <p class="mt-2 small">Última acción: {{ ultima || '—' }}</p>
</template>

<script setup>
  import { computed, ref } from 'vue'
  import { GbFileExplorer, crearBotonesBarra, crearMenuContextual } from '../index.js'

  const actual = ref(null)
  const zoom = ref(1)
  const vista = ref('iconos')
  const orden = ref('nombre')
  const direccion = ref('asc')
  const ultima = ref('')
  const seleccionado = ref(null)
  const personalizado = ref(false)
  const textos = computed(() => (personalizado.value
    ? { textoVacio: 'Nothing here', textoSinResultados: 'No results', textoBuscar: 'Search', textoCargando: 'Loading…', textoArbolVacio: 'No folders', etiquetaListado: 'Folder content' }
    : {}))
  const anotar = (texto) => { ultima.value = texto }

  const carpetas = ref([{ id: 1, padre_id: null, nombre: 'Logos' }, { id: 2, padre_id: 1, nombre: 'Archivo' }, { id: 3, padre_id: null, nombre: 'Fondos' }, { id: 4, padre_id: 2, nombre: '2025' }])
  let siguienteId = 1000
  function nuevaCarpeta(padreId) {
    const id = siguienteId++
    carpetas.value = [...carpetas.value, { id, padre_id: padreId, nombre: `Nueva ${id}` }]
  }

  const barra = crearBotonesBarra([{ id: 'nueva', texto: 'Nueva carpeta', icono: '＋', ejecutar: ({ carpetaActual }) => nuevaCarpeta(carpetaActual) }])
  barra.registrar([
    { separador: true },
    {
      id: 'eliminar', icono: '🗑', titulo: 'Eliminar', peligro: true,
      deshabilitado: ({ seleccionado: item }) => !item, ejecutar: ({ seleccionado: item }) => eliminar(item),
    },
  ])

  // Sin `tipos` la acción aplica a archivos y carpetas.
  const menu = crearMenuContextual([
    { id: 'abrir', texto: 'Abrir', icono: '↗' },
    { id: 'descargar', texto: 'Descargar', icono: '⭳', tipos: ['archivo'] },
  ])
  menu.registrar([
    { id: 'subcarpeta', texto: 'Nueva subcarpeta', icono: '＋', tipos: ['carpeta'], ejecutar: (item) => nuevaCarpeta(item.id) },
    {
      id: 'renombrar', texto: 'Renombrar', icono: '✎', tipos: ['carpeta'],
      ejecutar: (item) => { carpetas.value = carpetas.value.map((c) => (c.id === item.id ? { ...c, nombre: `${c.nombre} *` } : c)) },
    },
    { separador: true },
    { id: 'eliminar', texto: 'Eliminar', icono: '🗑', peligro: true, ejecutar: (item) => eliminar(item) },
  ])

  const color = (c) => `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="${c}"/></svg>`
  const cargarSimulada = (i) => new Promise((resolve, reject) => setTimeout(async () => {
    if (i % 10 === 9) return reject(new Error('fallo simulado'))
    const blob = await (await fetch(color(`hsl(${i * 37 % 360} 60% 45%)`))).blob()
    resolve(URL.createObjectURL(blob))
  }, 600))
  // Archivos por carpeta (`null` es la raíz).
  const porCarpeta = ref(new Map([[null, [
    { id: 1, nombre: 'portada-campaña-primavera.jpg', miniatura: color('teal'), detalle: '160 × 100', tamano: 245760, modificado: '2026-11-03T10:15:00' },
    { id: 2, nombre: 'banner.png', miniatura: color('tomato'), detalle: '160 × 100', tamano: 1887436, modificado: '2026-12-01T18:40:00' },
    { id: 3, nombre: 'sin-miniatura.pdf', tamano: 982016, modificado: '2026-10-20T09:05:00' },
    // Miniaturas diferidas: se piden recién al quedar visibles (una de cada diez falla).
    ...Array.from({ length: 60 }, (_, i) => ({
      id: 100 + i, nombre: `diferida-${i + 1}.png`, miniaturaDiferida: { clave: `demo-${i}`, cargar: () => cargarSimulada(i) },
    })),
  ]]]))
  const archivos = computed(() => porCarpeta.value.get(actual.value) ?? [])

  function eliminar(item) {
    if (item.tipo === 'carpeta') carpetas.value = carpetas.value.filter((c) => c.id !== item.id)
    else porCarpeta.value.set(actual.value, archivos.value.filter((a) => a.id !== item.id))
  }
  function soltados(lista, carpetaId) {
    const nuevos = lista.map((f) => ({ id: siguienteId++, nombre: f.name, tamano: f.size, modificado: f.lastModified }))
    porCarpeta.value.set(carpetaId, [...(porCarpeta.value.get(carpetaId) ?? []), ...nuevos])
    anotar(`soltados: ${nuevos.length}`)
  }
</script>

<style>
  body { font-family: system-ui, sans-serif; }
</style>
