<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useTienda } from '../../core/contexto.js'
import { useInstalar } from '../../pwa/oferta.js'

/** No se ofrece mientras se compra o se ingresa. */
const SIN_OFERTA = ['carrito', 'checkout', 'pedido', 'cuenta-pedido', 'ingresar', 'login-redirect', 'registro', 'verificar', 'recuperar', 'restablecer']

const route = useRoute()
const { pwa, config } = useTienda()
const instalar = useInstalar()
const visible = computed(() => pwa !== null && pwa.ofrecer.value
  && typeof route.name === 'string' && !SIN_OFERTA.includes(route.name))
</script>

<template>
  <div v-if="visible" role="region" aria-label="Instalar la aplicación" data-instalacion
    class="border-top bg-body p-2 d-flex flex-wrap gap-2 align-items-center justify-content-center small">
    <span class="text-break">Instalá la app de {{ config.marca.nombre }}</span>
    <button type="button" class="btn btn-primary btn-sm" data-instalar @click="instalar">Instalar</button>
    <button type="button" class="btn btn-outline-secondary btn-sm" data-ahora-no @click="pwa.rechazar()">Ahora no</button>
  </div>
</template>
