<template>
  <div class="d-flex flex-column gap-2 h-100">
    <div v-if="error" class="alert alert-danger py-2 mb-0 small" role="alert">{{ error }}</div>

    <form class="row g-2 align-items-end" @submit.prevent="estado.guardar?.()">
      <div class="col-md-4">
        <label class="form-label mb-1" for="flujo-nombre">Nombre <span class="text-danger">*</span></label>
        <input id="flujo-nombre" v-model="form.nombre" type="text" class="form-control form-control-sm" required maxlength="150" />
      </div>
      <div class="col-md-5">
        <label class="form-label mb-1" for="flujo-descripcion">Descripción</label>
        <input id="flujo-descripcion" v-model="form.descripcion" type="text" class="form-control form-control-sm" maxlength="2000" />
      </div>
      <div class="col-md-3 pb-1">
        <div class="form-check">
          <input id="flujo-activo" v-model="form.activo" type="checkbox" class="form-check-input" />
          <label class="form-check-label" for="flujo-activo">Activo</label>
        </div>
      </div>
    </form>

    <div class="d-flex flex-wrap align-items-center gap-2">
      <span class="small text-secondary">Agregar nodo:</span>
      <button
        v-for="tipo in TIPOS_NODO"
        :key="tipo.tipo"
        type="button"
        class="btn btn-sm btn-outline-success"
        @click="agregarNodo(tipo)"
      >
        {{ tipo.titulo }}
      </button>
      <span class="vr mx-1"></span>
      <button type="button" class="btn btn-sm btn-secondary" :disabled="!historial" @click="historial.deshacer()">Deshacer</button>
      <button type="button" class="btn btn-sm btn-secondary" :disabled="!historial" @click="historial.rehacer()">Rehacer</button>
      <button type="button" class="btn btn-sm btn-danger" :disabled="!seleccionados.length" @click="eliminarSeleccion">
        Eliminar selección
      </button>
    </div>

    <div class="flujo-lienzo position-relative flex-grow-1 border rounded overflow-hidden">
      <GrafoLienzo
        v-if="historial"
        ref="lienzo"
        :grafo="grafo"
        :historial="historial"
        :etiquetas="{ lienzo: 'Editor de flujo' }"
        class="w-100 h-100"
        @seleccion="seleccionarDesdeLienzo"
      />
      <div class="position-absolute top-0 end-0 m-2">
        <ControlesLienzo v-if="lienzo" :controles-de="lienzo" />
      </div>
    </div>

    <div v-if="nodoEditable" class="border rounded p-2 small">
      <strong class="d-block mb-1">Datos del nodo ({{ nodoEditable.tipo }})</strong>
      <div v-if="nodoEditable.tipo === 'comando'" class="row g-2">
        <div class="col-md-4">
          <label class="form-label mb-1" for="nodo-ejecutable">Ejecutable</label>
          <input id="nodo-ejecutable" v-model="datosNodo.ejecutable" type="text" class="form-control form-control-sm" maxlength="255" />
        </div>
        <div class="col-md-8">
          <label class="form-label mb-1" for="nodo-argumentos">Argumentos (uno por línea)</label>
          <textarea id="nodo-argumentos" v-model="datosNodo.argumentosTexto" class="form-control form-control-sm" rows="2"></textarea>
        </div>
      </div>
      <div v-else-if="nodoEditable.tipo === 'espera'" class="row g-2">
        <div class="col-md-3">
          <label class="form-label mb-1" for="nodo-segundos">Segundos (0 a 3600)</label>
          <input id="nodo-segundos" v-model.number="datosNodo.segundos" type="number" min="0" max="3600" class="form-control form-control-sm" />
        </div>
      </div>
      <div class="mt-2">
        <button type="button" class="btn btn-sm btn-warning" @click="aplicarDatosNodo">Aplicar datos del nodo</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref, shallowRef, markRaw, computed, onBeforeUnmount } from 'vue';
import { GrafoLienzo, ControlesLienzo } from '@greenborn/vue-greenborn-node-editor/vue';
import { crearGrafo, crearHistorial } from '@greenborn/vue-greenborn-node-editor';
import { TIPOS_NODO, tipoNodoPorNombre } from '../tiposNodo.js';

// Cuerpo del modal. Recibe en `parametros`: flujo (o null), guardarFlujo(payload) que devuelve una promesa,
// cerrar() y _modalState (el pie llama a estado.guardar).
const props = defineProps({
  parametros: { type: Object, required: true },
});

