<script setup>
// Dueño: agente 5D.
import { reactive, ref } from 'vue'
import { useTienda } from '../../../core/contexto.js'
import CampoTexto from '../../../componentes/cuenta/CampoTexto.vue'
import AvisoAceptacion from '../../../componentes/solicitudes/AvisoAceptacion.vue'
import { emailValido, errorPassword, mensajeError } from '../../../componentes/cuenta/util.js'

const { http } = useTienda()
const datos = reactive({ nombre: '', apellido: '', email: '', telefono: '', password: '', repetir: '' })
const errores = ref({})
const error = ref('')
const enviado = ref('')
const enviando = ref(false)

const campos = [
  { nombre: 'nombre', etiqueta: 'Nombre', max: 100, autocompletar: 'given-name' },
  { nombre: 'apellido', etiqueta: 'Apellido (opcional)', max: 100, autocompletar: 'family-name' },
  { nombre: 'email', etiqueta: 'Email', tipo: 'email', max: 191, autocompletar: 'email' },
  { nombre: 'telefono', etiqueta: 'Teléfono (opcional)', tipo: 'tel', max: 40, autocompletar: 'tel' },
  { nombre: 'password', etiqueta: 'Contraseña (mínimo 8 caracteres)', tipo: 'password', max: 128, autocompletar: 'new-password' },
  { nombre: 'repetir', etiqueta: 'Repetir contraseña', tipo: 'password', max: 128, autocompletar: 'new-password' },
]

function validar() {
  const salida = {}
  if (datos.nombre.trim() === '') salida.nombre = 'Ingresá tu nombre.'
  if (!emailValido(datos.email.trim())) salida.email = 'Ingresá un email válido.'
  const clave = errorPassword(datos.password)
  if (clave) salida.password = clave
  if (datos.repetir !== datos.password) salida.repetir = 'Las contraseñas no coinciden.'
  return salida
}

async function enviar() {
  error.value = ''
  errores.value = validar()
  if (Object.keys(errores.value).length > 0) return
  enviando.value = true
  const cuerpo = { nombre: datos.nombre.trim(), email: datos.email.trim(), password: datos.password }
  for (const campo of ['apellido', 'telefono']) if (datos[campo].trim() !== '') cuerpo[campo] = datos[campo].trim()
  try {
    enviado.value = (await http.post('/cuenta/registro', cuerpo)).mensaje
    datos.password = ''
    datos.repetir = ''
  } catch (e) {
    console.error('[tienda] no se pudo registrar la cuenta:', e)
    if (e.errores) errores.value = e.errores
    error.value = mensajeError(e)
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="mx-auto" style="max-width: 28rem">
    <h1 class="h4">Crear cuenta</h1>
    <div v-if="enviado" class="alert alert-success" role="status">{{ enviado }}</div>
    <form v-else novalidate @submit.prevent="enviar">
      <CampoTexto v-for="c in campos" :key="c.nombre" v-model="datos[c.nombre]" :etiqueta="c.etiqueta" :tipo="c.tipo"
        :name="c.nombre" :maxlength="c.max" :autocomplete="c.autocompletar" :error="errores[c.nombre]" />
      <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>
      <AvisoAceptacion accion="Al crear la cuenta" />
      <button type="submit" class="btn btn-primary w-100" :disabled="enviando">Crear cuenta</button>
    </form>
    <p class="mt-3"><RouterLink :to="{ name: 'ingresar' }">Ya tengo cuenta</RouterLink></p>
  </div>
</template>
