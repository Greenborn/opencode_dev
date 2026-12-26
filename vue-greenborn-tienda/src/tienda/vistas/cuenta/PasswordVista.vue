<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useTienda } from '../../../core/contexto.js'
import EstadoCarga from '../../../componentes/EstadoCarga.vue'
import CampoTexto from '../../../componentes/cuenta/CampoTexto.vue'
import NavCuenta from '../../../componentes/cuenta/NavCuenta.vue'
import { errorPassword, mensajeError, useSesionCuenta } from '../../../componentes/cuenta/util.js'

const { http, config } = useTienda()
const sesionCerrada = useSesionCuenta()
const cargando = ref(true)
const errorCarga = ref(null)
const tienePassword = ref(false)
const datos = reactive({ password_actual: '', password: '', repetir: '' })
const errores = ref({})
const error = ref('')
const listo = ref('')
const enviando = ref(false)

async function cargar() {
  cargando.value = true
  errorCarga.value = null
  try {
    tienePassword.value = (await http.get('/mi/perfil')).tiene_password
  } catch (e) {
    console.error('[tienda] no se pudo cargar el perfil:', e)
    if (!sesionCerrada()) errorCarga.value = e
  } finally {
    cargando.value = false
  }
}

function validar() {
  const salida = {}
  if (datos.password_actual === '') salida.password_actual = 'Ingresá tu contraseña actual.'
  const clave = errorPassword(datos.password)
  if (clave) salida.password = clave
  if (datos.repetir !== datos.password) salida.repetir = 'Las contraseñas no coinciden.'
  return salida
}

async function guardar() {
  listo.value = ''
  error.value = ''
  errores.value = validar()
  if (Object.keys(errores.value).length > 0) return
  enviando.value = true
  try {
    listo.value = (await http.post('/mi/password', { password_actual: datos.password_actual, password: datos.password })).mensaje
    Object.assign(datos, { password_actual: '', password: '', repetir: '' })
  } catch (e) {
    console.error('[tienda] no se pudo cambiar la contraseña:', e)
    if (sesionCerrada()) return
    if (e.errores) errores.value = e.errores
    error.value = mensajeError(e)
  } finally {
    enviando.value = false
  }
}

onMounted(cargar)
</script>

<template>
  <div>
    <NavCuenta />
    <h1 class="h4">Contraseña</h1>
    <EstadoCarga :cargando="cargando" :error="errorCarga" @reintentar="cargar">
      <form v-if="tienePassword" novalidate style="max-width: 32rem" @submit.prevent="guardar">
        <CampoTexto v-model="datos.password_actual" etiqueta="Contraseña actual" tipo="password" name="password_actual"
          autocomplete="current-password" :error="errores.password_actual" />
        <CampoTexto v-model="datos.password" etiqueta="Contraseña nueva (mínimo 8 caracteres)" tipo="password" name="password"
          autocomplete="new-password" maxlength="128" :error="errores.password" />
        <CampoTexto v-model="datos.repetir" etiqueta="Repetir contraseña nueva" tipo="password" name="repetir"
          autocomplete="new-password" maxlength="128" :error="errores.repetir" />
        <p class="small">Al cambiarla se cierran tus demás sesiones.</p>
        <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>
        <p v-if="listo" class="alert alert-success" role="status">{{ listo }}</p>
        <button type="submit" class="btn btn-primary" :disabled="enviando">Cambiar contraseña</button>
      </form>
      <div v-else>
        <p>Tu cuenta no tiene contraseña: ingresás con Google.</p>
        <RouterLink v-if="config.clientes.registroLocal" :to="{ name: 'recuperar' }">Crear una contraseña por email</RouterLink>
      </div>
    </EstadoCarga>
  </div>
</template>
