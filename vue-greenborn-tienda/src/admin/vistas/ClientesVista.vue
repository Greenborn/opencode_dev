<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useTienda } from '../../core/contexto.js'
import BotonExportar from '../componentes/BotonExportar.vue'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import { fecha, unir } from '../componentes/gestion/util.js'

const { http, config } = useTienda()
const router = useRouter()
const q = ref('')
const aplicada = ref('')
const version = ref(0)

function buscar() {
  aplicada.value = q.value
  version.value += 1
}
const cargar = (pagina) => http.get('/admin/clientes', { params: { ...pagina, q: aplicada.value } })

const columnas = [
  { field: 'cliente', headerName: 'Nombre', texto: (c) => unir([c.nombre, c.apellido]) },
  { field: 'email', headerName: 'Email' },
  { field: 'telefono', headerName: 'Teléfono' },
  { field: 'verificado', headerName: 'Verificado', texto: (c) => (c.email_verificado_en ? 'Sí' : 'No') },
  { field: 'alta', headerName: 'Alta', texto: (c) => fecha(c.creado_en, config.region) },
  { field: 'baja', headerName: 'Anonimizado', texto: (c) => (c.anonimizado_en ? 'Sí' : 'No') },
]
const acciones = [{ key: 'ver', label: 'Ver', severity: 'outline-primary', onClick: (c) => router.push({ name: 'admin-cliente', params: { id: c.id } }) }]
</script>

<template>
  <div class="container-fluid py-3">
    <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
      <h1 class="h4 mb-0">Clientes</h1>
      <BotonExportar recurso="clientes" permiso="tienda_clientes.ver" :filtros="() => ({ q: aplicada })" />
    </div>
    <form class="d-flex gap-2 mb-3" role="search" @submit.prevent="buscar">
      <label class="visually-hidden" for="clientes-q">Buscar clientes</label>
      <input id="clientes-q" v-model.trim="q" type="search" class="form-control" maxlength="100" placeholder="Email o nombre" />
      <button type="submit" class="btn btn-primary">Buscar</button>
    </form>
    <TablaAdmin :key="version" nombre="clientes" :columnas="columnas" :cargar="cargar" :acciones="acciones" />
  </div>
</template>
