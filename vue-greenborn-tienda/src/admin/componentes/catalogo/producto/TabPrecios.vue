<script setup>
import { computed } from 'vue'
import { useTienda } from '../../../../core/contexto.js'
import TablaAdmin from '../TablaAdmin.vue'
import { edicionPrecios } from '../edicionPrecios.js'
import { formatearPrecio } from '../../../../core/formato.js'

const props = defineProps({ producto: { type: Object, required: true } })
const emit = defineEmits(['guardado'])
const { http, sso, config } = useTienda()

const filas = computed(() => props.producto.variantes.map((v) => ({ ...v, variante_id: v.id })))
const dinero = (cent) => (cent === null ? 'Sin precio' : formatearPrecio(cent, config.region))
const columnas = [
  { field: 'sku', headerName: 'SKU' },
  { field: 'precio', headerName: 'Precio', texto: (v) => dinero(v.precio_cent) },
  { field: 'tachado', headerName: 'Precio tachado', texto: (v) => (v.precio_tachado_cent === null ? '' : dinero(v.precio_tachado_cent)) },
]
const edicion = sso.tienePermiso('tienda_precios.editar') ? edicionPrecios(http) : null
</script>

<template>
  <div>
    <p class="form-text">Lista predeterminada. Las demás listas se editan en la sección Precios. Doble clic en una celda para editar.</p>
    <TablaAdmin nombre="precios-producto" clave="variante_id" :columnas="columnas" :filas="filas" :edicion="edicion"
      @guardado="emit('guardado')" />
  </div>
</template>
