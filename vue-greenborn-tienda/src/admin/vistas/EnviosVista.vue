<script setup>
import { CrudModulo } from '@greenborn/vue-greenborn-crud'
import '@greenborn/vue-greenborn-crud/style.css'
import { useTienda } from '../../core/contexto.js'
import ZonasEnvio from '../componentes/gestion/ZonasEnvio.vue'
import { httpGestion } from '../componentes/gestion/httpGestion.js'

const { http, sso } = useTienda()
const api = httpGestion(http, { omitirNulos: ['orden'] })

const campos = [
  { field: 'codigo', headerName: 'Código', type: 'text', required: true, sortable: true },
  { field: 'nombre', headerName: 'Nombre', type: 'text', required: true, sortable: true },
  { field: 'tipo', headerName: 'Tipo', type: 'select', required: true, sortable: true },
  { field: 'direccion_retiro', headerName: 'Dirección de retiro', type: 'text' },
  { field: 'instrucciones', headerName: 'Instrucciones', type: 'text', form_type: 'textarea' },
  { field: 'orden', headerName: 'Orden', type: 'number', sortable: true },
  { field: 'activo', headerName: 'Activo', type: 'boolean' },
]
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Envíos</h1>
    <h2 class="h5">Métodos</h2>
    <CrudModulo recurso="tienda_envios" endpoint="/admin/envios/metodos" :http="api" :permisos="sso.permisos.value"
      :campos="campos" :elemento="{ singular: 'Método', gender: 'M' }" />
    <ZonasEnvio class="mt-4" />
  </div>
</template>
