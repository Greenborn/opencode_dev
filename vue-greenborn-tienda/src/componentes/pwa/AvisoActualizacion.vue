<script setup>
import { useRoute } from 'vue-router'
import { useTienda } from '../../core/contexto.js'

const route = useRoute()
const { pwa } = useTienda()
</script>

<template>
  <div v-if="pwa !== null && pwa.hayActualizacion.value && route.name !== 'checkout'" role="status" data-actualizacion
    class="border-top bg-body p-2 d-flex flex-wrap gap-2 align-items-center justify-content-center small">
    <span>Hay una versión nueva.</span>
    <button type="button" class="btn btn-primary btn-sm" :disabled="pwa.actualizando.value" @click="pwa.actualizar()">Actualizar</button>
  </div>
</template>
