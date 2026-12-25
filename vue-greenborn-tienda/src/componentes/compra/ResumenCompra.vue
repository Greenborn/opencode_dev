<script setup>
import { computed } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { formatearPrecio } from '../../core/formato.js'

/** Cotización del servidor (ver express-greenborn-tienda/CONTRATO.md, Cotizacion). */
const props = defineProps({ cotizacion: { type: Object, default: null } })
const { config } = useTienda()
const precio = (cent) => formatearPrecio(cent, config.region)

const filas = computed(() => {
  const c = props.cotizacion
  const salida = [['Subtotal', precio(c.subtotal_cent)]]
  if (c.descuento_promos_cent) salida.push(['Promociones', precio(-c.descuento_promos_cent)])
  if (c.descuento_cupon_cent) salida.push(['Cupón', precio(-c.descuento_cupon_cent)])
  if (c.ajuste_pago_cent) salida.push(['Ajuste por medio de pago', precio(c.ajuste_pago_cent)])
  if (c.envio && c.envio.costo_cent === null) salida.push(['Envío', 'A convenir'])
  else if (c.envio || c.envio_cent) salida.push(['Envío', c.envio_cent ? precio(c.envio_cent) : 'Gratis'])
  return salida
})
</script>

<template>
  <div v-if="cotizacion" class="tienda-resumen">
    <ul v-if="cotizacion.lineas && cotizacion.lineas.length" class="list-unstyled border-bottom pb-2 small">
      <li v-for="(l, i) in cotizacion.lineas" :key="i" class="d-flex justify-content-between gap-2">
        <span class="text-break">{{ l.cantidad }} x {{ l.nombre }}<template v-if="l.variante_texto"> ({{ l.variante_texto }})</template></span>
        <span class="text-nowrap">{{ precio(l.total_cent) }}</span>
      </li>
    </ul>
    <dl class="mb-0">
      <div v-for="[etiqueta, valor] in filas" :key="etiqueta" class="d-flex justify-content-between gap-2">
        <dt class="fw-normal">{{ etiqueta }}</dt>
        <dd class="mb-1 text-nowrap">{{ valor }}</dd>
      </div>
      <div class="d-flex justify-content-between gap-2 border-top pt-1 fs-5">
        <dt>Total</dt>
        <dd class="mb-0 fw-bold text-nowrap" data-total>{{ precio(cotizacion.total_cent) }}</dd>
      </div>
    </dl>
    <p v-if="config.precios.mostrarSinImpuestos && Number.isSafeInteger(cotizacion.sin_impuestos_cent)"
      class="small text-body-secondary mb-0">Precio sin impuestos nacionales: {{ precio(cotizacion.sin_impuestos_cent) }}</p>
  </div>
</template>
