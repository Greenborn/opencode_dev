<script setup>
// Único punto de la cuenta que usa vue-table-editor.
import { computed, ref } from 'vue'
import { BtnConfig, TableEditor } from '@greenborn/vue-table-editor'
import '@greenborn/vue-table-editor/style.css'

/**
 * `columnas`: `[{ field, headerName }]`. Con `filas` la tabla es local; con `cargar`
 * (`async ({ pagina, por_pagina }) => ({ filas, total })`) pagina en el servidor.
 * Las acciones reciben la fila original.
 */
const props = defineProps({
  columnas: { type: Array, required: true },
  filas: { type: Array, default: null },
  cargar: { type: Function, default: null },
  acciones: { type: Array, default: () => [] },
})
const emit = defineEmits(['error'])
const tabla = ref(null)

const definiciones = props.columnas.map((c) => ({ ...c, sortable: false }))
const preparar = (filas) => filas.map((original) => ({
  ...Object.fromEntries(props.columnas.map((c) => [c.field, original[c.field]])),
  original,
}))

const datos = computed(() => (props.filas === null ? null : { rows: preparar(props.filas), fields_def: definiciones }))

const api = props.cargar === null ? null : {
  list: async ({ page, pageSize }) => {
    try {
      const { filas, total } = await props.cargar({ pagina: page, por_pagina: pageSize })
      return { status: true, data: { rows: preparar(filas), totalRecords: total, fields_def: definiciones } }
    } catch (error) {
      console.error('[tienda] no se pudo cargar el listado:', error)
      emit('error', error)
      return { status: false }
    }
  },
}

const config = {
  lazy: props.cargar !== null,
  infiniteScroll: false,
  hideToolbar: true,
  mobileListView: true,
  showPaginator: props.cargar !== null,
  pageSize: props.cargar !== null ? 10 : 500,
  pageSizeOptions: [10, 25, 50],
  buttons: {
    rowActions: props.acciones.map((a) => new BtnConfig({ ...a, onClick: (fila) => a.onClick(fila.original) })),
  },
}

defineExpose({ recargar: () => tabla.value.refresh() })
</script>

<template>
  <!-- Los datos van sin escapar: TableEditor los muestra como texto. -->
  <TableEditor ref="tabla" :api="api" :data="datos" :config="config" escapar-html />
</template>
