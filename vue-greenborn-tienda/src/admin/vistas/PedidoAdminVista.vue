<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useTienda } from '../../core/contexto.js'
import EstadoCarga from '../../componentes/EstadoCarga.vue'
import EstadoPedido, { ETIQUETAS_ESTADO, ETIQUETAS_PAGO } from '../../componentes/EstadoPedido.vue'
import ImagenTienda from '../../componentes/ImagenTienda.vue'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import AccionesPedido from '../componentes/gestion/AccionesPedido.vue'
import { useRecurso } from '../componentes/gestion/useRecurso.js'
import { fecha, precio, unir } from '../componentes/gestion/util.js'

const { http, sso, config } = useTienda()
const route = useRoute()
const { datos: pedido, cargando, error, cargar } = useRecurso('no se pudo cargar el pedido',
  () => http.get(`/admin/pedidos/${route.params.id}`))

watch(() => route.params.id, (id) => {
  if (id === undefined) return
  pedido.value = null
  cargar()
}, { immediate: true })

const items = computed(() => pedido.value.items.map((item, i) => ({ ...item, id: i + 1 })))
const columnasItems = [
  { field: 'nombre', headerName: 'Producto', texto: (i) => unir([i.nombre, i.variante_texto], ' · ') },
  { field: 'sku', headerName: 'SKU' },
  { field: 'cantidad', headerName: 'Cantidad' },
  { field: 'unitario', headerName: 'Unitario', texto: (i) => precio(i.precio_unitario_cent, config.region) },
  { field: 'descuento', headerName: 'Descuento', texto: (i) => precio(i.descuento_cent, config.region) },
  { field: 'total', headerName: 'Total', texto: (i) => precio(i.total_cent, config.region) },
]
const columnasPagos = [
  { field: 'intento', headerName: 'Intento' },
  { field: 'proveedor', headerName: 'Proveedor' },
  { field: 'estado', headerName: 'Estado', texto: (p) => unir([p.estado, p.estado_detalle], ' · ') },
  { field: 'monto', headerName: 'Importe', texto: (p) => precio(p.monto_cent, config.region) },
  { field: 'reembolsado', headerName: 'Reembolsado', texto: (p) => precio(p.reembolsado_cent, config.region) },
  { field: 'referencia', headerName: 'Referencia', texto: (p) => unir([p.pago_externo_id, p.orden_externa_id], ' / ') },
  { field: 'fecha', headerName: 'Fecha', texto: (p) => fecha(p.creado_en, config.region) },
]

const TOTALES = [
  ['subtotal_cent', 'Subtotal'], ['descuento_promos_cent', 'Promociones'], ['descuento_cupon_cent', 'Cupón'],
  ['ajuste_pago_cent', 'Ajuste por medio de pago'], ['envio_cent', 'Envío'], ['total_cent', 'Total'],
]
const totales = computed(() => TOTALES.filter(([campo]) => Number.isSafeInteger(pedido.value[campo])))

const nombreEstado = (estado) => (Object.hasOwn(ETIQUETAS_ESTADO, estado) ? ETIQUETAS_ESTADO[estado][0] : estado)
const ACTORES = { cliente: 'Cliente', admin: 'Panel', sistema: 'Sistema', mercado_pago: 'Mercado Pago' }
const titulo = (evento) => {
  if (evento.estado_nuevo) return nombreEstado(evento.estado_nuevo)
  if (evento.tipo === 'nota') return 'Nota'
  if (evento.tipo === 'plazo_revision') return 'Plazo para revisar el comprobante'
  if (evento.tipo === 'aviso_vencimiento') return 'Aviso de vencimiento'
  return Object.hasOwn(ETIQUETAS_PAGO, evento.tipo) ? ETIQUETAS_PAGO[evento.tipo][0] : evento.tipo
}
const actor = (evento) => (Object.hasOwn(ACTORES, evento.actor) ? ACTORES[evento.actor] : evento.actor)

const comprobantes = computed(() => (sso.tienePermiso('tienda_pagos.confirmar')
  ? pedido.value.pagos.filter((p) => p.comprobante_imagen_id || p.comprobante_pdf)
  : []))