const flujo = props.parametros.flujo ?? null;
const estado = props.parametros._modalState ?? reactive({});
estado.guardando = false;

const form = reactive({
  nombre: flujo ? flujo.nombre : '',
  descripcion: flujo ? flujo.descripcion ?? '' : '',
  activo: flujo ? flujo.activo === true : false,
});
const error = ref('');
const lienzo = ref(null);
const seleccionados = ref([]);
const nodoSeleccionadoId = ref(null);
const datosNodo = reactive({ ejecutable: '', argumentosTexto: '', segundos: 1 });

const grafo = markRaw(crearGrafo());
const historial = shallowRef(null);

if (flujo && flujo.grafo) {
  try {
    grafo.cargar(flujo.grafo);
  } catch (err) {
    error.value = `El grafo guardado no se pudo cargar: ${err.message}`;
  }
}
historial.value = markRaw(crearHistorial(grafo));

const nodoEditable = computed(() => {
  if (nodoSeleccionadoId.value === null) return null;
  return grafo.listarNodos().find((n) => n.id === nodoSeleccionadoId.value) ?? null;
});

function agregarNodo(tipo) {
  const cantidad = grafo.listarNodos().length;
  const x = 60 + (cantidad % 4) * 260;
  const y = 60 + Math.floor(cantidad / 4) * 160;
  const id = `nodo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  historial.value.ejecutar((g) => {
    g.agregarNodo({
      id,
      tipo: tipo.tipo,
      x,
      y,
      entradas: structuredClone(tipo.entradas),
      salidas: structuredClone(tipo.salidas),
      datos: tipo.datosIniciales(),
    });
  });
  lienzo.value?.refrescar();
}

function seleccionarDesdeLienzo(sel) {
  const ids = (lista) => (lista ?? []).map((x) => (typeof x === 'string' ? x : x.id));
  seleccionados.value = [
    ...ids(sel?.nodos).map((id) => ({ tipo: 'nodo', id })),
    ...ids(sel?.conexiones).map((id) => ({ tipo: 'conexion', id })),
  ];
  const nodos = ids(sel?.nodos);
  nodoSeleccionadoId.value = nodos.length === 1 ? nodos[0] : null;
  if (nodoSeleccionadoId.value !== null) cargarDatosNodo(nodoSeleccionadoId.value);
}

function cargarDatosNodo(id) {
  const nodo = grafo.listarNodos().find((n) => n.id === id);
  if (!nodo) return;
  const datos = nodo.datos ?? {};
  datosNodo.ejecutable = datos.ejecutable ?? '';
  datosNodo.argumentosTexto = Array.isArray(datos.argumentos) ? datos.argumentos.join('\n') : '';
  datosNodo.segundos = typeof datos.segundos === 'number' ? datos.segundos : 1;
}

function aplicarDatosNodo() {
  const nodo = nodoEditable.value;
  if (!nodo) return;
  const base = tipoNodoPorNombre(nodo.tipo);
  const datos = nodo.tipo === 'comando'
    ? { titulo: base.titulo, ejecutable: datosNodo.ejecutable.trim(), argumentos: datosNodo.argumentosTexto.split('\n').filter((l) => l.length > 0) }
    : { titulo: base.titulo, segundos: Number(datosNodo.segundos) };
  historial.value.ejecutar((g) => g.actualizarDatos(nodo.id, datos));
}

function eliminarSeleccion() {
  const sel = seleccionados.value;
  if (!sel.length) return;
  historial.value.ejecutar((g) => {
    for (const item of sel) {
      if (item.tipo === 'conexion') g.desconectar(item.id);
      else g.eliminarNodo(item.id);
    }
  });
  seleccionados.value = [];
  nodoSeleccionadoId.value = null;
  lienzo.value?.refrescar();
}

async function guardar() {
  error.value = '';
  if (!form.nombre.trim()) {
    error.value = 'El nombre es obligatorio';
    return;
  }
  estado.guardando = true;
  try {
    await props.parametros.guardarFlujo({
      nombre: form.nombre.trim(),
      descripcion: form.descripcion,
      activo: form.activo,
      grafo: grafo.serializar(),
    });
  } catch (err) {
    error.value = err.message;
  } finally {
    estado.guardando = false;
  }
}

estado.guardar = guardar;

onBeforeUnmount(() => {
  estado.guardar = undefined;
});
</script>

<style scoped>
.flujo-lienzo {
  min-height: 420px;
}
</style>
