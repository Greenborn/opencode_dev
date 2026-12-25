<script setup>
/** Grilla de tarjetas. Durante la primera carga muestra esqueletos; al recargar, los datos anteriores atenuados. */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import TarjetaProducto from './TarjetaProducto.vue'
import EsqueletoTarjeta from './EsqueletoTarjeta.vue'

const props = defineProps({
  productos: { type: Array, required: true },
  cargando: { type: Boolean, default: false },
  /** Cantidad de esqueletos (el `por_pagina` pedido). */
  esperados: { type: Number, required: true },
  /** Solo en la primera grilla de la página: sus primeras imágenes se cargan de inmediato. */
  prioritaria: { type: Boolean, default: false },
  /** La grilla comparte la fila con una columna de filtros (desde 992 px). */
  conFiltros: { type: Boolean, default: false },
  nivel: { type: Number, default: 3 },
})

const ancho = ref(window.innerWidth)
const medir = () => { ancho.value = window.innerWidth }
onMounted(() => window.addEventListener('resize', medir))
onBeforeUnmount(() => window.removeEventListener('resize', medir))

const prioritarias = computed(() => {
  if (!props.prioritaria) return 0
  return ancho.value < 768 ? 2 : 4
})

/** Ancho de columna sobre el de la pantalla, con los contenedores de Bootstrap y las medidas de `.tienda-grilla`. */
const fraccion = computed(() => {
  const w = ancho.value
  const contenedor = [[1400, 1320], [1200, 1140], [992, 960], [768, 720], [576, 540]].find(([desde]) => w >= desde)
  let grilla = (contenedor ? contenedor[1] : w) - 24
  if (props.conFiltros && w >= 992) grilla *= 0.75
  const [minimo, separacion] = w >= 768 ? [200, 16] : [152, 8]
  const columnas = Math.max(1, Math.floor((grilla + separacion) / (minimo + separacion)))
  return Math.min(1, (grilla - separacion * (columnas - 1)) / columnas / w)
})
</script>

<template>
  <ul v-if="cargando && productos.length === 0" class="tienda-grilla list-unstyled mb-0" aria-busy="true" aria-label="Cargando productos">
    <li v-for="n in esperados" :key="n"><EsqueletoTarjeta /></li>
  </ul>
  <ul v-else class="tienda-grilla list-unstyled mb-0" role="list" :class="{ 'tienda-grilla--atenuada': cargando }" :aria-busy="cargando">
    <li v-for="(p, i) in productos" :key="p.id">
      <TarjetaProducto :producto="p" :prioritaria="i < prioritarias" :fraccion="fraccion" :nivel="nivel" />
    </li>
  </ul>
</template>
