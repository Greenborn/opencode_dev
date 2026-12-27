<template>
  <div class="flujo-editor d-flex flex-column gap-2">
    <div v-if="error" class="alert alert-danger py-2 mb-0 small" role="alert">{{ error }}</div>

    <div class="flujo-lienzo position-relative border rounded overflow-hidden" data-help="flujos-editor-lienzo">
      <GrafoLienzo
        ref="lienzo"
        :grafo="grafo"
        :historial="historial"
        :etiquetas="{ lienzo: 'Editor de flujo' }"
        class="w-100 h-100"
        @seleccion="seleccionarDesdeLienzo"
        @cambio="error = estado.sinGrafo ? error : ''"
      >
        <template #nodo="{ nodo }">
          <div v-if="nodo.tipo === 'disparo'" class="d-flex h-100 align-items-center justify-content-center">
            <!-- Los eventos se detienen para que el clic no arrastre el nodo. -->
            <button
              type="button"
              class="btn btn-sm btn-success w-100"
              :disabled="!puedeDispararNodo"
              :title="puedeDispararNodo ? 'Ejecuta desde este nodo (versión guardada)' : 'Guardá el flujo y activalo para disparar'"
              @pointerdown.stop
              @mousedown.stop
              @click.stop="disparar(nodo.id)"
            >
              ▶ Disparar
            </button>
          </div>
        </template>
      </GrafoLienzo>
      <div v-if="vacio" class="flujo-vacio text-secondary small">Tocá “Agregar” para sumar el primer nodo.</div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref, markRaw, computed, onBeforeUnmount, onMounted, nextTick, watchEffect } from 'vue';
import { GrafoLienzo } from '@greenborn/vue-greenborn-node-editor/vue';
import { crearGrafo, crearHistorial } from '@greenborn/vue-greenborn-node-editor';
import { useModal } from '@greenborn/vue-greenborn-modal-manager';
import { PROVEEDOR_AGENTE, TIPOS_NODO, tipoNodoPorNombre } from '../tiposNodo.js';
import FlujoConfigModal from './FlujoConfigModal.vue';
import FlujoConfigModalFooter from './FlujoConfigModalFooter.vue';
import AgregarNodoModal from './AgregarNodoModal.vue';
import NodoDatosModal from './NodoDatosModal.vue';
import NodoDatosModalFooter from './NodoDatosModalFooter.vue';

// Cuerpo del modal: solo el lienzo. Recibe en `parametros`: flujo (o null), guardarFlujo(payload) que
// devuelve una promesa, cerrar() y _modalState (la barra de botones del pie invoca estas acciones).
const props = defineProps({
  parametros: { type: Object, required: true },
});

const { mostrar_modal, ocultar_modal } = useModal();

const flujo = props.parametros.flujo ?? null;
const tipos = [...TIPOS_NODO, ...(props.parametros.tiposNodo ?? [])];
const estado = props.parametros._modalState ?? reactive({});
estado.guardando = false;

// Configuración propia del flujo: se edita en un modal aparte y se guarda junto con el grafo.
const form = reactive({
  nombre: flujo ? flujo.nombre : '',
  descripcion: flujo ? flujo.descripcion ?? '' : '',
  activo: flujo ? flujo.activo === true : false,
});
const error = ref('');
const lienzo = ref(null);
const seleccion = reactive({ nodos: [], conexiones: [] });

const puedeDispararNodo = computed(() => Boolean(flujo) && props.parametros.puedeDisparar === true && typeof props.parametros.dispararNodo === 'function');

function disparar(nodoId) {
  props.parametros.dispararNodo?.(nodoId);
}

const grafo = markRaw(crearGrafo());
if (flujo && flujo.grafo) {
  try {
    // `parametros` es reactivo y el núcleo usa structuredClone, que falla con proxies: se pasa una copia plana.
    grafo.cargar(JSON.parse(JSON.stringify(flujo.grafo)));
  } catch (err) {
    // Sin el grafo original, guardar lo pisaría con uno vacío.
    estado.sinGrafo = true;
    error.value = `El grafo guardado no se pudo cargar: ${err.message}`;
  }
}
const historial = markRaw(crearHistorial(grafo));
const vacio = computed(() => (lienzo.value ? lienzo.value.nodos.length === 0 : false));

// Nodo seleccionado (si hay exactamente uno). Lee lienzo.nodos para actualizarse al editar o deshacer.
const nodoElegido = computed(() => {
  if (!lienzo.value || seleccion.nodos.length !== 1) return null;
  return lienzo.value.nodos.find((n) => n.id === seleccion.nodos[0]) ?? null;
});

function seleccionarDesdeLienzo(sel) {
  seleccion.nodos = [...(sel?.nodos ?? [])];
  seleccion.conexiones = [...(sel?.conexiones ?? [])];
}

// Si la selección apunta a algo que ya no existe (deshacer, borrar), se descarta.
watchEffect(() => {
  const haySeleccion = Boolean(lienzo.value)
    && (lienzo.value.seleccion.nodos.size + lienzo.value.seleccion.conexiones.size) > 0;
  estado.haySeleccion = haySeleccion;
  estado.puedeDeshacer = Boolean(lienzo.value?.puedeDeshacer);
  estado.puedeRehacer = Boolean(lienzo.value?.puedeRehacer);
  estado.puedeEditarNodo = haySeleccion && nodoElegido.value !== null;
});

function medidaLienzo() {
  const el = lienzo.value.$el;
  return { ancho: el.clientWidth, alto: el.clientHeight };
}

function centroLienzo() {
  const { ancho, alto } = medidaLienzo();
  return { x: ancho / 2, y: alto / 2 };
}

