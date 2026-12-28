<template>
  <Guia titulo="virtualScroll on/off con muchas filas">
    <li>Con <code>virtualScroll</code>, "filas en el DOM" es chico (~40) con cualquier cantidad; sin él es igual al total.</li>
    <li>Compará "tiempo de montaje" con 1000 y 20.000 filas (sin virtual, 20.000 puede tardar varios segundos y trabar la pestaña).</li>
    <li>Scrolleá rápido y saltá al final: sin huecos, rayado parejo, anchos estables.</li>
    <li>Abrí un editor, escribí, scrolleá lejos y volvé: conserva lo escrito. "Marcar todo" y CSV abarcan todas las filas.</li>
    <li>Con "En vivo", el scroll no se mueve.</li>
    <li>"Sin altura acotada": se dibujan todas las filas y hay un aviso por consola (<code>virtualScroll sin efecto</code>).</li>
    <li>"HTML alto": con virtual el contenido se recorta al alto fijo.</li>
  </Guia>
  <div class="controles">
    <label>Filas
      <select v-model.number="cantidad"><option :value="25">25</option><option :value="200">200</option><option :value="1000">1000</option><option :value="20000">20000</option></select>
    </label>
    <label><input type="checkbox" v-model="virtual" /> virtualScroll</label>
    <label><input type="checkbox" v-model="sinAltura" /> Sin altura acotada</label>
    <label><input type="checkbox" v-model="alto" /> HTML alto</label>
    <label><input type="checkbox" v-model="vivo" /> En vivo (3 s)</label>
    <span>Filas en el DOM: <b class="dom-filas">{{ enDom }}</b> · montaje: <b>{{ ms }}</b></span>
  </div>
  <div ref="caja" :class="sinAltura ? '' : 'caja'">
    <TablaDemo :key="`${cantidad}-${virtual}-${sinAltura}-${alto}`" nombre="virtual" :data="datos" :config="config" />
  </div>
</template>

<script setup>
import { computed, nextTick, onUnmounted, ref, shallowRef, watch } from 'vue'
import Guia from '../Guia.vue'
import TablaDemo from '../TablaDemo.vue'
import { campos, filas } from '../datos.js'

const cantidad = ref(1000)
const virtual = ref(true)
const sinAltura = ref(false)
const alto = ref(false)
const vivo = ref(false)
const enDom = ref(0)
const ms = ref('-')
const caja = ref(null)
const generar = () => ({ rows: filas(cantidad.value), fields_def: campos })
const datos = shallowRef(generar())

let inicio = performance.now()
async function medir() {
  await nextTick()
  requestAnimationFrame(() => setTimeout(() => (ms.value = `${Math.round(performance.now() - inicio)} ms`)))
}
watch([cantidad, virtual, sinAltura, alto], () => {
  inicio = performance.now()
  ms.value = '...'
  datos.value = generar()
  medir()
}, { flush: 'sync' })
medir()

const contador = setInterval(() => (enDom.value = caja.value?.querySelectorAll('tbody tr.te-tr').length ?? 0), 300)
const reloj = setInterval(() => {
  if (!vivo.value) return
  datos.value = { fields_def: campos, rows: datos.value.rows.map((r) => ({ ...r, stock: (r.stock + 1) % 300 })) }
}, 3000)
onUnmounted(() => { clearInterval(contador); clearInterval(reloj) })

const config = computed(() => ({
  virtualScroll: virtual.value,
  trackBy: 'id',
  selectionMode: 'multiple',
  infiniteScroll: false,
  showPaginator: false,
  pageSize: cantidad.value,
  columnasHtml: alto.value ? ['ciudad'] : [],
  valueFormatters: alto.value ? { ciudad: (r) => (r.id % 3 ? r.ciudad : 'línea 1<br>línea 2<br>línea 3') } : {},
  inlineEditing: { campos: { nombre: {}, stock: { type: 'integer' } } },
}))
</script>
