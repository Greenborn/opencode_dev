<script setup>
// Dueño: agente 5D. Datos propios, cierre de sesión y baja.
import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useTienda } from '../../../core/contexto.js'
import { useAvisos } from '../../../core/avisos.js'
import { useCarritoStore } from '../../../stores/carrito.js'
import { useCheckoutStore } from '../../../stores/checkout.js'
import EstadoCarga from '../../../componentes/EstadoCarga.vue'
import CampoTexto from '../../../componentes/cuenta/CampoTexto.vue'
import NavCuenta from '../../../componentes/cuenta/NavCuenta.vue'
import BotonNotificaciones from '../../../componentes/pwa/BotonNotificaciones.vue'
import { mensajeError, useSesionCuenta } from '../../../componentes/cuenta/util.js'

const router = useRouter()
const { http, sso, pwa } = useTienda()
const carrito = useCarritoStore()
const checkout = useCheckoutStore()
const avisos = useAvisos()
const sesionCerrada = useSesionCuenta()
const cargando = ref(true)
const errorCarga = ref(null)
const email = ref('')
const datos = reactive({ nombre: '', apellido: '', telefono: '', acepta_novedades: false })
const errores = ref({})
const error = ref('')
const guardado = ref(false)
const guardando = ref(false)
const aceptaBaja = ref(false)

function aplicar(perfil) {
  email.value = perfil.email
  for (const campo of ['nombre', 'apellido', 'telefono']) datos[campo] = perfil[campo] ?? ''
  datos.acepta_novedades = perfil.acepta_novedades
}

async function cargar() {
  cargando.value = true
  errorCarga.value = null
  try {
    aplicar(await http.get('/mi/perfil'))
  } catch (e) {
    console.error('[tienda] no se pudo cargar el perfil:', e)
    if (!sesionCerrada()) errorCarga.value = e
  } finally {
    cargando.value = false
  }
}

async function guardar() {
  guardando.value = true
  guardado.value = false
  errores.value = {}
  error.value = ''
  try {
    aplicar(await http.put('/mi/perfil', { ...datos }))
    guardado.value = true
  } catch (e) {
    console.error('[tienda] no se pudo guardar el perfil:', e)
    if (sesionCerrada()) return
    if (e.errores) errores.value = e.errores
    error.value = mensajeError(e)
  } finally {
    guardando.value = false
  }
}

async function salir() {
  try {
    await router.replace({ name: 'inicio' })
    await pwa?.anularPush()
    await sso.logout()
    carrito.olvidar()
    checkout.limpiar()
  } catch (e) {
    avisos.error(e, 'cerrar sesión')
  }
}

async function darDeBaja() {
  // Antes de la baja: después ya no hay sesión para anular la suscripción.
  await pwa?.anularPush()
  try {
    await http.post('/mi/baja', { confirmar: true })
  } catch (e) {
    console.error('[tienda] no se pudo dar de baja la cuenta:', e)
    if (!sesionCerrada()) avisos.error(e, 'dar de baja')
    return
  }
  // Primero salir de la vista protegida; el servidor ya cerró la sesión.
  await router.replace({ name: 'inicio' })
  sso.client.clearSession()
  sso.refreshState()
  carrito.olvidar()
  checkout.limpiar()
  avisos.exito('Tu cuenta se dio de baja.')
}

function pedirBaja() {
  avisos.confirmar({
    titulo: 'Dar de baja la cuenta',
    texto: 'Tus datos se van a anonimizar y no vas a poder volver a ingresar. No se puede deshacer.',
    peligro: true,
    alConfirmar: darDeBaja,
  })
}

onMounted(cargar)
defineExpose({ darDeBaja })
</script>

<template>
  <div>
    <NavCuenta />
    <h1 class="h4">Mis datos</h1>
    <EstadoCarga :cargando="cargando" :error="errorCarga" @reintentar="cargar">
      <div style="max-width: 32rem">
        <p class="text-break">Email: <strong>{{ email }}</strong></p>
        <form novalidate @submit.prevent="guardar">
          <CampoTexto v-model="datos.nombre" etiqueta="Nombre" name="nombre" maxlength="100" autocomplete="given-name" :error="errores.nombre" />
          <CampoTexto v-model="datos.apellido" etiqueta="Apellido" name="apellido" maxlength="100" autocomplete="family-name" :error="errores.apellido" />
          <CampoTexto v-model="datos.telefono" etiqueta="Teléfono" tipo="tel" name="telefono" maxlength="40" autocomplete="tel" :error="errores.telefono" />
          <label class="form-check mb-3">
            <input v-model="datos.acepta_novedades" type="checkbox" class="form-check-input" name="acepta_novedades" />
            <span class="form-check-label">Quiero recibir novedades por email</span>
          </label>
          <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>
          <p v-if="guardado" class="alert alert-success" role="status">Datos guardados.</p>
          <button type="submit" class="btn btn-primary" :disabled="guardando">Guardar</button>
          <button type="button" class="btn btn-outline-secondary ms-2" @click="salir">Cerrar sesión</button>
        </form>
        <BotonNotificaciones />
        <section class="border-top mt-4 pt-3" aria-labelledby="titulo-baja">
          <h2 id="titulo-baja" class="h6">Dar de baja la cuenta</h2>
          <p class="small">Se borran tus datos, domicilios y perfiles. Los pedidos se conservan por obligaciones fiscales.</p>
          <label class="form-check mb-2">
            <input v-model="aceptaBaja" type="checkbox" class="form-check-input" name="acepta_baja" />
            <span class="form-check-label">Entiendo que no se puede deshacer</span>
          </label>
          <button type="button" class="btn btn-outline-danger" data-baja :disabled="!aceptaBaja" @click="pedirBaja">Dar de baja</button>
        </section>
      </div>
    </EstadoCarga>
  </div>
</template>
