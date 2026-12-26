<script setup>
import { useSinConexion } from '../../pwa/ciclo.js'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { GbMarkdownViewer } from '@greenborn/vue-greenborn-markdown-viewer'
import '@greenborn/vue-greenborn-markdown-viewer/style.css'
import { useTienda } from '../../core/contexto.js'
import { formatearFecha, formatearPrecio } from '../../core/formato.js'
import BotonArrepentimiento from '../../componentes/BotonArrepentimiento.vue'
import EstadoCarga from '../../componentes/EstadoCarga.vue'
import EstadoPedido, { ETIQUETAS_ESTADO } from '../../componentes/EstadoPedido.vue'
import ResumenCompra from '../../componentes/compra/ResumenCompra.vue'
import CambioMedioPago from '../../componentes/compra/CambioMedioPago.vue'
import { claveNueva, guardarAcceso, leerAcceso, navegacion, urlPagoValida } from '../../componentes/compra/acceso.js'
import { tokenDeHash } from '../../componentes/cuenta/util.js'

const sinConexion = useSinConexion()
const MAXIMO_COMPROBANTE = 5 * 1024 * 1024

const route = useRoute()
const { http, config } = useTienda()
const pedido = ref(null)
const cargando = ref(true)
const error = ref(null)
const aviso = ref('')
const pagando = ref(false)
const subiendo = ref(false)
const archivo = ref(null)
let token = null
let clavePago = null
let ultima = 0

const ruta = (sufijo = '') => `/pedidos/${encodeURIComponent(route.params.codigo)}${sufijo}`
const cabeceras = (extra = {}) => ({ cabeceras: { ...(token ? { 'X-Pedido-Token': token } : {}), ...extra } })
const mensaje = (e) => (e.name === 'ErrorApi' ? e.message : 'Ocurrió un error inesperado. Probá de nuevo.')

async function cargar() {
  const vuelta = ++ultima
  cargando.value = pedido.value === null
  error.value = null
  try {
    const data = await http.get(ruta(), cabeceras())
    if (vuelta === ultima) pedido.value = data
  } catch (e) {
    console.error('[tienda] no se pudo cargar el pedido:', e)
    if (vuelta !== ultima) return
    pedido.value = null
    error.value = e
  } finally {
    if (vuelta === ultima) cargando.value = false
  }
}

watch(() => [route.params.codigo, route.hash], () => {
  const codigo = route.params.codigo
  if (!codigo) return
  const delEnlace = tokenDeHash(route.hash)
  if (delEnlace !== null) guardarAcceso(codigo, delEnlace)
  token = delEnlace ?? leerAcceso(codigo)
  clavePago = null
  pedido.value = null
  aviso.value = ''
  cargar()
}, { immediate: true })

const proveedor = computed(() => pedido.value?.medio_pago?.proveedor)
const pendiente = computed(() => pedido.value?.estado === 'pendiente_pago')
const puedePagar = computed(() => pendiente.value && proveedor.value === 'mercado_pago' && pedido.value.estado_pago !== 'aprobado')
const puedeInformar = computed(() => pendiente.value && proveedor.value === 'manual')
const resumen = computed(() => ({
  ...pedido.value,
  lineas: pedido.value.items,
  envio: pedido.value.entrega?.tipo === 'convenir' ? { costo_cent: null } : null,
}))
const direccion = computed(() => {
  const e = pedido.value.entrega
  return [e.calle, e.numero, e.piso, e.depto, e.localidad, e.provincia, e.codigo_postal].filter(Boolean).join(' ')
})
const seguimientoUrl = computed(() => (urlPagoValida(pedido.value.entrega.seguimiento_url) ? pedido.value.entrega.seguimiento_url : null))
/** Código y resumen, sin datos personales ni fiscales. */
const whatsapp = computed(() => {
  const numero = config.marca.contacto.whatsapp
  if (!numero || proveedor.value !== 'whatsapp') return null
  const lineas = pedido.value.items.map((i) => `- ${i.cantidad} x ${i.nombre}${i.variante_texto ? ` (${i.variante_texto})` : ''}`)
  const texto = [`Hola, hice el pedido ${pedido.value.codigo} en ${config.marca.nombre}.`, ...lineas,
    `Total: ${formatearPrecio(pedido.value.total_cent, config.region)}`].join('\n')
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
})
const textoEvento = (e) => e.detalle ?? (Object.hasOwn(ETIQUETAS_ESTADO, e.estado_nuevo) ? ETIQUETAS_ESTADO[e.estado_nuevo][0] : e.tipo)

function medioCambiado(nuevo) {
  pedido.value = nuevo
  clavePago = null
  archivo.value = null
  aviso.value = ''
}

async function pagar() {
  pagando.value = true
  aviso.value = ''
  // Se conserva si falla, para no crear dos intentos al reintentar.
  if (clavePago === null) clavePago = claveNueva()
  try {
    const data = await http.post(ruta('/pago'), {}, cabeceras({ 'Idempotency-Key': clavePago }))
    clavePago = null
    if (!urlPagoValida(data.url_pago)) throw new Error('La dirección de pago no es válida')
    if (token) guardarAcceso(pedido.value.codigo, token)
    navegacion.ir(data.url_pago)
  } catch (e) {
    console.error('[tienda] no se pudo iniciar el pago:', e)
    aviso.value = mensaje(e)
    if (e.codigo === 'IDEMPOTENCIA_CONFLICTO') clavePago = null
    if (['PAGO_YA_APROBADO', 'RESERVA_VENCIDA', 'PAGO_NO_DISPONIBLE'].includes(e.codigo)) await cargar()
  } finally {
    pagando.value = false
  }
}

