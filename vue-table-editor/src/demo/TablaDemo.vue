<template>
  <TableEditor ref="tabla" v-bind="$attrs"
    @loaded="(v) => registrar(nombre, 'loaded', String(v))"
    @rowSelected="(v) => registrar(nombre, 'rowSelected', resumen(v))"
    @rowDoubleClick="(v) => registrar(nombre, 'rowDoubleClick', resumen(v))"
    @error="(e) => registrar(nombre, 'error', `${e.type}: ${e.message}${e.ids?.length ? ' ids=' + e.ids.join(',') : ''}`)"
    @inlineEditRejected="(e) => registrar(nombre, 'inlineEditRejected', `${e.field} &quot;${e.text}&quot;: ${e.reason}`)"
    @createRequest="(p) => registrar(nombre, 'createRequest', p.title)"
    @editRequest="(p) => registrar(nombre, 'editRequest', resumen(p.selectedRows))"
    @deleteRequest="(p) => registrar(nombre, 'deleteRequest', 'ids=' + p.ids.join(','))" />
</template>

<script setup>
import { ref } from 'vue'
import TableEditor from '../components/TableEditor.vue'
import { registrar, resumen } from './registro.js'

defineOptions({ inheritAttrs: false })
defineProps({ nombre: { type: String, default: 'tabla' } })

const tabla = ref(null)
defineExpose({
  refresh: () => tabla.value.refresh(),
  loadData: (d) => tabla.value.loadData(d),
  applyConfig: () => tabla.value.applyConfig(),
})
</script>
