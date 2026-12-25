<script setup>
// Alta de solicitudes ARCO y de arrepentimiento (3.23). No pide datos de más.
import { computed, reactive, ref } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { formatearFecha } from '../../core/formato.js'
import { DERECHOS_ARCO, emailValido, mensajeDeError } from './opciones.js'

const props = defineProps({
  arrepentimiento: { type: Boolean, default: false },
  pedido: { type: String, default: '' },
})
const { http, config } = useTienda()
const datos = reactive({ tipo: '', nombre: '', email: '', pedido_codigo: props.pedido, mensaje: '' })
const errores = ref({})
const error = ref('')
const enviando = ref(false)
const alta = ref(null)
const prefijo = props.arrepentimiento ? 'arr' : 'arco'

const campos = computed(() => [
  { nombre: 'nombre', etiqueta: 'Nombre y apellido', tipo: 'text', max: 150, requerido: true, autocompletar: 'name' },
  { nombre: 'email', etiqueta: props.arrepentimiento ? 'Email de la compra' : 'Email', tipo: 'email', max: 200, requerido: true, autocompletar: 'email' },
  {
    nombre: 'pedido_codigo',
    etiqueta: props.arrepentimiento ? 'Código de pedido' : 'Código de pedido (opcional)',
    tipo: 'text', max: 24, requerido: props.arrepentimiento, autocompletar: 'off',
  },
])

function validar() {
  const salida = {}
  if (!props.arrepentimiento && datos.tipo === '') salida.tipo = 'Elegí qué querés pedir.'
  if (datos.nombre.trim() === '') salida.nombre = 'Ingresá tu nombre.'
  if (!emailValido(datos.email.trim())) salida.email = 'Ingresá un email válido.'
  if (props.arrepentimiento && datos.pedido_codigo.trim() === '') salida.pedido_codigo = 'Ingresá el código de tu pedido.'
  return salida
}

async function enviar() {
  error.value = ''
  errores.value = validar()
  if (Object.keys(errores.value).length > 0) return
  enviando.value = true
  const cuerpo = {
    tipo: props.arrepentimiento ? 'arrepentimiento' : datos.tipo,
    nombre: datos.nombre.trim(),
    email: datos.email.trim(),
  }
  for (const campo of ['pedido_codigo', 'mensaje']) if (datos[campo].trim() !== '') cuerpo[campo] = datos[campo].trim()
  try {
    alta.value = await http.post('/solicitudes', cuerpo)
  } catch (e) {
    console.error(`[tienda] no se pudo enviar la solicitud de ${cuerpo.tipo}:`, e)
    if (e.errores) errores.value = e.errores
    error.value = mensajeDeError(e)
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div v-if="alta" class="alert alert-success" role="status">
    <p>Recibimos tu solicitud. Tu código de seguimiento es <strong data-codigo>{{ alta.codigo }}</strong>. Guardalo.</p>
    <p v-if="alta.verificacion_requerida">
      Te enviamos por email un código de 6 dígitos. Ingresalo en el seguimiento para verificar que el email es tuyo:
      sin ese paso no podemos avanzar.
    </p>
    <p v-if="alta.vence_en">Plazo de respuesta: hasta el {{ formatearFecha(alta.vence_en, config.region, { dateStyle: 'long' }) }}.</p>
    <RouterLink :to="`/solicitudes/${encodeURIComponent(alta.codigo)}`" class="alert-link" data-seguimiento>
      Ver el seguimiento
    </RouterLink>
  </div>
  <form v-else novalidate @submit.prevent="enviar">
    <slot />
    <div v-if="!arrepentimiento" class="mb-3">
      <label :for="`${prefijo}-tipo`" class="form-label">Qué querés pedir</label>
      <select :id="`${prefijo}-tipo`" v-model="datos.tipo" class="form-select" required :class="{ 'is-invalid': errores.tipo }"
        :aria-invalid="Boolean(errores.tipo)" :aria-describedby="errores.tipo ? `${prefijo}-tipo-error` : undefined">
        <option value="">Elegí una opción</option>
        <option v-for="(nombre, valor) in DERECHOS_ARCO" :key="valor" :value="valor">{{ nombre }}</option>
      </select>
      <div v-if="errores.tipo" :id="`${prefijo}-tipo-error`" class="invalid-feedback">{{ errores.tipo }}</div>
    </div>
    <div v-for="c in campos" :key="c.nombre" class="mb-3">
      <label :for="`${prefijo}-${c.nombre}`" class="form-label">{{ c.etiqueta }}</label>
      <input :id="`${prefijo}-${c.nombre}`" v-model="datos[c.nombre]" :type="c.tipo" class="form-control" :maxlength="c.max"
        :required="c.requerido" :autocomplete="c.autocompletar" :class="{ 'is-invalid': errores[c.nombre] }"
        :aria-invalid="Boolean(errores[c.nombre])" :aria-describedby="errores[c.nombre] ? `${prefijo}-${c.nombre}-error` : undefined" />
      <div v-if="errores[c.nombre]" :id="`${prefijo}-${c.nombre}-error`" class="invalid-feedback">{{ errores[c.nombre] }}</div>
    </div>
    <div class="mb-3">
      <label :for="`${prefijo}-mensaje`" class="form-label">Mensaje (opcional)</label>
      <textarea :id="`${prefijo}-mensaje`" v-model="datos.mensaje" class="form-control" rows="3" maxlength="2000"></textarea>
    </div>
    <p class="small">
      Usamos estos datos solo para atender tu solicitud.
      <RouterLink to="/privacidad" target="_blank">Política de privacidad</RouterLink>.
    </p>
    <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>
    <button type="submit" class="btn btn-primary" :disabled="enviando">Enviar solicitud</button>
  </form>
</template>
