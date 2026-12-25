<script setup>
import { reactive, ref } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import { formatearFecha } from '../../core/formato.js'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import ErroresFormulario from '../componentes/catalogo/ErroresFormulario.vue'
import { useEnvio } from '../componentes/catalogo/formulario.js'

const { http, sso, config } = useTienda()
const avisos = useAvisos()

const q = ref('')
const bajoMinimo = ref(false)
const filtros = ref({})
const version = ref(0)
const tabla = ref(null)
function filtrar() {
  filtros.value = { q: q.value, bajo_minimo: bajoMinimo.value ? true : undefined }
  version.value += 1
}
const cargar = (pagina) => http.get('/admin/stock', { params: { ...filtros.value, ...pagina } })

const columnas = [
  { field: 'nombre', headerName: 'Producto' },
  { field: 'sku', headerName: 'SKU' },
  { field: 'stock_fisico', headerName: 'Físico' },
  { field: 'stock_reservado', headerName: 'Reservado' },
  { field: 'disponible', headerName: 'Disponible', texto: (v) => v.stock_fisico - v.stock_reservado },
  { field: 'stock_minimo', headerName: 'Mínimo' },
  { field: 'controla_stock', headerName: 'Controla', texto: (v) => (v.controla_stock ? 'Sí' : 'No') },
]

const ajustando = ref(null)
const f = reactive({ modo: 'sumar', cantidad: null, motivo: '' })
const { enviando, error, enviar } = useEnvio('no se pudo ajustar el stock')
function ajustar(fila) {
  error.value = null
  ajustando.value = fila
  Object.assign(f, { modo: 'sumar', cantidad: null, motivo: '' })
}
async function guardar() {
  const cuerpo = { variante_id: ajustando.value.variante_id, motivo: f.motivo }
  if (f.modo === 'fijar') cuerpo.nuevo_fisico = f.cantidad
  else cuerpo.cantidad = f.modo === 'restar' ? -f.cantidad : f.cantidad
  const bien = await enviar(() => http.post('/admin/stock/ajustes', cuerpo))
  if (bien) {
    ajustando.value = null
    avisos.exito('Stock ajustado.')
    tabla.value.recargar()
  }
}

const historial = ref(null)
const movimientos = ref([])
async function verMovimientos(fila) {
  try {
    movimientos.value = await http.get(`/admin/stock/${fila.variante_id}/movimientos`)
    historial.value = fila
  } catch (e) {
    avisos.error(e, 'no se pudieron cargar los movimientos')
  }
}
const columnasMovimientos = [
  { field: 'creado_en', headerName: 'Fecha', texto: (m) => formatearFecha(m.creado_en, config.region) },
  { field: 'tipo', headerName: 'Tipo' },
  { field: 'cantidad', headerName: 'Cantidad' },
  { field: 'fisico_resultante', headerName: 'Físico' },
  { field: 'reservado_resultante', headerName: 'Reservado' },
  { field: 'motivo', headerName: 'Motivo' },
  { field: 'pedido_id', headerName: 'Pedido' },
]

const acciones = [
  ...(sso.tienePermiso('tienda_stock.ajustar') ? [{ key: 'ajustar', label: 'Ajustar', severity: 'outline-primary', onClick: ajustar }] : []),
  { key: 'movimientos', label: 'Movimientos', severity: 'outline-secondary', onClick: verMovimientos },
]
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Stock</h1>
    <form class="row g-2 align-items-end mb-3" role="search" @submit.prevent="filtrar">
      <div class="col-12 col-md">
        <label for="stock-q" class="form-label small mb-0">Buscar (nombre o SKU)</label>
        <input id="stock-q" v-model.trim="q" type="search" class="form-control" />
      </div>
      <div class="col-auto form-check mb-2">
        <input id="stock-bajo" v-model="bajoMinimo" type="checkbox" class="form-check-input" />
        <label for="stock-bajo" class="form-check-label">Bajo el mínimo</label>
      </div>
      <div class="col-auto"><button type="submit" class="btn btn-primary">Filtrar</button></div>
    </form>

    <form v-if="ajustando" class="card card-body mb-3" data-test="form-ajuste" @submit.prevent="guardar">
      <h2 class="h6">Ajustar {{ ajustando.nombre }} ({{ ajustando.sku }}) — físico actual: {{ ajustando.stock_fisico }}</h2>
      <div class="row g-2 align-items-end">
        <div class="col-6 col-md-3">
          <label for="aj-modo" class="form-label">Operación</label>
          <select id="aj-modo" v-model="f.modo" class="form-select">
            <option value="sumar">Ingreso (sumar)</option>
            <option value="restar">Egreso (restar)</option>
            <option value="fijar">Fijar stock físico</option>
          </select>
        </div>
        <div class="col-6 col-md-2">
          <label for="aj-cantidad" class="form-label">Cantidad</label>
          <input id="aj-cantidad" v-model.number="f.cantidad" type="number" min="0" step="1" required class="form-control" />
        </div>
        <div class="col-12 col-md">
          <label for="aj-motivo" class="form-label">Motivo</label>
          <input id="aj-motivo" v-model.trim="f.motivo" required maxlength="255" class="form-control" />
        </div>
        <div class="col-auto">
          <button type="submit" class="btn btn-primary" :disabled="enviando">Guardar ajuste</button>
          <button type="button" class="btn btn-link" @click="ajustando = null">Cancelar</button>
        </div>
      </div>
      <ErroresFormulario :error="error" />
    </form>

    <TablaAdmin :key="version" ref="tabla" nombre="stock" clave="variante_id" :columnas="columnas" :cargar="cargar" :acciones="acciones" />

    <section v-if="historial" class="card card-body mt-3" aria-label="Movimientos de stock">
      <div class="d-flex justify-content-between">
        <h2 class="h6">Movimientos de {{ historial.nombre }} ({{ historial.sku }})</h2>
        <button type="button" class="btn btn-sm btn-outline-secondary" @click="historial = null">Cerrar</button>
      </div>
      <TablaAdmin :key="historial.variante_id" nombre="stock-movimientos" :columnas="columnasMovimientos" :filas="movimientos" />
    </section>
  </div>
</template>
