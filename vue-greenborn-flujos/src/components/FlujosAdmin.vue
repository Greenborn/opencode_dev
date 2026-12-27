<template>
  <div class="flujos-admin">
    <ul class="nav nav-tabs mb-2">
      <li class="nav-item">
        <button type="button" class="nav-link" :class="{ active: pestana === 'flujos' }" @click="pestana = 'flujos'">
          Flujos
        </button>
      </li>
      <li v-if="puedeHistorial" class="nav-item">
        <button type="button" class="nav-link" :class="{ active: pestana === 'historial' }" @click="pestana = 'historial'">
          Historial
        </button>
      </li>
    </ul>

    <template v-if="pestana === 'flujos'">
      <div v-if="puedeVerProgreso && progreso.ejecuciones.value.length > 0" class="mb-3">
        <h6 class="mb-2">En ejecución</h6>
        <EjecucionProgreso
          v-for="ejecucion in progreso.ejecuciones.value"
          :key="ejecucion.ejecucion_id"
          :ejecucion="ejecucion"
          :puede-cancelar="puedeCancelarEjecucion"
          @cancelar="cancelarEjecucion"
        />
      </div>
      <div v-if="mensaje" class="alert alert-danger py-2 small" role="alert">{{ mensaje }}</div>
      <TableEditor
        id="flujos"
        ref="tabla"
        :api="tablaApi"
        :config="configTabla"
        :permisos="permisosTabla"
        @rowSelected="seleccionar"
        @rowDoubleClick="editarSeleccionado"
      />
    </template>

    <HistorialEjecuciones v-else :cliente="cliente" />
  </div>
</template>