const errorDescarga = ref('')
async function descargarComprobante(pago) {
  errorDescarga.value = ''
  try {
    const blob = await http.get(`/admin/pedidos/${pedido.value.id}/pagos/${pago.id}/comprobante`, { archivo: true })
    const url = URL.createObjectURL(blob)
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = `comprobante-${pedido.value.codigo}-${pago.intento}.pdf`
    enlace.click()
    // Se libera después: algunos navegadores leen la URL tras el clic.
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (e) {
    console.error('[tienda] no se pudo descargar el comprobante:', e)
    errorDescarga.value = 'No se pudo descargar el comprobante.'
  }
}

const domicilio = computed(() => {
  const e = pedido.value.entrega
  return unir([unir([e.calle, e.numero, e.piso, e.depto]), e.codigo_postal, e.localidad, e.provincia], ', ')
})
</script>

<template>
  <div class="container-fluid py-3">
    <p class="mb-1"><RouterLink :to="{ name: 'admin-pedidos' }">Volver a pedidos</RouterLink></p>
    <EstadoCarga :cargando="cargando && pedido === null" :error="error" @reintentar="cargar">
      <template v-if="pedido">
        <h1 class="h4">
          Pedido {{ pedido.codigo }}
          <EstadoPedido :estado="pedido.estado" /> <EstadoPedido :estado="pedido.estado_pago" tipo="pago" />
        </h1>
        <p class="text-body-secondary">{{ fecha(pedido.creado_en, config.region) }} · {{ pedido.medio_pago_nombre }}</p>
        <div v-if="pedido.motivo_revision" class="alert alert-warning" role="alert">{{ pedido.motivo_revision }}</div>

        <div class="row g-3">
          <div class="col-12 col-xl-8">
            <h2 class="h6">Líneas</h2>
            <TablaAdmin nombre="pedido-items" :columnas="columnasItems" :filas="items" />
            <dl class="row mt-2 mb-3">
              <template v-for="[campo, nombre] in totales" :key="campo">
                <dt class="col-7 text-end">{{ nombre }}</dt>
                <dd class="col-5 text-end mb-0">{{ precio(pedido[campo], config.region) }}</dd>
              </template>
            </dl>

            <div class="row g-3 mb-3">
              <section class="col-md-4" aria-label="Contacto">
                <h2 class="h6">Contacto</h2>
                <p class="mb-0">{{ unir([pedido.nombre, pedido.apellido]) }}</p>
                <p class="mb-0 text-break">{{ pedido.email }}</p>
                <p class="mb-0">{{ pedido.telefono }}</p>
                <p v-if="pedido.notas_cliente" class="mb-0">Nota: {{ pedido.notas_cliente }}</p>
              </section>
              <section v-if="pedido.entrega" class="col-md-4" aria-label="Entrega">
                <h2 class="h6">Entrega</h2>
                <p class="mb-0">{{ unir([pedido.entrega.metodo_nombre, pedido.entrega.zona_nombre], ' · ') }}</p>
                <p class="mb-0">{{ pedido.entrega.destinatario }}</p>
                <p class="mb-0">{{ domicilio }}</p>
                <p class="mb-0">{{ pedido.entrega.referencias }}</p>
                <p v-if="pedido.entrega.seguimiento_codigo" class="mb-0">Seguimiento: {{ pedido.entrega.seguimiento_codigo }}</p>
              </section>
              <section v-if="pedido.facturacion" class="col-md-4" aria-label="Facturación">
                <h2 class="h6">Facturación</h2>
                <p class="mb-0">{{ pedido.facturacion.razon_social }}</p>
                <p class="mb-0">{{ unir([pedido.facturacion.tipo_documento, pedido.facturacion.numero_documento]) }}</p>
                <p class="mb-0">{{ pedido.facturacion.condicion_iva }}</p>
              </section>
            </div>

            <h2 class="h6">Pagos</h2>
            <TablaAdmin nombre="pedido-pagos" :columnas="columnasPagos" :filas="pedido.pagos" />
            <div v-if="errorDescarga" class="alert alert-danger mt-2" role="alert">{{ errorDescarga }}</div>
            <div v-for="pago in comprobantes" :key="pago.id" class="mt-2" style="max-width: 24rem">
              <p class="mb-1">Comprobante del intento {{ pago.intento }}</p>
              <button v-if="pago.comprobante_pdf" type="button" class="btn btn-outline-secondary btn-sm" data-descargar-comprobante @click="descargarComprobante(pago)">Descargar PDF</button>
              <ImagenTienda v-else :imagen-id="pago.comprobante_imagen_id" alt="Comprobante de pago" :fraccion="0.5" />
            </div>
          </div>

          <div class="col-12 col-xl-4">
            <AccionesPedido :pedido="pedido" @cambiado="cargar" />
            <h2 class="h6">Línea de tiempo</h2>
            <ol class="list-group list-group-numbered" data-lista="linea-tiempo">
              <li v-for="evento in pedido.eventos" :key="evento.id" class="list-group-item">
                <strong>{{ titulo(evento) }}</strong>
                <span class="d-block small text-body-secondary">{{ fecha(evento.creado_en, config.region) }} · {{ actor(evento) }}<template v-if="evento.visible_cliente"> · visible para el cliente</template></span>
                <span v-if="evento.detalle" class="d-block text-break">{{ evento.detalle }}</span>
              </li>
            </ol>
          </div>
        </div>
      </template>
    </EstadoCarga>
  </div>
</template>
