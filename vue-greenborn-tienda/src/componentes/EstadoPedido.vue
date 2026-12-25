<script>
export const ETIQUETAS_ESTADO = {
  pendiente_pago: ['Pendiente de pago', 'warning'],
  a_confirmar: ['A confirmar', 'warning'],
  confirmado: ['Confirmado', 'success'],
  en_preparacion: ['En preparación', 'info'],
  enviado: ['Enviado', 'info'],
  listo_para_retirar: ['Listo para retirar', 'info'],
  entregado: ['Entregado', 'success'],
  cancelado: ['Cancelado', 'danger'],
  expirado: ['Expirado', 'secondary'],
  en_revision: ['En revisión', 'warning'],
}
export const ETIQUETAS_PAGO = {
  pendiente: ['Pago pendiente', 'secondary'],
  informado: ['Pago informado', 'info'],
  aprobado: ['Pago aprobado', 'success'],
  rechazado: ['Pago rechazado', 'danger'],
  reembolso_parcial: ['Reembolso parcial', 'warning'],
  reembolsado: ['Reembolsado', 'secondary'],
  contracargo: ['Contracargo', 'danger'],
}
</script>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  estado: { type: String, required: true },
  tipo: { type: String, default: 'pedido', validator: (v) => ['pedido', 'pago'].includes(v) },
})
const dato = computed(() => {
  const tabla = props.tipo === 'pago' ? ETIQUETAS_PAGO : ETIQUETAS_ESTADO
  return Object.hasOwn(tabla, props.estado) ? tabla[props.estado] : [props.estado, 'secondary']
})
</script>

<template>
  <span class="badge" :class="`text-bg-${dato[1]}`">{{ dato[0] }}</span>
</template>
