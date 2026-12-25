<script setup>
import { computed, ref, watch } from 'vue'
import { urlMiniatura } from '@greenborn/vue-greenborn-imagenes'
import { GbImageViewer } from '@greenborn/vue-greenborn-image-viewer'
import '@greenborn/vue-greenborn-image-viewer/style.css'
import { useTienda } from '../../core/contexto.js'
import ImagenTienda from '../ImagenTienda.vue'

const ANCHO_AMPLIADA = 1600
const props = defineProps({
  /** `imagenes` de la ficha: { id, imagen_id, variante_id, alt }. */
  imagenes: { type: Array, required: true },
  varianteId: { type: Number, default: null },
  nombre: { type: String, required: true },
})
const tienda = useTienda()
const indice = ref(0)
const ampliada = ref(null)
const errorAmpliar = ref(false)

/** Primero las de la variante, luego las generales. */
const visibles = computed(() => [
  ...props.imagenes.filter((i) => i.variante_id !== null && i.variante_id === props.varianteId),
  ...props.imagenes.filter((i) => i.variante_id === null),
])
const actual = computed(() => visibles.value[indice.value])
const alt = (imagen) => (imagen && imagen.alt ? imagen.alt : props.nombre)

watch(() => visibles.value.map((i) => i.id).join(','), () => { indice.value = 0 })
watch(() => (actual.value ? actual.value.imagen_id : null), () => {
  ampliada.value = null
  errorAmpliar.value = false
})

function mover(paso) {
  const total = visibles.value.length
  if (total > 0) indice.value = (indice.value + paso + total) % total
}

// El visor necesita las medidas reales: se leen al descargar la miniatura grande.
function ampliar() {
  const imagenId = actual.value.imagen_id
  const src = urlMiniatura({ base: tienda.imagenes.base, id: imagenId, ancho: ANCHO_AMPLIADA })
  errorAmpliar.value = false
  const img = new Image()
  img.onload = () => {
    if (actual.value && actual.value.imagen_id === imagenId) {
      ampliada.value = { src, ancho: img.naturalWidth, alto: img.naturalHeight }
    }
  }
  img.onerror = (evento) => {
    console.error(`[tienda] no se pudo ampliar la imagen ${imagenId}:`, evento)
    errorAmpliar.value = true
  }
  img.src = src
}
</script>

<template>
  <div class="tienda-galeria" @keydown.left="mover(-1)" @keydown.right="mover(1)" @keydown.esc="ampliada = null">
    <template v-if="ampliada">
      <div style="height: min(70vh, 32rem)">
        <GbImageViewer :src="ampliada.src" :alt="alt(actual)" :ancho="ampliada.ancho" :alto="ampliada.alto" />
      </div>
      <button type="button" class="btn btn-outline-secondary btn-sm mt-2" @click="ampliada = null">Cerrar ampliación</button>
    </template>
    <template v-else>
      <ImagenTienda :key="actual ? actual.imagen_id : 'sin'" :imagen-id="actual ? actual.imagen_id : null" :alt="alt(actual)" :fraccion="0.5" />
      <button v-if="actual && tienda.imagenes" type="button" class="btn btn-outline-secondary btn-sm mt-2" @click="ampliar">Ampliar</button>
      <p v-if="errorAmpliar" class="small text-danger mt-1 mb-0" role="alert">No se pudo ampliar la imagen.</p>
    </template>
    <ul v-if="visibles.length > 1" class="list-unstyled d-flex gap-2 overflow-auto mt-2 mb-0 p-1">
      <li v-for="(imagen, i) in visibles" :key="imagen.id" style="width: 4.5rem" class="flex-shrink-0">
        <button type="button" class="btn p-1 w-100 border" :class="{ 'border-primary border-2': i === indice }"
          :aria-pressed="i === indice" :aria-label="`Imagen ${i + 1} de ${visibles.length}`" @click="indice = i">
          <ImagenTienda :imagen-id="imagen.imagen_id" alt="" :fraccion="0.1" />
        </button>
      </li>
    </ul>
  </div>
</template>
