<script setup>
import { GbImagen } from '@greenborn/vue-greenborn-imagenes'
import '@greenborn/vue-greenborn-imagenes/style.css'
import { useTienda } from '../core/contexto.js'

defineProps({
  imagenId: { type: String, default: null },
  alt: { type: String, required: true },
  proporcion: { type: String, default: '1 / 1' },
  fraccion: { type: Number, default: 0.5 },
  ajuste: { type: String, default: 'cover' },
  /** Carga inmediata, sin esperar al observador. */
  prioritaria: { type: Boolean, default: false },
})
const { imagenes } = useTienda()
</script>

<template>
  <GbImagen v-if="imagenes && imagenId" :imagen="imagenId" :alt="alt" :proporcion="proporcion" :fraccion="fraccion"
    :ajuste="ajuste" :prioritaria="prioritaria" />
  <div v-else class="bg-body-secondary d-flex align-items-center justify-content-center text-body-secondary small w-100"
    :style="{ aspectRatio: proporcion }" role="img" :aria-label="alt">Sin imagen</div>
</template>
