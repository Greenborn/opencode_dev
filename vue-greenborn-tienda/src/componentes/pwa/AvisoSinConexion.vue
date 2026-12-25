<script setup>
import { useSinConexion } from '../../pwa/ciclo.js'

const sinConexion = useSinConexion()
</script>

<template>
  <div role="status" aria-live="polite">
    <p v-if="sinConexion" class="alert alert-warning rounded-0 text-center small mb-0" data-sin-conexion>
      No hay conexión. No se puede comprar ni pagar hasta que vuelva.
    </p>
  </div>
</template>