function elegirArchivo(evento) {
  aviso.value = ''
  const elegido = evento.target.files[0]
  archivo.value = null
  if (!elegido) return
  if (!elegido.type.startsWith('image/') && elegido.type !== 'application/pdf') aviso.value = 'El comprobante tiene que ser una imagen o un PDF.'
  else if (elegido.size > MAXIMO_COMPROBANTE) aviso.value = 'El archivo no puede superar los 5 MB.'
  else archivo.value = elegido
}

async function enviarComprobante() {
  if (!archivo.value) {
    aviso.value = 'Elegí el archivo del comprobante.'
    return
  }
  subiendo.value = true
  aviso.value = ''
  try {
    await http.post(ruta('/comprobante'), archivo.value, cabeceras({ 'Content-Type': archivo.value.type }))
    archivo.value = null
    await cargar()
  } catch (e) {
    console.error('[tienda] no se pudo enviar el comprobante:', e)
    aviso.value = mensaje(e)
  } finally {
    subiendo.value = false
  }
}
</script>

<template>
  <div>
    <EstadoCarga :cargando="cargando" :error="error" @reintentar="cargar">
      <template v-if="pedido">
        <h1 class="h4 text-break">Pedido {{ pedido.codigo }}</h1>
        <p class="d-flex flex-wrap gap-2 align-items-center">
          <EstadoPedido :estado="pedido.estado" />
          <EstadoPedido :estado="pedido.estado_pago" tipo="pago" />
          <span>{{ formatearFecha(pedido.creado_en, config.region) }}</span>
          <button type="button" class="btn btn-link btn-sm" data-actualizar @click="cargar">Actualizar estado</button>
        </p>
        <div v-if="aviso" class="alert alert-warning" role="alert">{{ aviso }}</div>

        <section v-if="puedePagar" class="mb-3">
          <p class="mb-1">Falta el pago. Si ya pagaste, la confirmación puede demorar unos minutos.</p>
          <p v-if="pedido.reserva_vence_en" class="small text-body-secondary">
            La reserva vence el {{ formatearFecha(pedido.reserva_vence_en, config.region) }}.
          </p>
          <button type="button" class="btn btn-primary" data-pagar :disabled="pagando || sinConexion" @click="pagar">Pagar ahora</button>
        </section>

        <CambioMedioPago v-if="pedido.puede_cambiar_medio" :key="pedido.codigo + pedido.medio_pago?.codigo"
          :pedido="pedido" :cabeceras="cabeceras().cabeceras" @cambiado="medioCambiado" @desactualizado="cargar" />

        <section v-if="pedido.medio_pago && pedido.medio_pago.instrucciones_md" class="mb-3 text-break">
          <h2 class="h6">Instrucciones de pago</h2>
          <GbMarkdownViewer :markdown="pedido.medio_pago.instrucciones_md" />
        </section>

        <form v-if="puedeInformar" class="mb-3" data-comprobante @submit.prevent="enviarComprobante">
          <p v-if="pedido.estado_pago === 'informado'" role="status">Recibimos tu comprobante. Podés reemplazarlo si hace falta.</p>
          <label for="comprobante" class="form-label">Comprobante de la transferencia (imagen o PDF, hasta 5 MB)</label>
          <input id="comprobante" type="file" class="form-control mb-2" accept="image/*,application/pdf" @change="elegirArchivo" />
          <button type="submit" class="btn btn-primary" :disabled="subiendo">{{ subiendo ? 'Enviando…' : 'Enviar comprobante' }}</button>
        </form>

        <p v-if="whatsapp">
          <a :href="whatsapp" class="btn btn-success" target="_blank" rel="noopener noreferrer" data-whatsapp>Coordinar por WhatsApp</a>
        </p>

        <p><BotonArrepentimiento :pedido="pedido.codigo" /></p>

        <div style="max-width: 32rem">
          <ResumenCompra :cotizacion="resumen" />
        </div>
        <p v-if="pedido.medio_pago_nombre" class="mt-2">Medio de pago: {{ pedido.medio_pago_nombre }}</p>
        <section v-if="pedido.entrega">
          <h2 class="h6">Entrega</h2>
          <p class="mb-1">{{ pedido.entrega.metodo_nombre }}</p>
          <p v-if="direccion" class="mb-1 text-break">{{ pedido.entrega.destinatario }} - {{ direccion }}</p>
          <p v-if="pedido.entrega.seguimiento_codigo" class="mb-1">Seguimiento: {{ pedido.entrega.seguimiento_codigo }}</p>
          <p v-if="seguimientoUrl"><a :href="seguimientoUrl" target="_blank" rel="noopener noreferrer">Seguir el envío</a></p>
        </section>
        <section v-if="pedido.eventos.length">
          <h2 class="h6">Historial</h2>
          <ul>
            <li v-for="(e, i) in pedido.eventos" :key="i">{{ formatearFecha(e.creado_en, config.region) }}: {{ textoEvento(e) }}</li>
          </ul>
        </section>
      </template>
    </EstadoCarga>
    <p v-if="error && (error.http === 401 || error.http === 404)">
      Para ver el pedido abrí el enlace que te enviamos por email o
      <RouterLink :to="{ name: 'ingresar', query: { volver: route.path } }">ingresá con tu cuenta</RouterLink>.
    </p>
  </div>
</template>
