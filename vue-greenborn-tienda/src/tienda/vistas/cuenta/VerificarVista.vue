<script setup>
// Dueño: agente 5D. Exige el token del enlace y la contraseña de la cuenta.
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useTienda } from '../../../core/contexto.js'
import CampoTexto from '../../../componentes/cuenta/CampoTexto.vue'
import { mensajeError, tokenDeHash } from '../../../componentes/cuenta/util.js'

const route = useRoute()
const { http } = useTienda()
const token = computed(() => tokenDeHash(route.hash))
const password = ref('')
const error = ref('')
const listo = ref('')
const enviando = ref(false)

async function enviar() {
  error.value = ''
  if (password.value === '') {
    error.value = 'Ingresá la contraseña de tu cuenta.'
    return
  }
  enviando.value = true
  try {
    listo.value = (await http.post('/cuenta/verificar', { token: token.value, password: password.value })).mensaje
    password.value = ''
  } catch (e) {
    console.error('[tienda] no se pudo verificar la cuenta:', e)
    error.value = mensajeError(e)
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="mx-auto" style="max-width: 24rem">
    <h1 class="h4">Verificar cuenta</h1>
    <div v-if="listo" class="alert alert-success" role="status">
      {{ listo }}
      <RouterLink :to="{ name: 'ingresar' }" class="alert-link d-block">Ingresar</RouterLink>
    </div>
    <div v-else-if="token === null" class="alert alert-warning" role="alert">
      El enlace está incompleto. Abrí el que te enviamos por email.
    </div>
    <form v-else novalidate @submit.prevent="enviar">
      <p>Para activar tu cuenta ingresá la contraseña que elegiste al registrarte.</p>
      <CampoTexto v-model="password" etiqueta="Contraseña" tipo="password" name="password" autocomplete="current-password" required />
      <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>
      <button type="submit" class="btn btn-primary w-100" :disabled="enviando">Verificar</button>
    </form>
    <p v-if="!listo" class="mt-3"><RouterLink :to="{ name: 'recuperar' }">Restablecer la contraseña</RouterLink></p>
  </div>
</template>
