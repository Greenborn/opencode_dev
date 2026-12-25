<script setup>
import { useRoute } from 'vue-router'
import FormularioSolicitud from '../../componentes/solicitudes/FormularioSolicitud.vue'

const route = useRoute()
const pedido = typeof route.query.pedido === 'string' ? route.query.pedido : ''
</script>

<template>
  <div class="mx-auto" style="max-width: 36rem">
    <h1 class="h4">Botón de arrepentimiento</h1>
    <FormularioSolicitud arrepentimiento :pedido="pedido">
      <p>Podés revocar tu compra dentro del plazo legal. Indicá el código del pedido y el email con el que compraste.</p>
    </FormularioSolicitud>
  </div>
</template>
