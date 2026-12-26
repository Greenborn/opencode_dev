<script setup>
import { computed, ref, shallowRef } from 'vue'
import { useRoute } from 'vue-router'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import { fecha } from '../componentes/gestion/util.js'

const { http, sso, config } = useTienda()
const avisos = useAvisos()
const route = useRoute()
const puedeReintentar = sso.tienePermiso('tienda_avisos.reintentar')

const TIPOS = { email: 'Correos', mercado_pago: 'Notificaciones de Mercado Pago' }
const tipo = ref(Object.hasOwn(TIPOS, route.query.tipo ?? '') ? route.query.tipo : 'email')
const tabla = ref(null)
const marcados = shallowRef([])
const disponible = ref(true)
const enviando = ref(false)

async function cargar(pagina) {
  const data = await http.get('/admin/avisos', { params: { ...pagina, tipo: tipo.value } })
  disponible.value = data.puede_reintentar
  marcados.value = []
  return data
}

function cambiarTipo() {
  marcados.value = []
  disponible.value = true
}

async function reintentar(filas) {
  if (enviando.value || filas.length === 0) return
  enviando.value = true
  try {
    const { reintentados, omitidos } = await http.post('/admin/avisos/reintentar', { tipo: tipo.value, ids: filas.map((f) => f.id) })
    const resumen = `En cola para reintentar: ${reintentados.length}.`
    if (omitidos.length === 0) avisos.exito(resumen)
    else avisos.advertencia(`${resumen} Ya no estaban fallidos: ${omitidos.length}.`)
    marcados.value = []
    tabla.value.recargar()
  } catch (error) {
    avisos.error(error, 'no se pudo reintentar')
  } finally {
    enviando.value = false
  }
}

const columnas = computed(() => [
  { field: 'fecha', headerName: tipo.value === 'email' ? 'Último intento' : 'Recibida', texto: (a) => fecha(a.fecha, config.region) },
  { field: 'evento', headerName: 'Evento' },
  { field: 'referencia', headerName: tipo.value === 'email' ? 'Pedido o solicitud' : 'Orden', texto: (a) => a.referencia ?? '—' },
  ...(tipo.value === 'email' ? [{ field: 'destino', headerName: 'Destino' }] : []),
  { field: 'intentos', headerName: 'Intentos' },
  { field: 'error', headerName: 'Error', texto: (a) => a.error ?? '—' },
])
const acciones = puedeReintentar
  ? [{ key: 'reintentar', label: 'Reintentar', severity: 'outline-primary', onClick: (a) => reintentar([a]) }]
  : []
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Avisos fallidos</h1>
    <div class="d-flex flex-wrap align-items-end gap-2 mb-3">
      <div>
        <label class="form-label" for="avisos-tipo">Tipo</label>
        <select id="avisos-tipo" v-model="tipo" class="form-select" @change="cambiarTipo">
          <option v-for="(nombre, valor) in TIPOS" :key="valor" :value="valor">{{ nombre }}</option>
        </select>
      </div>
      <button v-if="puedeReintentar" type="button" class="btn btn-primary" data-accion="reintentar-marcados"
        :disabled="enviando || !disponible || marcados.length === 0" @click="reintentar(marcados)">
        Reintentar marcados ({{ marcados.length }})
      </button>
    </div>
    <p v-if="!disponible" class="alert alert-warning" role="alert">
      No se puede reintentar: {{ tipo === 'email' ? 'la tienda no tiene un proveedor de email configurado' : 'Mercado Pago no está configurado' }}.
    </p>
    <TablaAdmin ref="tabla" :key="tipo" :nombre="`avisos-${tipo}`" :columnas="columnas" :cargar="cargar" :acciones="acciones"
      :seleccion="puedeReintentar" @seleccion="marcados = $event" />
  </div>
</template>
