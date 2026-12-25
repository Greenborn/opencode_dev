<script setup>
// Dueño: agente 5D.
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useTienda } from '../../../core/contexto.js'
import CampoTexto from '../../../componentes/cuenta/CampoTexto.vue'
import { errorPassword, mensajeError, tokenDeHash } from '../../../componentes/cuenta/util.js'

const route = useRoute()
const { http, sso } = useTienda()
const token = computed(() => tokenDeHash(route.hash))
const password = ref('')
const repetir = ref('')
const error = ref('')
const listo = ref('')
const enviando = ref(false)

async function enviar() {
  error.value = errorPassword(password.value) ?? (password.value === repetir.value ? '' : 'Las contraseñas no coinciden.')
  if (error.value !== '') return
  enviando.value = true
  try {
    listo.value = (await http.post('/cuenta/restablecer', { token: token.value, password: password.value })).mensaje
    password.value = ''
    repetir.value = ''
    // El servidor cierra todas las sesiones de la cuenta.
    if (sso.isAuthenticated.value) {
      sso.client.clearSession()
      sso.refreshState()
    }
  } catch (e) {
    console.error('[tienda] no se pudo restablecer la contraseña:', e)
    error.value = mensajeError(e)
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="mx-auto" style="max-width: 24rem">
    <h1 class="h4">Restablecer contraseña</h1>
    <div v-if="listo" class="alert alert-success" role="status">
      {{ listo }}
      <RouterLink :to="{ name: 'ingresar' }" class="alert-link d-block">Ingresar</RouterLink>
    </div>
    <div v-else-if="token === null" class="alert alert-warning" role="alert">
      El enlace está incompleto. Abrí el que te enviamos por email o pedí uno nuevo.
    </div>
    <form v-else novalidate @submit.prevent="enviar">
      <CampoTexto v-model="password" etiqueta="Contraseña nueva (mínimo 8 caracteres)" tipo="password" name="password"
        autocomplete="new-password" maxlength="128" required />
      <CampoTexto v-model="repetir" etiqueta="Repetir contraseña" tipo="password" name="repetir" autocomplete="new-password"
        maxlength="128" required />
      <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>
      <button type="submit" class="btn btn-primary w-100" :disabled="enviando">Guardar contraseña</button>
    </form>
    <p v-if="!listo" class="mt-3"><RouterLink :to="{ name: 'recuperar' }">Pedir un enlace nuevo</RouterLink></p>
  </div>
</template>
