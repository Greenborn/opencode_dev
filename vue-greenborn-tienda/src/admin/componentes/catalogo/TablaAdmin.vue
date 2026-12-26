<script setup>
// Envoltorio de vue-table-editor para las tablas del panel de catálogo.
import { computed, ref } from 'vue'
import { BtnConfig, TableEditor } from '@greenborn/vue-table-editor'
import '@greenborn/vue-table-editor/style.css'
import { useAvisos } from '../../../core/avisos.js'

/**
 * `columnas`: `[{ field, headerName, texto?(fila) }]`. Con `filas` la tabla es local;
 * con `cargar` (`async ({ pagina, por_pagina }) => ({ items, total })`) pagina en el servidor.
 * `edicion`: `{ [field]: { inicial(fila), guardar(fila, texto) } }` para editar en línea.
 * Acciones y ediciones reciben la fila original.
 */
const props = defineProps({
  nombre: { type: String, required: true },
  columnas: { type: Array, required: true },
  filas: { type: Array, default: null },
  cargar: { type: Function, default: null },
  acciones: { type: Array, default: () => [] },
  edicion: { type: Object, default: null },
  clave: { type: String, default: 'id' },
  /** Permite marcar varias filas; emite `seleccion` con las filas originales. */
  seleccion: { type: Boolean, default: false },
})
const emit = defineEmits(['guardado', 'seleccion'])
const avisos = useAvisos()
const tabla = ref(null)
const version = ref(0)
const originales = new Map()

const definiciones = props.columnas.map(({ field, headerName }) => ({ field, headerName, sortable: false }))
const campos = props.edicion === null ? [] : Object.keys(props.edicion)

function preparar(filas) {
  return filas.map((original) => {
    const id = original[props.clave]
    originales.set(id, original)
    return {
      id,
      ...Object.fromEntries(props.columnas.map((c) => [c.field, c.texto ? c.texto(original) : original[c.field]])),
      __raw: Object.fromEntries(campos.map((c) => [c, props.edicion[c].inicial(original)])),
      original,
    }
  })
}

const datos = computed(() => (props.filas === null
  ? null
  : { rows: preparar(props.filas), fields_def: definiciones, version: version.value }))

const api = props.cargar === null ? null : {
  list: async ({ page, pageSize }) => {
    try {
      const { items, total } = await props.cargar({ pagina: page, por_pagina: pageSize })
      return { status: true, data: { rows: preparar(items), totalRecords: total, fields_def: definiciones } }
    } catch (error) {
      avisos.error(error, `no se pudo cargar ${props.nombre}`)
      return { status: false }
    }
  },
}

function recargar() {
  if (props.cargar === null) version.value += 1
  else tabla.value.refresh()
}

// TableEditor vuelve a llamar al guardado pendiente si la tabla se recarga antes de que
// termine; se agrupa para no guardar dos veces lo mismo.
const enCurso = new Map()
function guardarCelda(dato) {
  const clave = JSON.stringify([dato.id, dato.field, dato.value])
  if (!enCurso.has(clave)) enCurso.set(clave, guardar(dato).finally(() => enCurso.delete(clave)))
  return enCurso.get(clave)
}

async function guardar({ id, field, value }) {
  const original = originales.get(id)
  if (value === props.edicion[field].inicial(original)) {
    await Promise.resolve()
    recargar()
    return { status: true }
  }
  try {
    await props.edicion[field].guardar(original, value)
    emit('guardado')
    recargar()
    return { status: true }
  } catch (error) {
    if (error.name === 'ErrorFormulario') {
      console.warn(`[tienda] valor rechazado en ${field}:`, error)
      avisos.advertencia(error.message)
    } else avisos.error(error, `no se pudo guardar ${field}`)
    recargar()
    return { status: false }
  }
}

const config = {
  lazy: props.cargar !== null,
  infiniteScroll: false,
  hideToolbar: true,
  mobileListView: props.edicion === null,
  showPaginator: true,
  pageSize: 25,
  pageSizeOptions: [10, 25, 50, 100],
  ...(props.seleccion ? { selectionMode: 'multiple' } : {}),
  buttons: {
    rowActions: props.acciones.map((a) => new BtnConfig({ ...a, onClick: (fila) => a.onClick(fila.original) })),
  },
  ...(props.edicion === null ? {} : {
    inlineEditing: {
      campos: Object.fromEntries(campos.map((c) => [c, { type: 'text' }])),
      api: guardarCelda,
      debounce_ms: 0,
    },
  }),
}

defineExpose({ recargar })
</script>

<template>
  <!-- Los datos van en texto plano: `escapar-html` impide que se interpreten como HTML. -->
  <TableEditor ref="tabla" :id="`tienda-${nombre}`" :api="api" :data="datos" :config="config" escapar-html
    @row-selected="(filas) => seleccion && emit('seleccion', filas.map((f) => f.original))" />
</template>
