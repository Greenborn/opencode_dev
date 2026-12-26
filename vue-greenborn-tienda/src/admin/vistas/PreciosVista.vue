<script setup>
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import { formatearFecha, formatearPrecio } from '../../core/formato.js'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import FiltrosPanel from '../componentes/catalogo/FiltrosPanel.vue'
import AsistenteMasivo from '../componentes/catalogo/AsistenteMasivo.vue'
import { useListas } from '../componentes/catalogo/useListas.js'
import { edicionPrecios } from '../componentes/catalogo/edicionPrecios.js'

const { http, sso, config } = useTienda()
const avisos = useAvisos()
const route = useRoute()
const { categorias, marcas } = useListas()

const listas = ref([])
const lista = ref(null)
const filtros = ref({})
const version = ref(0)
const tabla = ref(null)
const historial = ref(null)
const movimientos = ref([])

onMounted(async () => {
  try {
    listas.value = await http.get('/admin/listas-precios')
    // `?lista=<id>` llega desde la pantalla de listas; si no existe, se muestra la predeterminada.
    const pedida = listas.value.find((l) => String(l.id) === route.query.lista)
    const inicial = pedida === undefined ? listas.value.find((l) => l.es_predeterminada) : pedida
    if (inicial) lista.value = inicial.id
  } catch (e) {
    avisos.error(e, 'no se pudieron cargar las listas de precios')
  }
})

const deLista = () => (lista.value === null ? {} : { lista_id: lista.value })
const cargar = (pagina) => http.get('/admin/precios', { params: { ...deLista(), ...filtros.value, ...pagina } })
function filtrar(criterios) {
  filtros.value = criterios
  version.value += 1
}
function cambiarLista() {
  historial.value = null
  version.value += 1
}

const dinero = (cent) => (cent === null ? '' : formatearPrecio(cent, config.region))
const columnas = [
  { field: 'nombre', headerName: 'Producto' },
  { field: 'variante_texto', headerName: 'Variante' },
  { field: 'sku', headerName: 'SKU' },
  { field: 'precio', headerName: 'Precio', texto: (v) => (v.precio_cent === null ? 'Sin precio' : dinero(v.precio_cent)) },
  { field: 'tachado', headerName: 'Precio tachado', texto: (v) => dinero(v.precio_tachado_cent) },
]
const edicion = sso.tienePermiso('tienda_precios.editar') ? edicionPrecios(http, deLista) : null

async function verHistorial(fila) {
  try {
    const r = await http.get(`/admin/precios/${fila.variante_id}/historial`, { params: { ...deLista(), por_pagina: 100 } })
    movimientos.value = r.items
    historial.value = fila
  } catch (e) {
    avisos.error(e, 'no se pudo cargar el historial')
  }
}
const columnasHistorial = [
  { field: 'creado_en', headerName: 'Fecha', texto: (h) => formatearFecha(h.creado_en, config.region) },
  { field: 'anterior', headerName: 'Anterior', texto: (h) => dinero(h.anterior_cent) },
  { field: 'nuevo', headerName: 'Nuevo', texto: (h) => dinero(h.nuevo_cent) },
  { field: 'origen', headerName: 'Origen' },
]
function quitarPrecio(fila) {
  if (fila.precio_cent === null) {
    avisos.advertencia('La variante no tiene precio en esta lista.')
    return
  }
  avisos.confirmar({
    titulo: 'Quitar precio',
    texto: `¿Quitar el precio de ${fila.nombre} (${fila.sku}) en esta lista?`,
    peligro: true,
    alConfirmar: async () => {
      try {
        await http.delete(`/admin/precios/${fila.variante_id}`, { params: deLista() })
        tabla.value.recargar()
      } catch (e) {
        avisos.error(e, 'no se pudo quitar el precio')
      }
    },
  })
}
const acciones = [
  { key: 'historial', label: 'Historial', severity: 'outline-secondary', onClick: verHistorial },
  ...(edicion === null ? [] : [{ key: 'quitar', label: 'Quitar precio', severity: 'outline-danger', onClick: quitarPrecio }]),
]
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Precios</h1>
    <div class="mb-2" style="max-width: 20rem">
      <label for="precios-lista" class="form-label">Lista de precios</label>
      <select id="precios-lista" v-model="lista" class="form-select" @change="cambiarLista">
        <option v-for="l in listas" :key="l.id" :value="l.id">{{ l.nombre }}{{ l.activa ? '' : ' (inactiva)' }}</option>
      </select>
    </div>

    <AsistenteMasivo v-if="sso.tienePermiso('tienda_precios.masivo') && lista !== null" :key="lista" :lista-id="lista"
      :categorias="categorias" :marcas="marcas" @cambiado="tabla.recargar()" />

    <h2 class="h5 mt-3">Edición en línea</h2>
    <p v-if="edicion" class="form-text">Doble clic (o el lápiz) en Precio o Precio tachado; Enter guarda, Escape cancela.</p>
    <FiltrosPanel :categorias="categorias" :marcas="marcas" prefijo="precios" @filtrar="filtrar" />
    <TablaAdmin v-if="lista !== null" :key="`${lista}-${version}`" ref="tabla" nombre="precios" clave="variante_id"
      :columnas="columnas" :cargar="cargar" :edicion="edicion" :acciones="acciones" />

    <section v-if="historial" class="card card-body mt-3" aria-label="Historial de precios">
      <div class="d-flex justify-content-between">
        <h2 class="h6">Historial de {{ historial.nombre }} ({{ historial.sku }})</h2>
        <button type="button" class="btn btn-sm btn-outline-secondary" @click="historial = null">Cerrar</button>
      </div>
      <TablaAdmin :key="historial.variante_id" nombre="precios-historial" :columnas="columnasHistorial" :filas="movimientos" />
    </section>
  </div>
</template>
