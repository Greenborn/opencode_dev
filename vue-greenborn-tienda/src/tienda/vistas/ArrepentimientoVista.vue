<script setup>
import { reactive, ref } from 'vue'
import { useTienda } from '../../core/contexto.js'

const { http } = useTienda()
const datos = reactive({ nombre: '', email: '', pedido_codigo: '', mensaje: '' })
const errores = ref({})
const error = ref('')
const enviando = ref(false)
const codigo = ref(null)

const campos = [
  { nombre: 'nombre', etiqueta: 'Nombre y apellido', tipo: 'text', max: 150, requerido: true, autocompletar: 'name' },
  { nombre: 'email', etiqueta: 'Email', tipo: 'email', max: 200, requerido: true, autocompletar: 'email' },
  { nombre: 'pedido_codigo', etiqueta: 'Código de pedido (opcional)', tipo: 'text', max: 24, requerido: false, autocompletar: 'off' },
]

function validar() {
  const salida = {}
  if (datos.nombre.trim() === '') salida.nombre = 'Ingresá tu nombre.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email.trim())) salida.email = 'Ingresá un email válido.'
  return salida
}

async function enviar() {
  error.value = ''
  errores.value = validar()
  if (Object.keys(errores.value).length > 0) return
  enviando.value = true
  const cuerpo = { tipo: 'arrepentimiento', nombre: datos.nombre.trim(), email: datos.email.trim() }
  if (datos.pedido_codigo.trim()) cuerpo.pedido_codigo = datos.pedido_codigo.trim()
  if (datos.mensaje.trim()) cuerpo.mensaje = datos.mensaje.trim()
  try {
    codigo.value = (await http.post('/solicitudes', cuerpo)).codigo
  } catch (e) {
    console.error('[tienda] no se pudo enviar la solicitud de arrepentimiento:', e)
    if (e.errores) errores.value = e.errores
    error.value = e.name === 'ErrorApi' ? e.message : 'Ocurrió un error inesperado. Probá de nuevo.'
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="mx-auto" style="max-width: 36rem">
    <h1 class="h4">Botón de arrepentimiento</h1>
    <div v-if="codigo" class="alert alert-success" role="status">
      Recibimos tu solicitud. Tu código de gestión es <strong data-codigo>{{ codigo }}</strong>. Guardalo.
    </div>
    <form v-else novalidate @submit.prevent="enviar">
      <p>Podés revocar tu compra dentro del plazo legal. Completá tus datos y te vamos a contactar.</p>
      <div v-for="c in campos" :key="c.nombre" class="mb-3">
        <label :for="`arr-${c.nombre}`" class="form-label">{{ c.etiqueta }}</label>
        <input :id="`arr-${c.nombre}`" v-model="datos[c.nombre]" :type="c.tipo" class="form-control" :maxlength="c.max"
          :required="c.requerido" :autocomplete="c.autocompletar" :class="{ 'is-invalid': errores[c.nombre] }"
          :aria-invalid="Boolean(errores[c.nombre])" :aria-describedby="errores[c.nombre] ? `arr-${c.nombre}-error` : undefined" />
        <div v-if="errores[c.nombre]" :id="`arr-${c.nombre}-error`" class="invalid-feedback">{{ errores[c.nombre] }}</div>
      </div>
      <div class="mb-3">
        <label for="arr-mensaje" class="form-label">Mensaje (opcional)</label>
        <textarea id="arr-mensaje" v-model="datos.mensaje" class="form-control" rows="3" maxlength="2000"></textarea>
      </div>
      <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>
      <button type="submit" class="btn btn-primary" :disabled="enviando">Enviar solicitud</button>
    </form>
  </div>
</template>
