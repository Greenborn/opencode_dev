<script setup>
import { computed, ref } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { formatearPrecio } from '../../core/formato.js'
import { useCarritoStore } from '../../stores/carrito.js'
import ImagenTienda from '../ImagenTienda.vue'
import SelectorCantidad from '../SelectorCantidad.vue'

const props = defineProps({ item: { type: Object, required: true } })
const emit = defineEmits(['navegar'])
const { config } = useTienda()
const carrito = useCarritoStore()
const error = ref('')
// Recrea el selector tras un rechazo para que vuelva a mostrar la cantidad real.
const intento = ref(0)
const nombre = computed(() => props.item.nombre ?? 'Producto no disponible')
const precio = (cent) => formatearPrecio(cent, config.region)

async function ejecutar(accion, contexto) {
  error.value = ''
  try {
    await accion()
  } catch (e) {
    console.error(`[tienda] no se pudo ${contexto}:`, e)
    error.value = e.name === 'ErrorApi' ? e.message : 'Ocurrió un error inesperado. Probá de nuevo.'
    intento.value += 1
  }
}
const cambiar = (cantidad) => ejecutar(() => carrito.cambiar(props.item.id, cantidad), 'cambiar la cantidad')
const quitar = () => ejecutar(() => carrito.quitar(props.item.id), 'quitar el producto')
</script>

<template>
  <li class="list-group-item px-0 d-flex gap-2">
    <div class="flex-shrink-0" style="width: 4rem">
      <ImagenTienda :imagen-id="item.imagen_id" alt="" :fraccion="0.15" />
    </div>
    <div class="flex-grow-1 text-break" style="min-width: 0">
      <RouterLink v-if="item.slug" :to="{ name: 'producto', params: { slug: item.slug } }" class="fw-semibold"
        @click="emit('navegar')">{{ nombre }}</RouterLink>
      <span v-else class="fw-semibold">{{ nombre }}</span>
      <div v-if="item.variante_texto" class="small text-body-secondary">{{ item.variante_texto }}</div>
      <div v-if="Number.isSafeInteger(item.precio_unitario_cent)" class="small">{{ precio(item.precio_unitario_cent) }} c/u</div>
      <div v-if="item.disponible === false" class="small text-danger">No disponible en esa cantidad</div>
      <div class="d-flex flex-wrap gap-2 align-items-center justify-content-between mt-1">
        <SelectorCantidad :key="intento" :model-value="item.cantidad" :min="item.cantidad_minima ?? 1" :max="item.cantidad_maxima"
          :paso="item.multiplo ?? 1" :etiqueta="`cantidad de ${nombre}`" :deshabilitado="carrito.cargando" @update:model-value="cambiar" />
        <strong v-if="Number.isSafeInteger(item.total_cent)">{{ precio(item.total_cent) }}</strong>
        <button type="button" class="btn btn-link btn-sm text-danger p-0" data-quitar :disabled="carrito.cargando"
          :aria-label="`Quitar ${nombre}`" @click="quitar">Quitar</button>
      </div>
      <div v-if="error" class="small text-danger" role="alert">{{ error }}</div>
    </div>
  </li>
</template>
