<template>
  <Guia titulo="Fallos de carga, borrado y CSV">
    <li>"Carga falla" + Refrescar: mensaje sobre la tabla, "No se pudieron cargar los datos" (no "Sin registros") y evento <code>error</code> tipo <code>load</code>.</li>
    <li>Lazy infinito: cargá bien, activá "Cargar más falla" y scrolleá: <code>error</code> <code>load-more</code>. No reintenta solo, ni con excepción ni con <code>status: false</code>: desmarcá la opción, subí y volvé al final, y pide de nuevo la página y la acumula.</li>
    <li>"Borrado falla en ids pares": seleccioná varios y Borrar; se informa "No se pudieron borrar N de M" con los ids. "Confirmación rechaza" informa que no se pudo confirmar.</li>
    <li>"Filas sin id": no se borra ninguna y se emite <code>error</code> <code>delete</code>.</li>
    <li>"CSV falla" + botón CSV (lazy con <code>csvFetchAll</code>): aviso y <code>error</code> <code>csv</code>; no descarga. Sin el fallo descarga <code>datos.csv</code> con todas las filas.</li>
    <li>Los <code>console.error</code> de este escenario son esperados.</li>
  </Guia>
  <div class="controles">
    <label>Carga falla
      <select v-model="falla.carga"><option value="">no</option><option value="status">status: false</option><option value="excepcion">excepción</option></select>
    </label>
    <label><input type="checkbox" v-model="falla.mas" /> Cargar más falla</label>
    <label><input type="checkbox" v-model="falla.borrado" /> Borrado falla en ids pares</label>
    <label><input type="checkbox" v-model="falla.confirmacion" /> Confirmación rechaza</label>
    <label><input type="checkbox" v-model="falla.csv" /> CSV falla</label>
    <label><input type="checkbox" v-model="sinId" /> Filas sin id</label>
    <button type="button" @click="tabla.refresh()">Refrescar</button>
  </div>
  <div class="caja">
    <TablaDemo :key="String(sinId)" ref="tabla" nombre="errores" :api="api" :config="config" />
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import Guia from '../Guia.vue'
import TablaDemo from '../TablaDemo.vue'
import { campos, filas, consultar } from '../datos.js'
import { confirmar, espera } from '../registro.js'

const falla = reactive({ carga: '', mas: false, borrado: false, confirmacion: false, csv: false })
const sinId = ref(false)
const tabla = ref(null)
let base = filas(90)

const api = {
  list: async (params) => {
    await espera(300)
    // El pedido del CSV pide todas las filas de una vez.
    const esCsv = Number(params.pageSize) > 25
    if (esCsv && falla.csv) return { status: false, message: 'demo: CSV' }
    if (params.page > 1 && falla.mas) throw new Error('demo: cargar más')
    if (!esCsv && params.page === 1 && falla.carga) {
      if (falla.carga === 'excepcion') throw new Error('demo: carga')
      return { status: false, message: 'demo: carga' }
    }
    const res = consultar(base, params)
    const rows = res.rows.map(({ id, ...r }) => (sinId.value ? { ...r, codigo: id } : { id, ...r }))
    return { status: true, data: { rows, totalRecords: res.totalRecords, fields_def: campos } }
  },
  delete: async ({ id }) => {
    await espera(100)
    if (falla.borrado && id % 2 === 0) return { status: false, message: 'demo: borrado' }
    base = base.filter((r) => r.id !== id)
    return { status: true }
  },
}

const config = computed(() => ({
  lazy: true,
  selectionMode: 'multiple',
  pageSize: 25,
  pageSizeOptions: [25],
  csvFetchAll: true,
  crud: {
    confirmDelete: async (ids) => {
      if (falla.confirmacion) throw new Error('demo: confirmación')
      return confirmar(`¿Borrar los ids [${ids.join(', ')}]?`)
    },
  },
}))
</script>
