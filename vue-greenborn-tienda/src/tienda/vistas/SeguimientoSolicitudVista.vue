<script setup>
// Seguimiento y verificación (3.23). El email va en una cabecera o en el cuerpo, nunca en la URL.
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useTienda } from '../../core/contexto.js'
import { formatearFecha } from '../../core/formato.js'
import { DERECHOS, ESTADOS, emailValido, etiqueta, mensajeDeError } from '../../componentes/solicitudes/opciones.js'

const route = useRoute()
const { http, config } = useTienda()
const email = ref('')
const codigoVerificacion = ref('')
const solicitud = ref(null)
const error = ref('')
const aviso = ref('')
const enviando = ref(false)
let ultima = 0

const codigo = computed(() => String(route.params.codigo))
const ruta = () => `/solicitudes/${encodeURIComponent(codigo.value)}`
const porVerificar = computed(() => solicitud.value !== null && !solicitud.value.verificada
  && solicitud.value.derecho !== 'contacto' && ['en_verificacion', 'vencida'].includes(solicitud.value.estado))
const fecha = (iso) => formatearFecha(iso, config.region)

watch(() => route.params.codigo, () => {
  ultima += 1
  solicitud.value = null
  codigoVerificacion.value = ''
  error.value = ''
  aviso.value = ''
  enviando.value = false
})

/** Ejecuta una petición y descarta la respuesta si cambió la solicitud mostrada. */
async function pedir(contexto, operacion, aplicar) {
  if (enviando.value) return
  const vuelta = ++ultima
  enviando.value = true
  error.value = ''
  aviso.value = ''
  try {
    const data = await operacion()
    if (vuelta === ultima) aplicar(data)
  } catch (e) {
    console.error(`[tienda] no se pudo ${contexto}:`, e)
    if (vuelta === ultima) error.value = mensajeDeError(e)
  } finally {
    if (vuelta === ultima) enviando.value = false
  }
}

function consultar() {
  if (!emailValido(email.value.trim())) {
    error.value = 'Ingresá un email válido.'
    return
  }
  solicitud.value = null
  pedir('consultar la solicitud', () => http.get(ruta(), { cabeceras: { 'X-Solicitud-Email': email.value.trim() } }),
    (data) => { solicitud.value = data })
}

function verificar() {
  if (!/^\d{6}$/.test(codigoVerificacion.value.trim())) {
    error.value = 'El código tiene 6 dígitos.'
    return
  }
  pedir('verificar la solicitud',
    () => http.post(`${ruta()}/verificar`, { email: email.value.trim(), codigo_verificacion: codigoVerificacion.value.trim() }),
    (data) => {
      solicitud.value = data
      codigoVerificacion.value = ''
      aviso.value = 'Email verificado.'
    })
}

function reenviar() {
  pedir('reenviar el código', () => http.post(`${ruta()}/reenviar`, { email: email.value.trim() }),
    () => { aviso.value = 'Te enviamos un código nuevo por email.' })
}
</script>

<template>
  <div class="mx-auto" style="max-width: 36rem">
    <h1 class="h4 text-break">Solicitud {{ codigo }}</h1>
    <form novalidate class="mb-3" data-consulta @submit.prevent="consultar">
      <label for="seg-email" class="form-label">Email con el que hiciste la solicitud</label>
      <div class="d-flex flex-wrap gap-2">
        <input id="seg-email" v-model="email" type="email" class="form-control w-auto flex-grow-1" maxlength="200"
          autocomplete="email" required />
        <button type="submit" class="btn btn-primary" :disabled="enviando">Consultar</button>
      </div>
    </form>
    <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>
    <p v-if="aviso" class="alert alert-success" role="status">{{ aviso }}</p>

    <section v-if="solicitud" aria-label="Estado de la solicitud">
      <dl class="row">
        <dt class="col-sm-5">Pedido</dt>
        <dd class="col-sm-7">{{ etiqueta(DERECHOS, solicitud.derecho) }}</dd>
        <dt class="col-sm-5">Estado</dt>
        <dd class="col-sm-7" data-estado>{{ etiqueta(ESTADOS, solicitud.estado) }}</dd>
        <dt class="col-sm-5">Fecha de alta</dt>
        <dd class="col-sm-7">{{ fecha(solicitud.creado_en) }}</dd>
        <template v-if="solicitud.vence_en">
          <dt class="col-sm-5">Plazo de respuesta</dt>
          <dd class="col-sm-7">{{ fecha(solicitud.vence_en) }}</dd>
        </template>
        <template v-if="solicitud.cerrada_en">
          <dt class="col-sm-5">Fecha de cierre</dt>
          <dd class="col-sm-7">{{ fecha(solicitud.cerrada_en) }}</dd>
        </template>
        <template v-if="solicitud.respuesta_resumen">
          <dt class="col-sm-5">Respuesta</dt>
          <dd class="col-sm-7 text-break" style="white-space: pre-line">{{ solicitud.respuesta_resumen }}</dd>
        </template>
      </dl>
      <form v-if="porVerificar" novalidate class="card card-body" data-verificacion @submit.prevent="verificar">
        <label for="seg-codigo" class="form-label">Código de 6 dígitos que recibiste por email</label>
        <input id="seg-codigo" v-model="codigoVerificacion" type="text" class="form-control mb-2" inputmode="numeric"
          maxlength="6" autocomplete="one-time-code" />
        <div class="d-flex flex-wrap gap-2">
          <button type="submit" class="btn btn-primary" :disabled="enviando">Verificar</button>
          <button type="button" class="btn btn-link" :disabled="enviando" data-reenviar @click="reenviar">Enviar un código nuevo</button>
        </div>
      </form>
    </section>
  </div>
</template>
