<script setup>
// Dueño: agente 5D.
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useTienda } from '../../../core/contexto.js'
import { formatearFecha, formatearPrecio } from '../../../core/formato.js'
import { ETIQUETAS_ESTADO, ETIQUETAS_PAGO } from '../../../componentes/EstadoPedido.vue'
import EstadoCarga from '../../../componentes/EstadoCarga.vue'
import NavCuenta from '../../../componentes/cuenta/NavCuenta.vue'
import TablaCuenta from '../../../componentes/cuenta/TablaCuenta.vue'
import { useSesionCuenta } from '../../../componentes/cuenta/util.js'

const router = useRouter()
const { http, config } = useTienda()
const sesionCerrada = useSesionCuenta()
const error = ref(null)
const total = ref(null)

const columnas = [
  { field: 'codigo', headerName: 'Pedido' },
  { field: 'fecha', headerName: 'Fecha' },
  { field: 'estado_texto', headerName: 'Estado' },
  { field: 'pago_texto', headerName: 'Pago' },
  { field: 'importe', headerName: 'Total' },
]
const acciones = [
  { key: 'ver', icon: 'eye', severity: 'outline-primary', label: 'Ver', onClick: (p) => router.push({ name: 'cuenta-pedido', params: { codigo: p.codigo } }) },
]
const etiqueta = (tabla, valor) => (Object.hasOwn(tabla, valor) ? tabla[valor][0] : valor)

async function cargar(pagina) {
  const data = await http.get('/mi/pedidos', { params: pagina })
  total.value = data.total
  return {
    total: data.total,
    filas: data.items.map((p) => ({
      ...p,
      fecha: formatearFecha(p.creado_en, config.region),
      estado_texto: etiqueta(ETIQUETAS_ESTADO, p.estado),
      pago_texto: etiqueta(ETIQUETAS_PAGO, p.estado_pago),
      importe: formatearPrecio(p.total_cent, config.region),
    })),
  }
}

function fallo(e) {
  if (!sesionCerrada()) error.value = e
}
</script>

<template>
  <div>
    <NavCuenta />
    <h1 class="h4">Mis pedidos</h1>
    <p v-if="total === 0">Todavía no hiciste pedidos. <RouterLink :to="{ name: 'productos' }">Ver productos</RouterLink></p>
    <!-- Al reintentar se vuelve a montar la tabla, que recarga. -->
    <EstadoCarga :error="error" @reintentar="error = null">
      <TablaCuenta v-show="total !== 0" :columnas="columnas" :cargar="cargar" :acciones="acciones" @error="fallo" />
    </EstadoCarga>
  </div>
</template>
