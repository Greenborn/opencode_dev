<script setup>
// Dueño: agente 5D.
import { ref } from 'vue'
import { useTienda } from '../../../core/contexto.js'
import CampoTexto from '../../../componentes/cuenta/CampoTexto.vue'
import { emailValido, mensajeError } from '../../../componentes/cuenta/util.js'

const { http } = useTienda()
const email = ref('')
const error = ref('')
const enviado = ref('')
const enviando = ref(false)

async function enviar() {
  error.value = ''
  if (!emailValido(email.value.trim())) {
    error.value = 'Ingresá un email válido.'
    return
  }
  enviando.value = true
  try {
    enviado.value = (await http.post('/cuenta/recuperar', { email: email.value.trim() })).mensaje
  } catch (e) {
    console.error('[tienda] no se pudo pedir la recuperación:', e)
    error.value = mensajeError(e)
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="mx-auto" style="max-width: 24rem">
    <h1 class="h4">Recuperar contraseña</h1>
    <div v-if="enviado" class="alert alert-success" role="status">{{ enviado }}</div>
    <form v-else novalidate @submit.prevent="enviar">
      <CampoTexto v-model="email" etiqueta="Email" tipo="email" name="email" autocomplete="email" required />
      <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>
      <button type="submit" class="btn btn-primary w-100" :disabled="enviando">Enviar enlace</button>
    </form>
    <p class="mt-3"><RouterLink :to="{ name: 'ingresar' }">Volver a ingresar</RouterLink></p>
  </div>
</template>
