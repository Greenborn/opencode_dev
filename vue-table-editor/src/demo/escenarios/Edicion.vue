<template>
  <Guia titulo="Edición inline: números, rechazos, filas sin id y actualización en vivo">
    <li>Doble clic o lápiz. En <b>Number</b> escribí <code>10,5</code>, <code>1.234,56</code>, <code>10.5</code> (decimal) y <code>1.234</code> (miles): mirá "Guardados" (llega el número, no el texto).</li>
    <li><b>Integer</b>: <code>1.234</code> vale 1234; <code>10,5</code> se rechaza. <b>Currency</b>: <code>$ 1.234,50</code> y <code>100.-</code> valen; <code>10.555</code> vale 10555 (miles).</li>
    <li>Rechazos (<code>abc</code>, <code>12abc</code>, negativos porque <code>min: 0</code>): aviso en la tabla, evento <code>inlineEditRejected</code> y la celda no cambia.</li>
    <li>Fila 2 (strings de la API): al abrir, Number muestra <code>12,500</code>, Integer <code>5</code> y Currency <code>$ 1.234,50</code>. Fila 3: Integer <code>5.000</code> son miles. Abrir y salir sin cambios no guarda.</li>
    <li>Filas "sin id": sin <code>trackBy</code> el valor no se aplica y avisa; con <code>trackBy: 'codigo'</code> se guarda con <code>id = codigo</code>.</li>
    <li>Con "Actualización en vivo", abrí un editor, escribí y esperá: el editor queda abierto con lo escrito (sube "Latidos"). Las filas sin clave (sin id y sin trackBy) descartan la edición. "Quitar la fila 1 en 4 s" con su editor abierto lo cierra.</li>
    <li>"Guardado falla": la celda muestra el valor nuevo y a los ~800 ms vuelve al anterior.</li>
    <li>Esc cierra sin modificar.</li>
  </Guia>
  <div class="controles">
    <label><input type="checkbox" v-model="conTrackBy" /> trackBy: 'codigo'</label>
    <label><input type="checkbox" v-model="vivo" /> Actualización en vivo (cada 3 s)</label>
    <label>Guardado falla
      <select v-model="falla"><option value="">no</option><option value="status">status: false</option><option value="excepcion">excepción</option></select>
    </label>
    <button type="button" @click="quitarLuego">Quitar la fila 1 en 4 s</button>
    <button type="button" @click="reiniciar">Restaurar datos</button>
  </div>
  <div class="caja">
    <TablaDemo :key="`${conTrackBy}-${generacion}`" nombre="edición" :data="datos" :config="config" />
  </div>
  <h4>Guardados (payload que recibe <code>inlineEditing.api</code>)</h4>
  <pre class="salida">{{ guardados.join('\n') || 'sin guardados' }}</pre>
</template>

<script setup>
import { computed, onUnmounted, ref, shallowRef } from 'vue'
import Guia from '../Guia.vue'
import TablaDemo from '../TablaDemo.vue'
import { espera } from '../registro.js'

const fields_def = [
  { field: 'codigo', headerName: 'Código' },
  { field: 'id', headerName: 'id' },
  { field: 'nombre', headerName: 'Texto' },
  { field: 'num', headerName: 'Number' },
  { field: 'ent', headerName: 'Integer' },
  { field: 'mon', headerName: 'Currency' },
  { field: 'latidos', headerName: 'Latidos' },
]
const inicial = () => [
  { id: 1, codigo: 'A1', nombre: 'Números', num: 1234.5, ent: 10, mon: 1500, latidos: 0 },
  { id: 2, codigo: 'A2', nombre: 'Strings de la API', num: '12.500', ent: '5.00', mon: '$ 1.234,50', latidos: 0 },
  { id: 3, codigo: 'A3', nombre: 'Miles como texto', num: '10.5', ent: '5.000', mon: '12.500', latidos: 0 },
  { codigo: 'B4', nombre: 'Fila sin id', num: 4, ent: 4, mon: 4, latidos: 0 },
  { codigo: 'B5', nombre: 'Otra sin id', num: 5, ent: 5, mon: 5, latidos: 0 },
]

let base = inicial()
const copia = () => ({ fields_def, rows: base.map((r) => ({ ...r })) })
const datos = shallowRef(copia())
const conTrackBy = ref(false)
const vivo = ref(false)
const falla = ref('')
const guardados = ref([])
const generacion = ref(0)

const reloj = setInterval(() => {
  if (!vivo.value) return
  base = base.map((r) => ({ ...r, latidos: r.latidos + 1 }))
  datos.value = copia()
}, 3000)
let quitar = null
onUnmounted(() => { clearInterval(reloj); clearTimeout(quitar) })

function quitarLuego() {
  clearTimeout(quitar)
  quitar = setTimeout(() => { base = base.filter((r) => r.codigo !== 'A1'); datos.value = copia() }, 4000)
}
function reiniciar() {
  base = inicial()
  datos.value = copia()
  guardados.value = []
  generacion.value++
}

const moneda = (v) => '$ ' + Number(v).toLocaleString('es-AR', { minimumFractionDigits: 2 })

const config = computed(() => ({
  trackBy: conTrackBy.value ? 'codigo' : undefined,
  selectionMode: 'single',
  inlineEditing: {
    campos: {
      nombre: {},
      num: { type: 'number', min: 0 },
      ent: { type: 'integer', min: 0 },
      mon: { type: 'currency', min: 0, format: moneda },
    },
    debounce_ms: 800,
    api: async ({ id, field, value }) => {
      await espera(100)
      const texto = `${new Date().toLocaleTimeString()} ${JSON.stringify({ id, field, value })}`
      if (falla.value) {
        guardados.value.unshift(`${texto} -> FALLA (${falla.value})`)
        if (falla.value === 'excepcion') throw new Error('demo: guardado rechazado')
        return { status: false }
      }
      guardados.value.unshift(texto)
      base = base.map((r) => ((r.id ?? r.codigo) === id ? { ...r, [field]: value } : r))
      return { status: true }
    },
  },
}))
</script>
