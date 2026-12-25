<script setup>
import { CrudModulo } from '@greenborn/vue-greenborn-crud'
import '@greenborn/vue-greenborn-crud/style.css'
import { useTienda } from '../../core/contexto.js'
import { httpGestion } from '../componentes/gestion/httpGestion.js'

const { http, sso } = useTienda()
const api = httpGestion(http, { centesimos: ['ajuste_bp', 'minimo_cent', 'maximo_cent'], omitirNulos: ['ajuste_bp', 'orden'] })

const campos = [
  { field: 'codigo', headerName: 'Código', type: 'text', required: true, sortable: true },
  { field: 'proveedor', headerName: 'Proveedor', type: 'select', required: true, sortable: true },
  { field: 'nombre', headerName: 'Nombre', type: 'text', required: true, sortable: true },
  { field: 'instrucciones_md', headerName: 'Instrucciones', type: 'text', form_type: 'markdown' },
  { field: 'ajuste_bp', headerName: 'Ajuste % (negativo: descuento)', type: 'number', sortable: true },
  { field: 'texto_cuotas', headerName: 'Texto de cuotas', type: 'text' },
  { field: 'horas_reserva', headerName: 'Horas de reserva', type: 'number' },
  { field: 'requiere_pago_previo', headerName: 'Requiere pago previo', type: 'boolean' },
  { field: 'minimo_cent', headerName: 'Mínimo ($)', type: 'number' },
  { field: 'maximo_cent', headerName: 'Máximo ($)', type: 'number' },
  { field: 'orden', headerName: 'Orden', type: 'number', sortable: true },
  { field: 'activo', headerName: 'Activo', type: 'boolean' },
]
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Medios de pago</h1>
    <CrudModulo recurso="tienda_medios_pago" endpoint="/admin/medios-pago" :http="api" :permisos="sso.permisos.value"
      :campos="campos" :elemento="{ singular: 'Medio de pago', gender: 'M' }" />
  </div>
</template>
