<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTienda } from '../../core/contexto.js'
import { ETIQUETAS_ESTADO, ETIQUETAS_PAGO } from '../../componentes/EstadoPedido.vue'
import BotonExportar from '../componentes/BotonExportar.vue'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import { paredAIso } from '../componentes/catalogo/util.js'
import { fecha, precio, unir } from '../componentes/gestion/util.js'

const { http, config } = useTienda()
const route = useRoute()
const router = useRouter()

/** El tablero enlaza con `?estado=`. */
const inicial = (valor, etiquetas) => (Object.hasOwn(etiquetas, String(valor)) ? valor : '')
const filtros = reactive({ q: '', estado: inicial(route.query.estado, ETIQUETAS_ESTADO), estado_pago: inicial(route.query.estado_pago, ETIQUETAS_PAGO), desde: '', hasta: '' })
const aplicados = ref({ ...filtros })
const version = ref(0)

function filtrar() {
  aplicados.value = { ...filtros }
  version.value += 1
}

function consulta() {
  const { desde, hasta, ...resto } = aplicados.value
  const zona = config.region.zonaHoraria
  return {
    ...resto,
    desde: desde === '' ? '' : paredAIso(`${desde}T00:00`, zona),
    hasta: hasta === '' ? '' : paredAIso(`${hasta}T23:59`, zona),
  }
}
const cargar = (pagina) => http.get('/admin/pedidos', { params: { ...pagina, ...consulta() } })

const etiqueta = (tabla, valor) => (Object.hasOwn(tabla, valor) ? tabla[valor][0] : valor)
const columnas = [
  { field: 'codigo', headerName: 'Pedido' },
  { field: 'creado_en', headerName: 'Fecha', texto: (p) => fecha(p.creado_en, config.region) },
  { field: 'cliente', headerName: 'Cliente', texto: (p) => unir([p.nombre, p.apellido]) },
  { field: 'email', headerName: 'Email' },
  { field: 'estado', headerName: 'Estado', texto: (p) => etiqueta(ETIQUETAS_ESTADO, p.estado) },
  { field: 'estado_pago', headerName: 'Pago', texto: (p) => etiqueta(ETIQUETAS_PAGO, p.estado_pago) },
  { field: 'medio_pago_nombre', headerName: 'Medio' },
  { field: 'total', headerName: 'Total', texto: (p) => precio(p.total_cent, config.region) },
  { field: 'motivo_revision', headerName: 'Revisión' },
]
const acciones = [{ key: 'ver', label: 'Ver', severity: 'outline-primary', onClick: (p) => router.push({ name: 'admin-pedido', params: { id: p.id } }) }]
</script>

<template>
  <div class="container-fluid py-3">
    <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
      <h1 class="h4 mb-0">Pedidos</h1>
      <BotonExportar recurso="pedidos" permiso="tienda_pedidos.ver" :filtros="consulta" />
    </div>
    <form class="row g-2 align-items-end mb-3" @submit.prevent="filtrar">
      <div class="col-12 col-md-3">
        <label class="form-label" for="pedidos-q">Buscar</label>
        <input id="pedidos-q" v-model.trim="filtros.q" type="search" class="form-control" maxlength="100" placeholder="Código, email o nombre" />
      </div>
      <div class="col-6 col-md-2">
        <label class="form-label" for="pedidos-estado">Estado</label>
        <select id="pedidos-estado" v-model="filtros.estado" class="form-select">
          <option value="">Todos</option>
          <option v-for="(dato, valor) in ETIQUETAS_ESTADO" :key="valor" :value="valor">{{ dato[0] }}</option>
        </select>
      </div>
      <div class="col-6 col-md-2">
        <label class="form-label" for="pedidos-pago">Pago</label>
        <select id="pedidos-pago" v-model="filtros.estado_pago" class="form-select">
          <option value="">Todos</option>
          <option v-for="(dato, valor) in ETIQUETAS_PAGO" :key="valor" :value="valor">{{ dato[0] }}</option>
        </select>
      </div>
      <div class="col-6 col-md-2">
        <label class="form-label" for="pedidos-desde">Desde</label>
        <input id="pedidos-desde" v-model="filtros.desde" type="date" class="form-control" />
      </div>
      <div class="col-6 col-md-2">
        <label class="form-label" for="pedidos-hasta">Hasta</label>
        <input id="pedidos-hasta" v-model="filtros.hasta" type="date" class="form-control" />
      </div>
      <div class="col-12 col-md-1"><button type="submit" class="btn btn-primary w-100">Filtrar</button></div>
    </form>
    <TablaAdmin :key="version" nombre="pedidos" :columnas="columnas" :cargar="cargar" :acciones="acciones" />
  </div>
</template>
