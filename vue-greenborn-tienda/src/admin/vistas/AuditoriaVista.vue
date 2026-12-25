<script setup>
import { reactive, ref } from 'vue'
import { useTienda } from '../../core/contexto.js'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import { fecha } from '../componentes/gestion/util.js'

const { http, config } = useTienda()
const filtros = reactive({ recurso: '', recurso_id: '' })
const aplicados = ref({ ...filtros })
const version = ref(0)

function filtrar() {
  aplicados.value = { ...filtros }
  version.value += 1
}
const cargar = (pagina) => http.get('/admin/auditoria', { params: { ...pagina, ...aplicados.value } })

const columnas = [
  { field: 'fecha', headerName: 'Fecha', texto: (a) => fecha(a.creado_en, config.region) },
  { field: 'usuario_id', headerName: 'Usuario' },
  { field: 'accion', headerName: 'Acción' },
  { field: 'recurso', headerName: 'Recurso' },
  { field: 'recurso_id', headerName: 'ID' },
  { field: 'cambios_json', headerName: 'Cambios' },
  { field: 'ip', headerName: 'IP' },
]
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Auditoría</h1>
    <form class="row g-2 align-items-end mb-3" @submit.prevent="filtrar">
      <div class="col-6 col-md-3">
        <label class="form-label" for="auditoria-recurso">Recurso</label>
        <input id="auditoria-recurso" v-model.trim="filtros.recurso" class="form-control" />
      </div>
      <div class="col-6 col-md-3">
        <label class="form-label" for="auditoria-id">ID del recurso</label>
        <input id="auditoria-id" v-model.trim="filtros.recurso_id" class="form-control" />
      </div>
      <div class="col-12 col-md-2"><button type="submit" class="btn btn-primary w-100">Filtrar</button></div>
    </form>
    <TablaAdmin :key="version" nombre="auditoria" :columnas="columnas" :cargar="cargar" />
  </div>
</template>
