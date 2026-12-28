<template>
  <Guia titulo="Toolbar: isVisible, isDisabled, permisos y redibujado de filas">
    <li>Desmarcá "Soy admin": desaparecen "Solo admin (isVisible)" y "Con permissions" de la toolbar, y la acción de fila "Admin". Al marcarlo vuelven.</li>
    <li>"Según selección" solo aparece con una fila seleccionada; "Etiqueta dinámica" cambia su texto.</li>
    <li>"Acciones en la toolbar": las acciones de fila pasan arriba y se habilitan al seleccionar.</li>
    <li>Reactividad: la columna <b>Reactiva</b> lee un <code>ref</code> y cambia en todas las filas al instante. La <b>No reactiva</b> lee una variable <code>let</code>: "Sumar a la no reactiva" no cambia nada; seleccionar una fila actualiza solo esa (esperado desde 2.1.0). <code>applyConfig()</code> actualiza todas. (Sumar a la reactiva redibuja las filas y también muestra el valor nuevo del <code>let</code>.)</li>
  </Guia>
  <div class="controles">
    <label><input type="checkbox" v-model="admin" /> Soy admin</label>
    <label><input type="checkbox" v-model="enToolbar" /> Acciones en la toolbar</label>
    <button type="button" @click="reactivo++">Sumar a la reactiva ({{ reactivo }})</button>
    <button type="button" @click="sumarPlano">Sumar a la no reactiva</button>
    <button type="button" @click="tabla.applyConfig()">applyConfig()</button>
  </div>
  <div class="caja">
    <TablaDemo :key="String(enToolbar)" ref="tabla" nombre="botones" :data="datos" :config="config" @rowSelected="(v) => (fila = v)" />
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import Guia from '../Guia.vue'
import TablaDemo from '../TablaDemo.vue'
import { campos, filas } from '../datos.js'
import { avisar } from '../registro.js'

const admin = ref(true)
const enToolbar = ref(false)
const fila = ref(null)
const tabla = ref(null)
const reactivo = ref(0)
let plano = 0
const sumarPlano = () => { plano++ }

const datos = {
  rows: filas(8),
  fields_def: [...campos.slice(0, 4), { field: 'reactiva', headerName: 'Reactiva' }, { field: 'plana', headerName: 'No reactiva' }],
}
datos.rows.forEach((r) => { r.reactiva = 'r'; r.plana = 'p' })

const botones = {
  toolbar: [
    { key: 'admin', icon: 'gear', label: 'Solo admin (isVisible)', isVisible: () => admin.value, onClick: () => avisar('Acción de administrador') },
    { key: 'perm', icon: 'gear', severity: 'warning', label: 'Con permissions', permissions: 'admin', onClick: () => avisar('Con permiso') },
    { key: 'sel', icon: 'eye', severity: 'info', label: 'Según selección', isVisible: () => !!fila.value, onClick: () => avisar(fila.value.nombre) },
    { key: 'din', severity: 'secondary', getLabel: () => `Etiqueta dinámica: ${fila.value ? '#' + fila.value.id : 'nada'}`, isDisabled: () => !fila.value },
  ],
  rowActions: [
    { key: 'ver', icon: 'eye', severity: 'info', label: 'Ver', onClick: (r) => avisar('Ver ' + [r].flat().map((x) => x.nombre).join(', ')) },
    { key: 'adm', icon: 'gear', severity: 'danger', label: 'Admin', isVisible: () => admin.value, onClick: () => avisar('Admin') },
  ],
}

const config = computed(() => ({
  rowActionsMode: enToolbar.value ? 'toolbar' : 'column',
  permissionsCheck: () => admin.value,
  valueFormatters: {
    reactiva: () => `ref = ${reactivo.value}`,
    plana: () => `let = ${plano}`,
  },
  buttons: botones,
}))
</script>
