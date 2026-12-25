<script setup>
import { CrudModulo } from '@greenborn/vue-greenborn-crud'
import '@greenborn/vue-greenborn-crud/style.css'
import { useTienda } from '../../core/contexto.js'
import { httpGestion } from '../componentes/gestion/httpGestion.js'

const { http, sso } = useTienda()
const api = httpGestion(http, { omitirNulos: ['tipo', 'orden'] })

const campos = [
  { field: 'slug', headerName: 'Dirección (minúsculas y guiones)', type: 'text', required: true, sortable: true },
  { field: 'titulo', headerName: 'Título', type: 'text', required: true, sortable: true },
  { field: 'contenido_md', headerName: 'Contenido (Markdown)', type: 'text', form_type: 'markdown', required: true },
  { field: 'tipo', headerName: 'Tipo', type: 'select', sortable: true },
  { field: 'publicada', headerName: 'Publicada', type: 'boolean' },
  { field: 'orden', headerName: 'Orden', type: 'number', sortable: true },
]
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Páginas</h1>
    <CrudModulo recurso="tienda_contenidos" endpoint="/admin/paginas" :http="api" :permisos="sso.permisos.value"
      :campos="campos" :elemento="{ singular: 'Página', gender: 'F' }" />
  </div>
</template>
