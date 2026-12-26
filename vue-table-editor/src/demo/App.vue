<template>
  <div class="demo">
    <div v-if="aviso" class="demo-aviso" role="status">
      <span>{{ aviso.texto }}</span>
      <template v-if="aviso.resolver">
        <button type="button" @click="cerrarAviso(true)">Confirmar</button>
        <button type="button" @click="cerrarAviso(false)">Cancelar</button>
      </template>
      <button v-else type="button" @click="cerrarAviso(false)">Cerrar</button>
    </div>

    <h1>vue-table-editor</h1>
    <p class="demo-sub">
      Tabla genérica autocontenida para Vue 3: redimensionable, reordenable, preferencias de
      columnas, lazy loading server-side, edición inline, CSV, paginación e infinite scroll.
    </p>

    <h4>1) Server-side (lazy) con API simulada</h4>
    <div style="height: 420px" class="demo-block">
      <TableEditor
        ref="tableLazy"
        id="demo-lazy"
        :api="apiLazy"
        :config="configLazy"
        @rowSelected="onSelectedLazy"
        @rowDoubleClick="onDblLazy"
      />
    </div>

    <h4 class="demo-h4">2) Client-side con data directa, edición inline y grupos</h4>
    <div style="height: 420px">
      <TableEditor
        ref="tableClient"
        id="demo-client"
        :data="clientData"
        :config="configClient"
        @rowSelected="onSelectedClient"
      />
    </div>

    <h4 class="demo-h4">3) Paridad frontend: styling, acciones en toolbar, permisos y edición inline currency</h4>
    <div style="height: 420px">
      <TableEditor
        id="demo-parity"
        :data="clientData"
        :config="configParity"
        :permisos="permisos"
        @rowSelected="onSelectedClient"
        @createRequest="onCreateRequest"
        @editRequest="onEditRequest"
        @deleteRequest="onDeleteRequest"
      />
    </div>
  </div>
</template>

<script>
import { ref } from 'vue'
import TableEditor from '../components/TableEditor.vue'
import { crearApiClientes, clientesData, clientesFields } from './api.js'
import { createLocalStoragePrefsAdapter } from '../core/preferenciasAdapter.js'

