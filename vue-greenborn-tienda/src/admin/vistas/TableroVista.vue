<script setup>
import { computed, defineComponent, h, markRaw, onMounted } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { DashboardCardsGrid } from '@greenborn/vue-greenborn-dashboard-cards'
import '@greenborn/vue-greenborn-dashboard-cards/style.css'
import { useTienda } from '../../core/contexto.js'
import EstadoCarga from '../../componentes/EstadoCarga.vue'
import { ETIQUETAS_ESTADO, ETIQUETAS_PAGO } from '../../componentes/EstadoPedido.vue'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import { useRecurso } from '../componentes/gestion/useRecurso.js'
import { fecha, precio } from '../componentes/gestion/util.js'

const { http, sso, config } = useTienda()
const router = useRouter()
const conPedidos = config.venta.modo !== 'catalogo'
const { datos, cargando, error, cargar } = useRecurso('no se pudo cargar el tablero', () => http.get('/admin/tablero'))
onMounted(cargar)

const puedeVerPedidos = conPedidos && sso.tienePermiso('tienda_pedidos.ver')
const destinoAvisos = (tipo) => (sso.tienePermiso('tienda_avisos.ver') ? { name: 'admin-avisos', query: { tipo } } : null)

/** Cada card lee del resumen ya cargado; `destino` enlaza a la sección que lo resuelve. */
function card(clave, titulo, ordenDefault, valor, detalle, destino) {
  const componente = markRaw(defineComponent(() => () => h('div', { 'data-card-valor': clave }, [
    h('p', { class: 'fs-3 mb-0' }, String(valor(datos.value))),
    detalle === null ? null : h('p', { class: 'mb-0 text-body-secondary' }, detalle(datos.value)),
    destino === null ? null : h(RouterLink, { to: destino }, () => 'Ver'),
  ])))
  return { clave, titulo, tipo: 'NUMERO', anchoDefault: 1, ordenDefault, componente }
}

const ventas = (clave, titulo, orden) => card(`ventas-${clave}`, titulo, orden,
  (d) => precio(d.ventas[clave].total_cent, config.region), (d) => `${d.ventas[clave].cantidad} pedidos`, null)

const cards = [
  ...(conPedidos ? [
    ventas('ultimas_24h', 'Ventas 24 h', 1),
    ventas('ultimos_7_dias', 'Ventas 7 días', 2),
    ventas('ultimos_30_dias', 'Ventas 30 días', 3),
    card('comprobantes', 'Comprobantes por revisar', 4, (d) => d.comprobantes_por_revisar, null,
      puedeVerPedidos ? { name: 'admin-pedidos', query: { estado: 'pendiente_pago', estado_pago: 'informado' } } : null),
  ] : []),
  card('stock', 'Stock bajo', 5, (d) => d.stock_bajo, null, sso.tienePermiso('tienda_stock.ver') ? { name: 'admin-stock' } : null),
  card('solicitudes', 'Solicitudes abiertas', 6, (d) => d.solicitudes_nuevas, null,
    sso.tienePermiso('tienda_solicitudes.listar') ? { name: 'admin-solicitudes' } : null),
  card('avisos', 'Avisos fallidos', 7, (d) => d.avisos_fallidos, null, destinoAvisos('email')),
  ...(conPedidos ? [card('mp', 'Notificaciones de pago fallidas', 8, (d) => d.notificaciones_mp_fallidas, null, destinoAvisos('mercado_pago'))] : []),
]

const porEstado = computed(() => Object.entries(datos.value.pedidos_por_estado)
  .filter(([, cantidad]) => cantidad > 0)
  .map(([estado, cantidad]) => ({ estado, cantidad, nombre: Object.hasOwn(ETIQUETAS_ESTADO, estado) ? ETIQUETAS_ESTADO[estado][0] : estado })))

const etiqueta = (tabla, valor) => (Object.hasOwn(tabla, valor) ? tabla[valor][0] : valor)
const columnas = [
  { field: 'codigo', headerName: 'Pedido' },
  { field: 'fecha', headerName: 'Fecha', texto: (p) => fecha(p.creado_en, config.region) },
  { field: 'estado', headerName: 'Estado', texto: (p) => etiqueta(ETIQUETAS_ESTADO, p.estado) },
  { field: 'estado_pago', headerName: 'Pago', texto: (p) => etiqueta(ETIQUETAS_PAGO, p.estado_pago) },
  { field: 'total', headerName: 'Total', texto: (p) => precio(p.total_cent, config.region) },
]
const acciones = puedeVerPedidos
  ? [{ key: 'ver', label: 'Ver', severity: 'outline-primary', onClick: (p) => router.push({ name: 'admin-pedido', params: { id: p.id } }) }]
  : []
</script>

<template>
  <div class="container-fluid py-3">
    <div class="d-flex justify-content-between align-items-center mb-2">
      <h1 class="h4 mb-0">Tablero</h1>
      <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="cargando" @click="cargar">Actualizar</button>
    </div>
    <EstadoCarga :cargando="cargando && datos === null" :error="error" @reintentar="cargar">
      <template v-if="datos">
        <DashboardCardsGrid :cards="cards" preferencias-clave="tienda_tablero" almacenamiento="localStorage"
          :permitir-nuevas-pestanas="false" :mostrar-filtro="false" />
        <template v-if="conPedidos">
          <h2 class="h6 mt-3">Pedidos por estado</h2>
          <p v-if="porEstado.length === 0" class="text-body-secondary">Todavía no hay pedidos.</p>
          <ul v-else class="list-inline">
            <li v-for="e in porEstado" :key="e.estado" class="list-inline-item mb-2">
              <RouterLink v-if="puedeVerPedidos" class="btn btn-sm btn-outline-secondary" :to="{ name: 'admin-pedidos', query: { estado: e.estado } }">{{ e.nombre }}: {{ e.cantidad }}</RouterLink>
              <span v-else class="badge text-bg-secondary">{{ e.nombre }}: {{ e.cantidad }}</span>
            </li>
          </ul>
          <h2 class="h6">Últimos pedidos</h2>
          <TablaAdmin nombre="tablero-pedidos" :columnas="columnas" :filas="datos.ultimos_pedidos" :acciones="acciones" />
        </template>
      </template>
    </EstadoCarga>
  </div>
</template>
