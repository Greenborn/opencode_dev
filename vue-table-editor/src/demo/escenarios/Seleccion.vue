<template>
  <Guia titulo="Selección con paginado, filtro, orden y lazy">
    <li>Seleccioná filas y cambiá de página, filtrá u ordená: las que dejan de verse se quitan y aparece <code>rowSelected</code> con lo que queda (vacío = <code>[]</code> o nada). Al volver, no reaparecen marcadas.</li>
    <li>Filtrá dejando la fila seleccionada a la vista: sigue marcada y no se emite nada nuevo (tampoco en lazy, aunque las filas sean objetos nuevos).</li>
    <li>"Borrar" y "Editar" solo actúan sobre filas visibles: el aviso lista exactamente esos ids.</li>
    <li>Modo cliente: "Recargar datos" con los mismos datos no emite <code>rowSelected</code>; con "cambiar la seleccionada y recargar" sí (con el objeto nuevo). Cada carga emite <code>loaded</code>.</li>
    <li>Lazy: <code>loadData()</code>/refrescar limpian la selección (emiten vacío). Para ver la conciliación, usá "Cambiar la seleccionada" y después ordená por Nombre: llega <code>rowSelected</code> con el objeto nuevo.</li>
  </Guia>
  <div class="controles">
    <label><input type="checkbox" v-model="lazy" /> lazy (API simulada, 300 ms)</label>
    <label>Selección
      <select v-model="modo"><option value="single">single</option><option value="multiple">multiple</option></select>
    </label>
    <button type="button" @click="recargar">Recargar datos</button>
    <button type="button" @click="cambiarYRecargar">{{ lazy ? 'Cambiar la seleccionada' : 'Cambiar la seleccionada y recargar' }}</button>
    <button type="button" @click="tabla.applyConfig()">applyConfig()</button>
  </div>
  <div class="caja">
    <TablaDemo :key="`${lazy}-${modo}`" ref="tabla" nombre="selección" :api="api" :data="lazy ? null : datos" :config="config" @rowSelected="(v) => (seleccion = [v].flat().filter(Boolean))" />
  </div>
</template>

<script setup>
import { computed, ref, shallowRef } from 'vue'
import Guia from '../Guia.vue'
import TablaDemo from '../TablaDemo.vue'
import { campos, filas, consultar } from '../datos.js'
import { avisar, confirmar, espera } from '../registro.js'

const lazy = ref(false)
const modo = ref('multiple')
const tabla = ref(null)
const seleccion = ref([])
let base = filas(63)
const copia = () => ({ rows: base.map((r) => ({ ...r })), fields_def: campos })
const datos = shallowRef(copia())

const recargar = () => (lazy.value ? tabla.value.loadData() : (datos.value = copia()))
function cambiarYRecargar() {
  const ids = new Set(seleccion.value.map((r) => r.id))
  base = base.map((r) => (ids.has(r.id) ? { ...r, stock: r.stock + 1 } : r))
  if (!lazy.value) datos.value = copia()
}

const crudApi = {
  create: async () => ({ status: true }),
  edit: async () => ({ status: true }),
  delete: async ({ id }) => {
    base = base.filter((r) => r.id !== id)
    if (!lazy.value) datos.value = copia()
    return { status: true }
  },
}
const apiLazy = {
  ...crudApi,
  list: async (params) => {
    await espera(300)
    return { status: true, data: { ...consultar(base.map((r) => ({ ...r })), params), fields_def: campos } }
  },
}
const api = computed(() => (lazy.value ? apiLazy : crudApi))

const config = computed(() => ({
  lazy: lazy.value,
  infiniteScroll: false,
  selectionMode: modo.value,
  pageSize: 10,
  pageSizeOptions: [10, 25, 100],
  showFilterRow: true,
  elementName: { singular: 'Cliente', gender: 'M' },
  crud: {
    openModal: (p) => avisar(`${p.action}: ids [${p.selectedRows.filter(Boolean).map((r) => r.id).join(', ')}]`),
    confirmDelete: (ids) => confirmar(`¿Borrar los ids [${ids.join(', ')}]?`),
  },
}))
</script>