export default {
  name: 'App',
  components: { TableEditor },
  setup() {
    const apiLazy = crearApiClientes()
    const tableLazy = ref(null)
    const tableClient = ref(null)

    // Aviso en la propia página (reemplaza a los diálogos nativos del navegador).
    const aviso = ref(null)
    function cerrarAviso(ok) {
      const resolver = aviso.value?.resolver
      aviso.value = null
      resolver?.(ok)
    }
    function avisar(texto) {
      cerrarAviso(false)
      aviso.value = { texto }
    }
    function confirmar(texto) {
      cerrarAviso(false)
      return new Promise((resolver) => { aviso.value = { texto, resolver } })
    }

    const clientData = ref({ rows: clientesData.slice(0, 40), fields_def: clientesFields })

    const configLazy = {
      lazy: true,
      selectionMode: 'single',
      elementName: { singular: 'Cliente', gender: 'M' },
      showFilterRow: true,
      // Crear, editar y borrar ya son botones integrados (apiLazy los implementa).
      crud: {
        openModal: (payload) => avisar(`[openModal] ${payload.action}: ${payload.title}`),
        confirmDelete: (ids) => confirmar('¿Eliminar ' + ids.length + ' registro(s)?'),
      },
      buttons: {
        toolbar: [
          { key: 'ver', icon: 'eye', severity: 'info', label: 'Ver',
            isDisabled: () => !selectedLazy.value, onClick: () => avisar('Ver ' + (selectedLazy.value?.nombre || '')) },
        ],
        rowActions: [
          { key: 'ver', icon: 'eye', severity: 'info', label: 'Ver',
            onClick: (r) => avisar('Ver ' + r.nombre) },
          { key: 'eliminar', icon: 'trash', severity: 'danger', label: 'Borrar',
            onClick: async (r) => {
              if (!await confirmar('¿Eliminar a ' + r.nombre + '?')) return
              await apiLazy.delete({ id: r.id })
              tableLazy.value?.refresh()
            } },
        ],
      },
    }

    const configClient = {
      lazy: false,
      selectionMode: 'multiple',
      showPaginator: true,
      showFilterRow: true,
      columnGroups: [
        { headerName: 'Datos', fields: ['nombre', 'precio', 'stock'] },
        { headerName: 'Estado', fields: ['estado', 'activo'] },
      ],
      inlineEditing: {
        campos: {
          precio: { type: 'number', min: 0 },
          stock: { type: 'integer', min: 0 },
        },
        api: async ({ id, field, value }) => {
          console.log('[inline save]', id, field, value)
          return { status: true }
        },
        debounce_ms: 800,
        onSave: () => console.log('Guardado inline'),
      },
      preferencesStore: createLocalStoragePrefsAdapter('te_demo_client'),
    }

    const selectedLazy = ref(null)
    const selectedClient = ref(null)

    const permisos = { create: 'clientes:crear', edit: 'clientes:editar', delete: 'clientes:eliminar' }

    const configParity = {
      selectionMode: 'single',
      rowActionsMode: 'toolbar',
      showFilterRow: true,
      extraFields: {
        list: [{ field: 'precio_c', headerName: 'Precio (€)', type: 'number', form_type: 'currency' }],
      },
      inlineEditing: {
        campos: {
          precio: { type: 'currency', min: 0 },
          stock: { type: 'integer', min: 0 },
        },
        api: async ({ id, field, value }) => {
          console.log('[inline save parity]', id, field, value)
          return { status: true }
        },
        debounce_ms: 600,
        onSave: () => console.log('Guardado inline parity'),
      },
      styling: {
        rowClassFn: (row) => (row.stock < 10 ? 'te-row-low-stock' : ''),
        fieldStyleFns: {
          precio: (v) => (v > 1000 ? 'color:#b91c1c;font-weight:700' : ''),
        },
      },
      permissionsCheck: (permiso) => {
        console.log('[permisos] check:', permiso)
        return true
      },
      crud: {
        openModal: (payload) => avisar(`[openModal] ${payload.action}: ${payload.title}`),
        confirmDelete: (ids) => confirmar('¿Eliminar ' + ids.length + ' registro(s)?'),
      },
      buttons: {
        rowActions: [
          { key: 'ver', icon: 'eye', severity: 'info', label: 'Ver',
            onClick: (r) => avisar('Ver ' + r.nombre) },
        ],
      },
      preferencesStore: createLocalStoragePrefsAdapter('te_demo_parity'),
    }

    function onSelectedLazy(row) { selectedLazy.value = row }
    function onDblLazy(row) { avisar('Doble click: ' + row.nombre) }
    function onSelectedClient(rows) { selectedClient.value = rows }
    function onCreateRequest(payload) { avisar('[createRequest] ' + payload.title) }
    function onEditRequest(payload) { avisar('[editRequest] ' + payload.title) }
    function onDeleteRequest(payload) { avisar('[deleteRequest] ids=' + payload.ids.join(',')) }

    return {
      aviso, cerrarAviso,
      apiLazy, tableLazy, tableClient, clientData,
      configLazy, configClient, configParity, permisos,
      selectedLazy, onSelectedLazy, onDblLazy, onSelectedClient,
      onCreateRequest, onEditRequest, onDeleteRequest,
    }
  },
}
</script>

<style>
body { margin: 0; background: #f4f6f8; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #1a202c; }
.demo { max-width: 1100px; margin: 0 auto; padding: 2rem 1.5rem; }
.demo h1 { margin: 0 0 0.5rem; font-size: 1.6rem; }
.demo h4 { margin: 0 0 1rem; }
.demo-h4 { margin-top: 2.5rem; }
.demo-block { margin-bottom: 2rem; }
.demo-aviso { position: fixed; top: 1rem; left: 50%; transform: translateX(-50%); z-index: 10000; display: flex; gap: 0.75rem; align-items: center; padding: 0.75rem 1rem; background: #fff; border: 1px solid #cbd5e0; border-radius: 6px; box-shadow: 0 4px 16px rgba(0,0,0,0.15); }
.demo-sub { color: #6c757d; margin: 0 0 2rem; }
</style>
