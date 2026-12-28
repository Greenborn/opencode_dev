<template>
  <TableEditor
    id="flujos-historial"
    escapar-html
    :api="tablaApi"
    :config="configTabla"
    :permisos="{ ver: true, crear: false, editar: false, eliminar: false }"
    @rowDoubleClick="verDetalle"
  />
</template>

<script setup>
import { TableEditor } from '@greenborn/vue-table-editor';
import { useModal } from '@greenborn/vue-greenborn-modal-manager';
import EjecucionDetalle from './EjecucionDetalle.vue';
import { TEXTO_ESTADO_EJECUCION } from '../textos.js';

// Historial de ejecuciones (requiere flujos.historial). Doble clic abre el detalle con pasos y salidas.
const props = defineProps({
  cliente: { type: Object, required: true },
});

const { mostrar_modal } = useModal();

const CAMPOS = [
  { field: 'id', headerName: 'N°', type: 'number', sortable: false },
  { field: 'flujo_nombre', headerName: 'Flujo', sortable: false },
  { field: 'estado', headerName: 'Estado', sortable: false },
  { field: 'disparo', headerName: 'Disparo', sortable: false },
  { field: 'total_pasos', headerName: 'Pasos', type: 'number', sortable: false },
  { field: 'iniciado_en', headerName: 'Iniciado', sortable: false },
  { field: 'terminado_en', headerName: 'Terminado', sortable: false },
];

const tablaApi = {
  list: async (params) => {
    const respuesta = await props.cliente.historialGlobal({
      page: params.page,
      pageSize: params.pageSize,
      search: params.search,
    });
    return {
      status: true,
      data: { rows: respuesta.data, totalRecords: respuesta.total, fields_def: CAMPOS },
    };
  },
};

const configTabla = {
  lazy: true,
  infiniteScroll: false,
  selectionMode: 'single',
  elementName: { singular: 'Ejecución', gender: 'F' },
  buttons: { toolbar: [], rowActions: [] },
  // Devuelven texto: TableEditor lo muestra escapado (prop escapar-html).
  valueFormatters: {
    estado: (fila) => TEXTO_ESTADO_EJECUCION[fila.estado] ?? fila.estado,
    iniciado_en: (fila) => (fila.iniciado_en ? new Date(fila.iniciado_en).toLocaleString('es-AR') : '-'),
    terminado_en: (fila) => (fila.terminado_en ? new Date(fila.terminado_en).toLocaleString('es-AR') : '-'),
  },
};

async function verDetalle(fila) {
  const ejecucion = await props.cliente.ejecucion(fila.id);
  mostrar_modal(EjecucionDetalle, `Ejecución ${fila.id}`, { ejecucion: ejecucion.data }, { size: 'lg' });
}
</script>
