<script setup>
// Dueño: agente 5D.
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTienda } from '../../../core/contexto.js'
import { useAvisos } from '../../../core/avisos.js'
import { useCarritoStore } from '../../../stores/carrito.js'
import CampoTexto from '../../../componentes/cuenta/CampoTexto.vue'
import { volverSeguro } from '../../../componentes/cuenta/util.js'

const route = useRoute()
const router = useRouter()
const { sso, config } = useTienda()
const carrito = useCarritoStore()
const avisos = useAvisos()
const email = ref('')
const password = ref('')
const error = ref('')
const enviando = ref(false)
const registroLocal = computed(() => config.clientes.registroLocal)

function continuar() {
  const volver = volverSeguro(route.query.volver)
  return router.replace(volver === null ? { name: 'cuenta' } : volver)
}

async function ingresar() {
  error.value = ''
  if (email.value.trim() === '' || password.value === '') {
    error.value = 'Ingresá tu email y tu contraseña.'
    return
  }
  enviando.value = true
  try {
    await sso.loginLocal(email.value.trim(), password.value)
    // La respuesta del login no trae los permisos.
    const perfil = await sso.fetchMe()
    if (!perfil.authenticated) console.error('[tienda] ingreso correcto pero no se pudo leer el perfil:', perfil.error)
  } catch (e) {
    console.error('[tienda] no se pudo ingresar:', e)
    error.value = e.status ? e.message : 'No se pudo conectar con el servidor. Probá de nuevo.'
    enviando.value = false
    return
  }
  try {
    await carrito.fusionar()
  } catch (e) {
    console.error('[tienda] no se pudo unir el carrito tras ingresar:', e)
    avisos.advertencia('Ingresaste, pero no pudimos unir el carrito que tenías. Revisalo antes de comprar.')
  }
  await continuar()
}

function ingresarGoogle() {
  sso.login()
}

onMounted(async () => {
  try {
    await sso.bootstrap()
    if (sso.isAuthenticated.value) await continuar()
  } catch (e) {
    console.error('[tienda] no se pudo verificar la sesión:', e)
    error.value = 'No se pudo verificar tu sesión. Probá ingresar de nuevo.'
  }
})
</script>

<template>
  <div class="mx-auto" style="max-width: 24rem">
    <h1 class="h4">Ingresar</h1>
    <form novalidate @submit.prevent="ingresar">
      <CampoTexto v-model="email" etiqueta="Email" tipo="email" name="email" autocomplete="email" required />
      <CampoTexto v-model="password" etiqueta="Contraseña" tipo="password" name="password" autocomplete="current-password" required />
      <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>
      <button type="submit" class="btn btn-primary w-100" :disabled="enviando">Ingresar</button>
    </form>
    <button v-if="config.clientes.ingresoGoogle" type="button" class="btn btn-outline-secondary w-100 mt-2" data-google
      @click="ingresarGoogle">Ingresar con Google</button>
    <p v-if="registroLocal" class="mt-3 d-flex flex-wrap justify-content-between gap-2">
      <RouterLink :to="{ name: 'recuperar' }">Olvidé mi contraseña</RouterLink>
      <RouterLink :to="{ name: 'registro' }">Crear cuenta</RouterLink>
    </p>
  </div>
</template>
