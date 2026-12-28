<template>
  <Guia titulo="General: lazy con CRUD, cliente con grupos y modo toolbar">
    <li>1: paginación infinita server-side, filtros, orden, CRUD y acciones por fila.</li>
    <li>2: data directa, edición inline (number e integer) y grupos de columnas.</li>
    <li>3: estilos por fila/celda, acciones en la toolbar, permisos y edición currency.</li>
  </Guia>
  <h4>1) Server-side (lazy) con API simulada</h4>
  <div class="caja">
    <TablaDemo ref="tableLazy" nombre="lazy" id="demo-lazy" :api="apiLazy" :config="configLazy" @rowSelected="(r) => (selectedLazy = r)" />
  </div>
  <h4>2) Client-side con data directa, edición inline y grupos</h4>
  <div class="caja">
    <TablaDemo nombre="grupos" id="demo-client" :data="clientData" :config="configClient" />
  </div>
  <h4>3) Paridad frontend</h4>
  <div class="caja">
    <TablaDemo nombre="paridad" id="demo-parity" :data="clientData" :config="configParity" :permisos="permisos" />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import Guia from '../Guia.vue'
import TablaDemo from '../TablaDemo.vue'
import { crearApiClientes, clientesData, clientesFields } from '../api.js'
import { createLocalStoragePrefsAdapter } from '../../core/preferenciasAdapter.js'
import { avisar, confirmar, registrar } from '../registro.js'

const apiLazy = crearApiClientes()
const tableLazy = ref(null)
const selectedLazy = ref(null)
const clientData = { rows: clientesData.slice(0, 40).map((r) => ({ ...r })), fields_def: clientesFields }

const crud = {
  openModal: (p) => avisar(`[openModal] ${p.action}: ${p.title}`),
  confirmDelete: (ids) => confirmar(`¿Eliminar ${ids.length} registro(s)?`),
}
const ver = { key: 'ver', icon: 'eye', severity: 'info', label: 'Ver', onClick: (r) => avisar('Ver ' + r.nombre) }

const configLazy = {
  lazy: true,
  selectionMode: 'single',
  elementName: { singular: 'Cliente', gender: 'M' },
  showFilterRow: true,
  crud,
  buttons: {
    toolbar: [{ ...ver, isDisabled: () => !selectedLazy.value, onClick: () => avisar('Ver ' + (selectedLazy.value?.nombre ?? '')) }],
    rowActions: [
      ver,
      { key: 'eliminar', icon: 'trash', severity: 'danger', label: 'Borrar',
        onClick: async (r) => {
          if (!await confirmar(`¿Eliminar a ${r.nombre}?`)) return
          await apiLazy.delete({ id: r.id })
          tableLazy.value.refresh()
        } },
    ],
  },
}

const guardar = (origen) => async ({ id, field, value }) => {
  registrar(origen, 'guardado inline', `id=${id} ${field}=${value}`)
  return { status: true }
}

const configClient = {
  selectionMode: 'multiple',
  showFilterRow: true,
  columnGroups: [
    { headerName: 'Datos', fields: ['nombre', 'precio', 'stock'] },
    { headerName: 'Estado', fields: ['estado', 'activo'] },
  ],
  inlineEditing: {
    campos: { precio: { type: 'number', min: 0 }, stock: { type: 'integer', min: 0 } },
    api: guardar('grupos'),
    debounce_ms: 800,
  },
  preferencesStore: createLocalStoragePrefsAdapter('te_demo_client'),
}

const permisos = { create: 'clientes:crear', edit: 'clientes:editar', delete: 'clientes:eliminar' }
const configParity = {
  selectionMode: 'single',
  rowActionsMode: 'toolbar',
  showFilterRow: true,
  extraFields: { list: [{ field: 'precio_c', headerName: 'Precio (€)', type: 'number', form_type: 'currency' }] },
  inlineEditing: {
    campos: { precio: { type: 'currency', min: 0 }, stock: { type: 'integer', min: 0 } },
    api: guardar('paridad'),
    debounce_ms: 600,
  },
  styling: {
    rowClassFn: (row) => (row.stock < 10 ? 'te-row-low-stock' : ''),
    fieldStyleFns: { precio: (v) => (v > 800 ? 'color:#b91c1c;font-weight:700' : '') },
  },
  permissionsCheck: () => true,
  crud,
  buttons: { rowActions: [ver] },
  preferencesStore: createLocalStoragePrefsAdapter('te_demo_parity'),
}
</script>
