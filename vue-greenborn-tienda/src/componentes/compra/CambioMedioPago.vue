<script setup>
import { computed, ref } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { formatearPrecio } from '../../core/formato.js'
import { useSinConexion } from '../../pwa/ciclo.js'
import { useTiendaConfigStore } from '../../stores/config.js'
import SelectorMedioPago from './SelectorMedioPago.vue'
import { claveNueva } from './acceso.js'

const props = defineProps({
  pedido: { type: Object, required: true },
  cabeceras: { type: Object, required: true },
})
const emit = defineEmits(['cambiado', 'desactualizado'])

const { http, config } = useTienda()
const tiendaConfig = useTiendaConfigStore()
const sinConexion = useSinConexion()
const abierto = ref(false)
const elegido = ref(null)
const vista = ref(null)
const cargando = ref(false)
const aviso = ref('')
let clave = null
let ultima = 0

const otros = computed(() => tiendaConfig.mediosPago.filter((m) => m.codigo !== props.pedido.medio_pago?.codigo
  && !(config.venta.modo === 'whatsapp' && m.proveedor === 'mercado_pago')))
const precio = (cent) => formatearPrecio(cent, config.region)
const ruta = (sufijo = '') => `/pedidos/${encodeURIComponent(props.pedido.codigo)}/medio-pago${sufijo}`
const mensaje = (e) => (e.name === 'ErrorApi' ? e.message : 'Ocurrió un error inesperado. Probá de nuevo.')
const DESACTUALIZADO = ['CAMBIO_MEDIO_NO_DISPONIBLE', 'PAGO_YA_APROBADO', 'RESERVA_VENCIDA']

function fallo(e, contexto) {
  console.error(`[tienda] no se pudo ${contexto}:`, e)
  aviso.value = mensaje(e)
  if (DESACTUALIZADO.includes(e.codigo)) emit('desactualizado')
}

async function cotizar(codigo) {
  const vuelta = ++ultima
  elegido.value = codigo
  vista.value = null
  aviso.value = ''
  clave = null
  try {
    const data = await http.post(ruta('/cotizar'), { medio_pago_codigo: codigo }, { cabeceras: props.cabeceras })
    if (vuelta === ultima) vista.value = data
  } catch (e) {
    if (vuelta === ultima) fallo(e, 'calcular el nuevo total')
  }
}

async function confirmar() {
  cargando.value = true
  aviso.value = ''
  // Se conserva si falla, para que reintentar no repita el cambio.
  if (clave === null) clave = claveNueva()
  try {
    const data = await http.post(ruta(), { medio_pago_codigo: elegido.value, total_esperado_cent: vista.value.total_cent },
      { cabeceras: { ...props.cabeceras, 'Idempotency-Key': clave } })
    emit('cambiado', data.pedido)
  } catch (e) {
    if (e.codigo === 'TOTAL_CAMBIO') {
      vista.value = e.datos
      clave = null
    }
    if (e.codigo === 'IDEMPOTENCIA_CONFLICTO') clave = null
    fallo(e, 'cambiar el medio de pago')
  } finally {
    cargando.value = false
  }
}
</script>

<template>
  <section v-if="otros.length" class="mb-3" style="max-width: 32rem">
    <button type="button" class="btn btn-outline-secondary btn-sm" data-cambiar-medio :aria-expanded="abierto"
      @click="abierto = !abierto">Cambiar medio de pago</button>
    <div v-if="abierto" class="mt-2">
      <SelectorMedioPago :medios="otros" :model-value="elegido" @update:model-value="cotizar" />
      <div v-if="aviso" class="alert alert-warning mt-2" role="alert">{{ aviso }}</div>
      <div v-if="vista" class="mt-2" data-nuevo-total>
        <p class="mb-2" role="status">
          Total actual: {{ precio(vista.total_actual_cent) }}. Nuevo total: <strong>{{ precio(vista.total_cent) }}</strong>.
        </p>
        <button type="button" class="btn btn-primary" data-confirmar-medio :disabled="cargando || sinConexion"
          @click="confirmar">{{ cargando ? 'Cambiando…' : 'Confirmar cambio' }}</button>
      </div>
    </div>
  </section>
</template>