function ajustar() {
  lienzo.value.ajustarVista();
  // Con pocos nodos el ajuste agrandaría demasiado: se limita al tamaño real.
  const k = lienzo.value.vista.k;
  if (k > 1) lienzo.value.zoomAlPunto(centroLienzo(), 1 / k);
}

// El nodo nuevo aparece en el centro de lo que se está viendo, corrido si ese lugar está ocupado.
function posicionLibre() {
  const { x: vx, y: vy, k } = lienzo.value.vista;
  const centro = centroLienzo();
  const redondear = (v) => Math.round(v / 20) * 20;
  const x = redondear((centro.x - vx) / k - 100);
  let y = redondear((centro.y - vy) / k - 40);
  const nodos = grafo.listarNodos();
  while (nodos.some((n) => Math.abs(n.x - x) < 200 && Math.abs(n.y - y) < 80)) y += 100;
  return { x, y };
}

function agregarNodo(tipo) {
  const id = `nodo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const { x, y } = posicionLibre();
  lienzo.value.ejecutar((g) => {
    g.agregarNodo({
      id,
      tipo: tipo.tipo,
      x,
      y,
      entradas: structuredClone(tipo.entradas),
      salidas: structuredClone(tipo.salidas),
      datos: tipo.datosIniciales(),
    });
  }, 'agregar');
}

// Abre un modal apilado sobre el editor y le agrega `cerrar` a sus parámetros.
function abrirSobre(componente, titulo, parametros, config = { size: 'md' }) {
  const modal = { code: null };
  const cerrar = () => ocultar_modal(modal.code);
  modal.code = mostrar_modal(componente, titulo, { ...parametros, cerrar }, config).code;
}

function abrirAgregar() {
  abrirSobre(AgregarNodoModal, 'Agregar nodo', { elegir: agregarNodo, tipos: markRaw(tipos) }, { size: 'sm' });
}

function abrirConfiguracion(aviso = '') {
  abrirSobre(
    { body: FlujoConfigModal, footer: FlujoConfigModalFooter },
    'Configuración del flujo',
    {
      _modalState: reactive({}),
      valores: { ...form },
      aviso,
      aplicar: (valores) => {
        Object.assign(form, valores);
        error.value = '';
      },
    },
  );
}

// Modelos por proveedor, pedidos una vez al host (que consulta al servidor).
const modelosPorProveedor = {};
async function listarModelos(proveedor) {
  if (!modelosPorProveedor[proveedor]) {
    modelosPorProveedor[proveedor] = (await props.parametros.listarModelos?.(proveedor)) ?? [];
  }
  return modelosPorProveedor[proveedor];
}

function editarNodo() {
  const nodo = nodoElegido.value;
  if (!nodo) return;
  abrirSobre(
    { body: NodoDatosModal, footer: NodoDatosModalFooter },
    `Datos del nodo: ${tipoNodoPorNombre(nodo.tipo, tipos)?.titulo ?? nodo.tipo}`,
    {
      _modalState: reactive({}),
      definicion: markRaw(tipoNodoPorNombre(nodo.tipo, tipos) ?? {}),
      nodo: JSON.parse(JSON.stringify(nodo)),
      proveedor: PROVEEDOR_AGENTE[nodo.tipo] ?? null,
      listarModelos,
      aplicar: (datos) => lienzo.value.ejecutar((g) => g.actualizarDatos(nodo.id, datos), 'datos'),
    },
  );
}

function eliminarSeleccion() {
  lienzo.value.borrarSeleccion();
  lienzo.value.limpiarSeleccion();
}

async function guardar() {
  if (estado.sinGrafo) return;
  error.value = '';
  if (!form.nombre.trim()) {
    abrirConfiguracion('El nombre es obligatorio para guardar el flujo.');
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

estado.acciones = markRaw({
  guardar,
  configurar: () => abrirConfiguracion(),
  agregar: abrirAgregar,
  deshacer: () => lienzo.value.deshacer(),
  rehacer: () => lienzo.value.rehacer(),
  quitarSeleccion: () => lienzo.value.limpiarSeleccion(),
  editarNodo,
  eliminar: eliminarSeleccion,
  acercar: () => lienzo.value.zoomAlPunto(centroLienzo(), 1.2),
  alejar: () => lienzo.value.zoomAlPunto(centroLienzo(), 1 / 1.2),
  ajustar,
});

let temporizador = null;
onMounted(async () => {
  await nextTick();
  // Se espera a que termine la animación de entrada del modal para medir el lienzo.
  temporizador = setTimeout(() => {
    if (lienzo.value && grafo.listarNodos().length > 0) ajustar();
  }, 200);
});

onBeforeUnmount(() => {
  clearTimeout(temporizador);
  estado.acciones = undefined;
});
</script>

<style>
/* Sin scoped: el diálogo pertenece al gestor de modales. El editor ocupa todo el alto disponible. */
.gmm-dialog.gb-flujo-modal {
  height: 92vh;
}

.flujo-editor,
.flujo-lienzo {
  flex: 1 1 auto;
  min-height: 0;
}

.flujo-vacio {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  text-align: center;
  pointer-events: none;
}

@media (max-width: 767.98px) {
  .gmm-overlay:has(> .gb-flujo-modal) {
    padding: 0;
  }

  .gmm-dialog.gb-flujo-modal {
    width: 100%;
    max-width: 100%;
    height: 100%;
    max-height: 100%;
    border: 0;
    border-radius: 0;
  }

  .gb-flujo-modal .gmm-header {
    padding: 0.4rem 0.75rem;
  }

  .gb-flujo-modal .gmm-content-wrapper {
    padding: 0.25rem;
  }
}
</style>
