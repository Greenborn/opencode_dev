<script setup>
// Retorno del SSO de Google.
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { SsoCallback } from '@greenborn/vue-greenborn-sso-front'
import { useTienda } from '../../core/contexto.js'
import { useCarritoStore } from '../../stores/carrito.js'

const router = useRouter()
const { sso } = useTienda()
const carrito = useCarritoStore()
const fallo = ref(false)

async function listo() {
  const guardada = sso.getAndClearRedirectUrl()
  try {
    await carrito.fusionar()
  } catch (error) {
    console.error('[tienda] no se pudo unir el carrito tras ingresar:', error)
  }
  if (guardada && new URL(guardada, window.location.origin).origin === window.location.origin) window.location.replace(guardada)
  else router.replace('/')
}
</script>

<template>
  <div class="container py-4 text-center">
    <SsoCallback :auto-redirect="false" @success="listo" @error="fallo = true" @no-params="fallo = true" />
    <RouterLink v-if="fallo" :to="{ name: 'ingresar' }" class="btn btn-primary">Volver a ingresar</RouterLink>
  </div>
</template>
