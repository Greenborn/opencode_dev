<template>
  <Guia titulo="Redimensionado desde las celdas de datos">
    <li>Acercá el puntero al borde derecho de cualquier celda de datos: cursor de redimensionado y línea azul. Arrastrá: cambia la columna.</li>
    <li>Sin arrastrar, hacé clic o doble clic sobre ese borde: no selecciona la fila, no abre el editor ni pulsa el botón que hay debajo (contador sin cambios).</li>
    <li>Un clic en el centro de la celda sí selecciona.</li>
    <li>También desde el encabezado y la fila de filtros. El ancho mínimo es 100 px; "Remontar" conserva los anchos.</li>
  </Guia>
  <div class="controles">
    <button type="button" @click="generacion++">Remontar</button>
    <button type="button" @click="borrar">Borrar anchos guardados</button>
    <span>Clics en botones HTML de las celdas: <b>{{ clics }}</b></span>
  </div>
  <div class="caja" @click="contar">
    <TablaDemo :key="generacion" nombre="redimensión" id="demo-resize" :data="datos" :config="config" />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import Guia from '../Guia.vue'
import TablaDemo from '../TablaDemo.vue'
import { campos, filas } from '../datos.js'
import { createLocalStoragePrefsAdapter } from '../../core/preferenciasAdapter.js'

const generacion = ref(0)
const clics = ref(0)
const contar = (e) => { if (e.target.closest('.demo-boton-celda')) clics.value++ }
const nuevoStore = () => createLocalStoragePrefsAdapter('te_demo_resize')
const store = ref(nuevoStore())
function borrar() {
  localStorage.removeItem('te_demo_resize')
  store.value = nuevoStore()
  generacion.value++
}
const datos = { rows: filas(10), fields_def: [...campos.slice(0, 4), { field: 'boton', headerName: 'Botón al borde' }] }
datos.rows.forEach((r) => { r.boton = 'x' })
const config = {
  get preferencesStore() { return store.value },
  showFilterRow: true,
  columnasHtml: ['boton'],
  valueFormatters: { boton: () => '<button type="button" class="demo-boton-celda">Botón HTML ancho hasta el borde</button>' },
  inlineEditing: { campos: { nombre: {} } },
  defaultColumnWidths: { boton: '14rem' },
}
</script>
