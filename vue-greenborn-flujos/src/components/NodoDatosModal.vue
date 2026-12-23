<template>
  <div class="d-flex flex-column gap-3 overflow-auto" data-help="flujos-nodo-datos">
    <div v-if="error" class="alert alert-danger py-2 mb-0 small" role="alert">{{ error }}</div>

    <template v-if="nodo.tipo === 'comando'">
      <div>
        <label class="form-label mb-1" for="nodo-ejecutable">Ejecutable</label>
        <input id="nodo-ejecutable" v-model="datos.ejecutable" type="text" class="form-control" maxlength="255" autocapitalize="off" autocorrect="off" spellcheck="false" />
      </div>
      <div>
        <label class="form-label mb-1" for="nodo-argumentos">Argumentos (uno por línea)</label>
        <textarea id="nodo-argumentos" v-model="datos.argumentosTexto" class="form-control" rows="5" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea>
      </div>
    </template>

    <div v-else-if="nodo.tipo === 'espera'">
      <label class="form-label mb-1" for="nodo-segundos">Segundos (0 a 3600)</label>
      <input id="nodo-segundos" v-model.number="datos.segundos" type="number" inputmode="numeric" min="0" max="3600" class="form-control" />
    </div>

    <template v-else-if="proveedor">
      <div>
        <label class="form-label mb-1" for="nodo-modelo">Modelo</label>
        <select id="nodo-modelo" v-model="datos.modelo" class="form-select">
          <option value="" disabled>{{ cargando ? 'Cargando modelos…' : 'Seleccioná un modelo' }}</option>
          <option v-for="m in opcionesModelo" :key="m.valor" :value="m.valor">{{ m.etiqueta }}</option>
        </select>
        <div v-if="errorModelos" class="text-danger small mt-1">{{ errorModelos }}</div>
      </div>
      <div>
        <label class="form-label mb-1" for="nodo-prompt">
          Prompt <span :class="{ 'text-danger': bytesPrompt > LIMITE_PROMPT_BYTES }">({{ bytesPrompt }} / {{ LIMITE_PROMPT_BYTES }} bytes)</span>
        </label>
        <textarea id="nodo-prompt" v-model="datos.prompt" class="form-control" rows="8"></textarea>
      </div>
    </template>

    <p v-else class="text-secondary mb-0">
      Este nodo inicia la ejecución desde su botón "Disparar". Se ejecuta el nodo y lo que sigue por sus conexiones, usando la versión guardada del flujo.
    </p>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { tipoNodoPorNombre } from '../tiposNodo.js';

// Datos de un nodo. Recibe `nodo` (copia), `proveedor` (agentes), listarModelos(proveedor),
// aplicar(datos), cerrar() y _modalState.
const props = defineProps({
  parametros: { type: Object, required: true },
});

const { nodo, proveedor } = props.parametros;
const estado = props.parametros._modalState;
const guardados = nodo.datos ?? {};
const datos = reactive({
  ejecutable: guardados.ejecutable ?? '',
  argumentosTexto: Array.isArray(guardados.argumentos) ? guardados.argumentos.join('\n') : '',
  segundos: typeof guardados.segundos === 'number' ? guardados.segundos : 1,
  prompt: typeof guardados.prompt === 'string' ? guardados.prompt : '',
  modelo: typeof guardados.modelo === 'string' ? guardados.modelo : '',
});
estado.editable = nodo.tipo !== 'disparo';

const error = ref('');
const LIMITE_PROMPT_BYTES = 65536;
const bytesPrompt = computed(() => new TextEncoder().encode(datos.prompt).length);

const modelos = ref([]);
const cargando = ref(false);
const errorModelos = ref('');
const opcionesModelo = computed(() => {
  const lista = [...modelos.value];
  // Si el flujo guardado usa un modelo que la CLI ya no lista, se conserva visible para no perderlo.
  if (datos.modelo && !lista.some((m) => m.valor === datos.modelo)) {
    lista.unshift({ valor: datos.modelo, etiqueta: `${datos.modelo} (no está en la lista)` });
  }
  return lista;
});

onMounted(async () => {
  if (!proveedor) return;
  cargando.value = true;
  try {
    modelos.value = await props.parametros.listarModelos(proveedor);
  } catch (err) {
    errorModelos.value = err.message;
  } finally {
    cargando.value = false;
  }
});

function validarAgente() {
  if (!datos.modelo) return 'Elegí un modelo para el agente';
  if (!datos.prompt.trim()) return 'El agente necesita el texto del prompt';
  if (bytesPrompt.value > LIMITE_PROMPT_BYTES) return `El prompt supera los ${LIMITE_PROMPT_BYTES} bytes`;
  return '';
}

function aplicar() {
  error.value = proveedor ? validarAgente() : '';
  if (error.value) return;
  const titulo = tipoNodoPorNombre(nodo.tipo).titulo;
  const nuevos = nodo.tipo === 'comando'
    ? { titulo, ejecutable: datos.ejecutable.trim(), argumentos: datos.argumentosTexto.split('\n').filter((l) => l.length > 0) }
    : proveedor
      ? { titulo, prompt: datos.prompt, modelo: datos.modelo }
      : { titulo, segundos: Number(datos.segundos) };
  props.parametros.aplicar(nuevos);
  props.parametros.cerrar();
}

estado.aplicar = aplicar;
onBeforeUnmount(() => {
  estado.aplicar = undefined;
});
</script>