<script setup>
import { computed, markRaw, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { TableEditor } from '@greenborn/vue-table-editor';
import { useModal } from '@greenborn/vue-greenborn-modal-manager';
import { crearClienteFlujos } from '../api.js';
import { crearProgreso } from '../useProgreso.js';
import EjecucionProgreso from './EjecucionProgreso.vue';
import HistorialEjecuciones from './HistorialEjecuciones.vue';
import FlujoEditor from './FlujoEditor.vue';
import FlujoEditorFooter from './FlujoEditorFooter.vue';
import {
  puedeActivar, puedeCancelar, puedeCrear, puedeDispararNodo, puedeEditar, puedeEjecutar, puedeEliminar, puedeVerHistorial,
} from '../acciones.js';
import { escaparHtml } from '../textos.js';

// Vista completa de administración de flujos. Permisos y API se inyectan; las acciones se
// habilitan según permisos (la validación definitiva es del servidor).
const props = defineProps({
  api: { type: Object, required: true },
  socket: { type: Object, default: null },
  tienePermiso: { type: Function, required: true },
  // Tipos de nodo del proyecto: { tipo, titulo, descripcion, entradas, salidas, datosIniciales(), campos }.
  tiposNodo: { type: Array, default: () => [] },
});

const { mostrar_modal, ocultar_modal, mostrar_confirm, mostrar_alerta } = useModal();
const cliente = crearClienteFlujos(props.api);
const progreso = crearProgreso({ cliente, socket: props.socket });

const pestana = ref('flujos');
const mensaje = ref('');
const tabla = ref(null);
const seleccionado = ref(null);

const puedeHistorial = computed(() => puedeVerHistorial(props.tienePermiso));
const puedeVerProgreso = computed(() => props.tienePermiso('flujos.ver'));
const puedeCancelarEjecucion = computed(() => puedeCancelar(props.tienePermiso));
// Las acciones de la tabla viven en la barra de herramientas del paquete (con permisos propios),
// así que el CRUD por defecto de TableEditor queda apagado para no duplicar botones.
const permisosTabla = { ver: false, crear: false, editar: false, eliminar: false };

const CAMPOS = [
  { field: 'id', headerName: 'N°', type: 'number', sortable: false },
  { field: 'nombre', headerName: 'Nombre', sortable: false },
  { field: 'descripcion', headerName: 'Descripción', sortable: false },
  { field: 'cantidad_nodos', headerName: 'Nodos', type: 'number', sortable: false },
  { field: 'activo', headerName: 'Activo', type: 'boolean', sortable: false },
];

const tablaApi = {
  list: async (params) => {
    const respuesta = await cliente.listar({ page: params.page, pageSize: params.pageSize, search: params.search });
    return {
      status: true,
      data: { rows: respuesta.data, totalRecords: respuesta.total, fields_def: CAMPOS },
    };
  },
};

const configTabla = computed(() => ({
  lazy: true,
  infiniteScroll: false,
  selectionMode: 'single',
  elementName: { singular: 'Flujo', gender: 'M' },
  valueFormatters: {
    nombre: (fila) => escaparHtml(fila.nombre),
    descripcion: (fila) => escaparHtml(fila.descripcion ?? ''),
    activo: (fila) => (fila.activo ? 'Sí' : 'No'),
  },
  buttons: {
    toolbar: [
      { key: 'nuevo', icon: 'plus', severity: 'success', label: 'Nuevo', isDisabled: () => !puedeCrear(props.tienePermiso), onClick: abrirNuevo },
      { key: 'editar', icon: 'pencil', severity: 'warning', label: 'Editar', isDisabled: () => !seleccionado.value || !puedeEditar(props.tienePermiso), onClick: editarSeleccionado },
      {
        key: 'activar',
        icon: 'refresh',
        severity: seleccionado.value?.activo ? 'danger' : 'success',
        label: seleccionado.value?.activo ? 'Desactivar' : 'Activar',
        isDisabled: () => !seleccionado.value || !puedeActivar(props.tienePermiso),
        onClick: alternarActivo,
      },
      { key: 'ejecutar', icon: 'plus', severity: 'success', label: 'Ejecutar', isDisabled: () => !puedeEjecutar(seleccionado.value, props.tienePermiso), onClick: ejecutarSeleccionado },
      { key: 'eliminar', icon: 'trash', severity: 'danger', label: 'Eliminar', isDisabled: () => !seleccionado.value || !puedeEliminar(props.tienePermiso), onClick: eliminarSeleccionado },
    ],
    rowActions: [],
  },
}));

function seleccionar(fila) {
  seleccionado.value = Array.isArray(fila) ? fila[0] ?? null : fila;
}

function recargar() {
  tabla.value?.refresh();
}

function mostrarError(err) {
  mostrar_alerta(err.message, { tipo: 'error', texto_plano: true });
}

function abrirEditor(titulo, flujo) {
  const modal = { code: null };
  const parametros = reactive({
    _modalState: reactive({}),
    flujo,
    tiposNodo: markRaw([...props.tiposNodo]),
    guardarFlujo: async (payload) => {
      if (flujo) await cliente.editar(flujo.id, payload);
      else await cliente.crear(payload);
      ocultar_modal(modal.code);
      recargar();
    },
    cerrar: () => ocultar_modal(modal.code),
    // Disparo desde un nodo: usa la versión guardada del flujo (el editor lo indica).
    puedeDisparar: puedeDispararNodo(flujo, props.tienePermiso),
    dispararNodo: async (nodoId) => {
      try {
        await cliente.dispararNodo(flujo.id, nodoId);
        mostrar_alerta('Ejecución iniciada. La seguís en "En ejecución" o en el historial.', { tipo: 'info', texto_plano: true });
      } catch (err) {
        mostrarError(err);
      }
    },
    listarModelos: (proveedor) => cliente.modelosAgente(proveedor).then((r) => r.data),
  });
  const { code } = mostrar_modal({ body: FlujoEditor, footer: FlujoEditorFooter }, titulo, parametros, {
    size: 'full', cssClass: 'gb-flujo-modal', draggable: false, resizable: false,
  });
  modal.code = code;
}

function abrirNuevo() {
  abrirEditor('Nuevo flujo', null);
}

async function editarSeleccionado() {
  if (!seleccionado.value) return;
  try {
    const respuesta = await cliente.ver(seleccionado.value.id);
    abrirEditor(`Editar flujo: ${seleccionado.value.nombre}`, respuesta.data);
  } catch (err) {
    mostrarError(err);
  }
}

async function alternarActivo() {
  const flujo = seleccionado.value;
  if (!flujo) return;
  try {
    await cliente.activar(flujo.id, !flujo.activo);
    recargar();
  } catch (err) {
    mostrarError(err);
  }
}

function ejecutarSeleccionado() {
  const flujo = seleccionado.value;
  if (!flujo) return;
  mostrar_confirm({
    title: 'Ejecutar flujo',
    text: `¿Ejecutar el flujo "${flujo.nombre}" ahora?`,
    texto_plano: true,
    severity_confirmar: 'success',
    confirmar_accion: async () => {
      try {
        await cliente.ejecutar(flujo.id);
      } catch (err) {
        mostrarError(err);
      }
    },
  });
}

function eliminarSeleccionado() {
  const flujo = seleccionado.value;
  if (!flujo) return;
  mostrar_confirm({
    title: 'Eliminar flujo',
    text: `¿Eliminar el flujo "${flujo.nombre}"? El historial de ejecuciones se conserva.`,
    texto_plano: true,
    severity_confirmar: 'danger',
    confirmar_accion: async () => {
      try {
        await cliente.eliminar(flujo.id);
        seleccionado.value = null;
        recargar();
      } catch (err) {
        mostrarError(err);
      }
    },
  });
}

async function cancelarEjecucion(ejecucionId) {
  try {
    await cliente.cancelar(ejecucionId);
  } catch (err) {
    mensaje.value = err.message;
  }
}

onMounted(() => {
  if (puedeVerProgreso.value) {
    progreso.escuchar();
    progreso.cargar();
  }
});

onBeforeUnmount(() => {
  progreso.dejar();
});
</script>
