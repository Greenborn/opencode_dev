<script setup>
import { CrudModulo } from '@greenborn/vue-greenborn-crud'
import '@greenborn/vue-greenborn-crud/style.css'
import { useTienda } from '../../core/contexto.js'
import { httpCupones } from '../componentes/catalogo/httpCupones.js'

const { http, sso, config } = useTienda()
const api = httpCupones(http, () => config.region.zonaHoraria)

const numero = (field, headerName, extra = {}) => ({ field, headerName, type: 'number', sortable: true, ...extra })
const fecha = (field, headerName) => ({ field, headerName, type: 'text', form_type: 'date', sortable: true })
const campos = [
  { field: 'codigo', headerName: 'Código', type: 'text', required: true, sortable: true },
  {
    field: 'tipo', headerName: 'Tipo', type: 'select', required: true,
    options: [{ value: 'porcentaje', label: 'Porcentaje' }, { value: 'monto', label: 'Monto fijo' }, { value: 'envio_gratis', label: 'Envío gratis' }],
  },
  numero('valor', 'Descuento (% o importe)'),
  numero('minimo_cent', 'Compra mínima'),
  numero('tope_cent', 'Tope de descuento'),
  numero('usos_maximos', 'Usos máximos'),
  numero('usos_por_cliente', 'Usos por cliente'),
  numero('usos', 'Usos', { writable: false }),
  fecha('desde', 'Desde'),
  fecha('hasta', 'Hasta'),
  { field: 'activo', headerName: 'Activo', type: 'boolean' },
]
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Cupones</h1>
    <CrudModulo recurso="tienda_cupones" endpoint="/admin/cupones" :http="api" :permisos="sso.permisos.value"
      :campos="campos" :elemento="{ singular: 'Cupón', gender: 'M' }" />
  </div>
</template>
