<script setup>
// Dueño: agente 5D.
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTienda } from '../../../core/contexto.js'
import { useAvisos } from '../../../core/avisos.js'
import { formatearFecha, formatearPrecio } from '../../../core/formato.js'
import BotonArrepentimiento from '../../../componentes/BotonArrepentimiento.vue'
import EstadoCarga from '../../../componentes/EstadoCarga.vue'
import EstadoPedido, { ETIQUETAS_ESTADO } from '../../../componentes/EstadoPedido.vue'
import NavCuenta from '../../../componentes/cuenta/NavCuenta.vue'
import BotonNotificaciones from '../../../componentes/pwa/BotonNotificaciones.vue'
import TablaCuenta from '../../../componentes/cuenta/TablaCuenta.vue'
import { useSesionCuenta } from '../../../componentes/cuenta/util.js'

const route = useRoute()
const router = useRouter()
const { http, config } = useTienda()
const avisos = useAvisos()
const sesionCerrada = useSesionCuenta()
const pedido = ref(null)
const cargando = ref(true)
const error = ref(null)
const cancelando = ref(false)

const precio = (cent) => formatearPrecio(cent, config.region)
const ruta = () => `/mi/pedidos/${encodeURIComponent(route.params.codigo)}`
const columnas = [
  { field: 'producto', headerName: 'Producto' },
  { field: 'cantidad', headerName: 'Cantidad' },
  { field: 'unitario', headerName: 'Precio unitario' },
  { field: 'importe', headerName: 'Importe' },
]
const filas = computed(() => pedido.value.items.map((i) => ({
  producto: [i.nombre, i.variante_texto].filter(Boolean).join(' - '),
  cantidad: i.cantidad,
  unitario: precio(i.precio_unitario_cent),
  importe: precio(i.total_cent),
})))
const totales = computed(() => [
  ['Subtotal', pedido.value.subtotal_cent],
  ['Promociones', -pedido.value.descuento_promos_cent],
  ['Cupón', -pedido.value.descuento_cupon_cent],
  ['Ajuste por medio de pago', pedido.value.ajuste_pago_cent],
  ['Envío', pedido.value.envio_cent],
].filter(([etiqueta, cent]) => etiqueta === 'Subtotal' || cent !== 0))
const direccion = computed(() => {
  const e = pedido.value.entrega
  return [e.calle, e.numero, e.piso, e.depto, e.localidad, e.provincia, e.codigo_postal].filter(Boolean).join(' ')
})
const seguimientoUrl = computed(() => {
  const url = pedido.value.entrega.seguimiento_url
  return typeof url === 'string' && /^https?:\/\//.test(url) ? url : null
})
const conPagina = computed(() => router.hasRoute('pedido'))
const textoEvento = (e) => e.detalle ?? (Object.hasOwn(ETIQUETAS_ESTADO, e.estado_nuevo) ? ETIQUETAS_ESTADO[e.estado_nuevo][0] : e.tipo)

let ultima = 0
async function cargar() {
  const vuelta = ++ultima
  cargando.value = true
  error.value = null
  try {
    const data = await http.get(ruta())
    if (vuelta === ultima) pedido.value = data
  } catch (e) {
    console.error('[tienda] no se pudo cargar el pedido:', e)
    if (vuelta === ultima && !sesionCerrada()) error.value = e
  } finally {
    if (vuelta === ultima) cargando.value = false
  }
}

async function cancelar() {
  cancelando.value = true
  try {
    pedido.value = await http.post(`${ruta()}/cancelar`, {})
  } catch (e) {
    console.error('[tienda] no se pudo cancelar el pedido:', e)
    if (!sesionCerrada()) {
      avisos.error(e, 'cancelar el pedido')
      await cargar()
    }
  } finally {
    cancelando.value = false
  }
}

function pedirCancelacion() {
  avisos.confirmar({ titulo: 'Cancelar pedido', texto: `¿Querés cancelar el pedido ${pedido.value.codigo}?`, peligro: true, alConfirmar: cancelar })
}

watch(() => route.params.codigo, (codigo) => {
  if (codigo) cargar()
}, { immediate: true })
defineExpose({ cancelar })
</script>

<template>
  <div>
    <NavCuenta />
    <EstadoCarga :cargando="cargando" :error="error" @reintentar="cargar">
      <template v-if="pedido">
        <h1 class="h4 text-break">Pedido {{ pedido.codigo }}</h1>
        <p class="d-flex flex-wrap gap-2 align-items-center">
          <EstadoPedido :estado="pedido.estado" />
          <EstadoPedido :estado="pedido.estado_pago" tipo="pago" />
          <span>{{ formatearFecha(pedido.creado_en, config.region) }}</span>
        </p>
        <BotonNotificaciones />
        <TablaCuenta :key="pedido.codigo" :columnas="columnas" :filas="filas" />
        <dl class="row mt-3" style="max-width: 28rem">
          <template v-for="[etiqueta, cent] in totales" :key="etiqueta">
            <dt class="col-7 fw-normal">{{ etiqueta }}</dt>
            <dd class="col-5 text-end">{{ precio(cent) }}</dd>
          </template>
          <dt class="col-7">Total</dt>
          <dd class="col-5 text-end fw-bold">{{ precio(pedido.total_cent) }}</dd>
        </dl>
        <p v-if="pedido.medio_pago_nombre">Medio de pago: {{ pedido.medio_pago_nombre }}</p>
        <section v-if="pedido.entrega">
          <h2 class="h6">Entrega</h2>
          <p class="mb-1">{{ pedido.entrega.metodo_nombre }}</p>
          <p v-if="direccion" class="mb-1 text-break">{{ pedido.entrega.destinatario }} - {{ direccion }}</p>
          <p v-if="pedido.entrega.seguimiento_codigo" class="mb-1">Seguimiento: {{ pedido.entrega.seguimiento_codigo }}</p>
          <p v-if="seguimientoUrl"><a :href="seguimientoUrl" target="_blank" rel="noopener noreferrer">Seguir el envío</a></p>
        </section>
        <section v-if="pedido.facturacion">
          <h2 class="h6">Facturación</h2>
          <p class="text-break">{{ pedido.facturacion.razon_social }} {{ pedido.facturacion.tipo_documento }} {{ pedido.facturacion.numero_documento }}</p>
        </section>
        <section v-if="pedido.eventos.length">
          <h2 class="h6">Historial</h2>
          <ul>
            <li v-for="(e, i) in pedido.eventos" :key="i">{{ formatearFecha(e.creado_en, config.region) }}: {{ textoEvento(e) }}</li>
          </ul>
        </section>
        <div class="d-flex flex-wrap gap-2">
          <BotonArrepentimiento :pedido="pedido.codigo" />
          <RouterLink v-if="conPagina" :to="{ name: 'pedido', params: { codigo: pedido.codigo } }" class="btn btn-primary">
            Pago y comprobante
          </RouterLink>
          <button v-if="pedido.puede_cancelar" type="button" class="btn btn-outline-danger" data-cancelar :disabled="cancelando"
            @click="pedirCancelacion">Cancelar pedido</button>
        </div>
      </template>
    </EstadoCarga>
  </div>
</template>
