<template>
  <Guia titulo="Debounce de búsqueda y filtros (cliente con 20.000 filas y lazy)">
    <li>Escribí rápido en la búsqueda: la escritura no se traba y las filas cambian recién ~300 ms después de la última tecla (400 ms en filtros de columna).</li>
    <li>En lazy, abajo aparece un solo pedido por pausa, no uno por tecla.</li>
    <li>Un filtro tipo select (Estado) se aplica de inmediato.</li>
    <li>Escribí y antes de que venza ordená o paginá: se aplica lo pendiente y muestra la primera página.</li>
  </Guia>
  <div class="controles">
    <label><input type="checkbox" v-model="lazy" /> lazy</label>
  </div>
  <div class="caja">
    <TablaDemo :key="String(lazy)" nombre="debounce" :api="lazy ? api : null" :data="lazy ? null : datos" :config="config" />
  </div>
  <pre v-if="lazy" class="salida">{{ pedidos.join('\n') }}</pre>
</template>

<script setup>
import { computed, ref } from 'vue'
import Guia from '../Guia.vue'
import TablaDemo from '../TablaDemo.vue'
import { campos, filas, consultar } from '../datos.js'

const lazy = ref(false)
const todas = filas(20000)
const datos = { rows: todas.map((r) => ({ ...r })), fields_def: campos }
const pedidos = ref([])
const api = {
  list: async (params) => {
    pedidos.value.unshift(`${new Date().toLocaleTimeString()} list ${JSON.stringify(params)}`)
    return { status: true, data: { ...consultar(todas, params), fields_def: campos } }
  },
}
const config = computed(() => ({ lazy: lazy.value, infiniteScroll: false, showFilterRow: true, pageSize: 10, pageSizeOptions: [10, 25] }))
</script>
