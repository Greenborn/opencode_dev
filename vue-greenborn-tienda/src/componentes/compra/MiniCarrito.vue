<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { formatearPrecio } from '../../core/formato.js'
import { useCarritoStore } from '../../stores/carrito.js'
import LineaCarrito from './LineaCarrito.vue'

const { config } = useTienda()
const carrito = useCarritoStore()
const cerrarBoton = ref(null)
let volverA = null
const subtotal = computed(() => (carrito.totales ? formatearPrecio(carrito.totales.total_cent, config.region) : null))

// Lleva el foco al panel al abrirlo y lo devuelve al cerrarlo.
watch(() => carrito.abierto, async (abierto) => {
  if (abierto) {
    volverA = document.activeElement
    await nextTick()
    cerrarBoton.value?.focus()
  } else if (volverA) {
    volverA.focus()
    volverA = null
  }
}, { immediate: true })

const cerrar = () => { carrito.abierto = false }
</script>

<template>
  <aside v-if="carrito.abierto" class="position-fixed top-0 end-0 h-100 bg-body border-start shadow d-flex flex-column"
    style="z-index: 1045; width: min(22rem, 100%)" role="dialog" aria-label="Carrito" @keydown.esc="cerrar">
    <div class="d-flex justify-content-between align-items-center p-3 border-bottom">
      <h2 class="h5 mb-0">Tu carrito ({{ carrito.cantidadTotal }})</h2>
      <button ref="cerrarBoton" type="button" class="btn-close" aria-label="Cerrar" @click="cerrar"></button>
    </div>
    <div class="flex-grow-1 overflow-auto px-3">
      <p v-if="carrito.items.length === 0" class="py-3">El carrito está vacío.</p>
      <ul v-else class="list-group list-group-flush">
        <LineaCarrito v-for="item in carrito.items" :key="item.id" :item="item" @navegar="cerrar" />
      </ul>
    </div>
    <div class="p-3 border-top">
      <p v-if="subtotal && carrito.items.length" class="d-flex justify-content-between fw-bold">
        <span>Total</span><span>{{ subtotal }}</span>
      </p>
      <RouterLink :to="{ name: 'carrito' }" class="btn btn-primary w-100" @click="cerrar">Ver carrito</RouterLink>
    </div>
  </aside>
</template>
