<template>
  <Guia titulo="Scroll infinito, AbortSignal y API lenta">
    <li>Lazy: al llegar al final se pide una sola página más; la lista crece de a 30 hasta 500.</li>
    <li>Con latencia 3000 ms, escribí en la búsqueda, ordená o Refrescar varias veces: los pedidos anteriores figuran <b>abortada</b> y solo se muestra la última respuesta, sin error en pantalla ni evento <code>error</code>.</li>
    <li>"Ignorar el signal": las respuestas viejas llegan ("respondida") pero la tabla las descarta.</li>
    <li>Cambiá de escenario con un pedido en vuelo: queda abortado (se ve al volver).</li>
    <li><code>loaded</code> se emite en cada carga desde cero, no al cargar más.</li>
    <li>Cliente: pinta por tandas de 30 sin pedidos; "marcar todo" abarca solo lo pintado.</li>
  </Guia>
  <div class="controles">
    <label><input type="checkbox" v-model="cliente" /> cliente (sin API)</label>
    <label>Latencia
      <select v-model.number="latencia"><option :value="100">100 ms</option><option :value="1000">1000 ms</option><option :value="3000">3000 ms</option></select>
    </label>
    <label><input type="checkbox" v-model="ignorar" /> Ignorar el signal</label>
    <button type="button" @click="tabla.refresh()">Refrescar</button>
  </div>
  <div class="caja">
    <TablaDemo :key="String(cliente)" ref="tabla" nombre="infinito" :api="cliente ? null : api" :data="cliente ? datos : null" :config="config" />
  </div>
  <pre class="salida">{{ pedidos.map((p) => `#${p.n} página ${p.page} "${p.search}" ${p.sort} -> ${p.estado}`).join('\n') || 'sin pedidos' }}</pre>
</template>

<script>
import { reactive } from 'vue'
// Fuera del componente: el registro sobrevive al cambiar de escenario.
const pedidos = reactive([])
</script>

<script setup>
import { computed, ref } from 'vue'
import Guia from '../Guia.vue'
import TablaDemo from '../TablaDemo.vue'
import { campos, filas, consultar } from '../datos.js'

const cliente = ref(false)
const latencia = ref(1000)
const ignorar = ref(false)
const tabla = ref(null)
const todas = filas(500)
const datos = { rows: todas.map((r) => ({ ...r })), fields_def: campos }

const api = {
  list: (params, signal) => new Promise((ok, mal) => {
    pedidos.unshift({ n: pedidos.length + 1, page: params.page, search: params.search, sort: params.sortField, estado: 'en vuelo' })
    const pedido = pedidos[0]
    const reloj = setTimeout(() => {
      pedido.estado = 'respondida'
      ok({ status: true, data: { ...consultar(todas, params), fields_def: campos } })
    }, latencia.value)
    if (ignorar.value) return
    signal?.addEventListener('abort', () => {
      clearTimeout(reloj)
      if (pedido.estado !== 'en vuelo') return
      pedido.estado = 'abortada'
      mal(new DOMException('demo: pedido abortado', 'AbortError'))
    })
  }),
}
const config = computed(() => ({ lazy: !cliente.value, infiniteScroll: true, pageSize: 30, selectionMode: 'multiple', showFilterRow: true }))
</script>
