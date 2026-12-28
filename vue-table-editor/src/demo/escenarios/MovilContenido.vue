<template>
  <TablaDemo nombre="móvil" :data="datos" :config="config" />
</template>

<script setup>
import TablaDemo from '../TablaDemo.vue'
import { campos, filas } from '../datos.js'
import { avisar } from '../registro.js'

const datos = { rows: filas(14), fields_def: [campos[1], ...campos.filter((c) => c.field !== 'nombre')] }
const config = {
  mobileListView: true,
  selectionMode: 'multiple',
  showFilterRow: true,
  pageSize: 10,
  pageSizeOptions: [10, 25],
  buttons: { rowActions: [{ key: 'ver', icon: 'eye', severity: 'info', label: 'Ver', onClick: (r) => avisar('Ver ' + r.nombre) }] },
}
</script>
