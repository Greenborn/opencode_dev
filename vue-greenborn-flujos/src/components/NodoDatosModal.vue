<template>
  <div class="d-flex flex-column gap-3 overflow-auto" data-help="flujos-nodo-datos">
    <div v-if="error" class="alert alert-danger py-2 mb-0 small" role="alert">{{ error }}</div>

    <template v-if="campos">
      <div v-for="campo in camposVisibles" :key="campo.clave">
        <label class="form-label mb-1" :for="`nodo-${campo.clave}`">{{ campo.etiqueta }}</label>
        <select v-if="campo.tipo === 'select'" :id="`nodo-${campo.clave}`" v-model="datos[campo.clave]" class="form-select">
          <option v-for="o in opciones[campo.clave] ?? []" :key="o.valor" :value="o.valor">{{ o.etiqueta }}</option>
        </select>
        <textarea v-else-if="campo.tipo === 'area'" :id="`nodo-${campo.clave}`" v-model="datos[campo.clave]" class="form-control" rows="5"></textarea>
        <input v-else-if="campo.tipo === 'numero'" :id="`nodo-${campo.clave}`" v-model.number="datos[campo.clave]" type="number" inputmode="numeric" class="form-control" />
        <input v-else :id="`nodo-${campo.clave}`" v-model="datos[campo.clave]" :type="campo.tipo === 'fecha' ? 'datetime-local' : 'text'" class="form-control" autocapitalize="off" autocorrect="off" spellcheck="false" />
        <div v-if="campo.ayuda" class="form-text">{{ campo.ayuda }}</div>
      </div>
      <p v-if="campos.length === 0" class="text-secondary mb-0">Este nodo no tiene datos para configurar.</p>
    </template>

    <template v-else-if="nodo.tipo === 'comando'">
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

    <div v-if="guardaResultado">
      <label class="form-label mb-1" for="nodo-variable">Guardar resultado en la variable (opcional)</label>
      <input id="nodo-variable" v-model="datos.variable" type="text" class="form-control" maxlength="50" autocapitalize="off" autocorrect="off" spellcheck="false" />
      <div class="form-text"><span v-pre>Los nodos siguientes la usan como {{nombre}}.</span></div>
    </div>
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
const definicion = props.parametros.definicion ?? tipoNodoPorNombre(nodo.tipo);
const campos = definicion?.campos ?? null;
const guardaResultado = !campos && (nodo.tipo === 'comando' || Boolean(proveedor));
const estado = props.parametros._modalState;
const guardados = nodo.datos ?? {};
const datos = reactive({
  ejecutable: guardados.ejecutable ?? '',
  argumentosTexto: Array.isArray(guardados.argumentos) ? guardados.argumentos.join('\n') : '',
  segundos: typeof guardados.segundos === 'number' ? guardados.segundos : 1,
  prompt: typeof guardados.prompt === 'string' ? guardados.prompt : '',
  modelo: typeof guardados.modelo === 'string' ? guardados.modelo : '',
  variable: typeof guardados.variable === 'string' ? guardados.variable : '',
});

// Fechas: el input trabaja en hora local y el nodo guarda ISO.
const aLocal = (iso) => {
  if (!iso) return '';
  const fecha = new Date(iso);
  return new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const opciones = reactive({});
for (const campo of campos ?? []) {
  const valor = guardados[campo.clave] ?? '';
  datos[campo.clave] = campo.tipo === 'fecha' ? aLocal(valor) : valor;
}
const camposVisibles = computed(() => (campos ?? []).filter((c) => !c.visible || c.visible(datos)));
estado.editable = nodo.tipo !== 'disparo' && campos?.length !== 0;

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
  for (const campo of campos ?? []) {
    if (campo.tipo !== 'select') continue;
    try {
      const lista = typeof campo.opciones === 'function' ? await campo.opciones() : campo.opciones;
      // Si lo guardado ya no está entre las opciones, se conserva visible para no perderlo.
      const actual = datos[campo.clave];
      opciones[campo.clave] = actual === '' || lista.some((o) => o.valor === actual)
        ? lista : [...lista, { valor: actual, etiqueta: `${actual} (no está en la lista)` }];
    } catch (err) {
      error.value = err.message;
    }
  }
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
  const titulo = definicion.titulo;
  if (campos) {
    const propios = { titulo };
    for (const campo of campos) {
      const valor = datos[campo.clave];
      propios[campo.clave] = campo.tipo === 'fecha' ? (valor ? new Date(valor).toISOString() : '') : valor;
    }
    props.parametros.aplicar(propios);
    props.parametros.cerrar();
    return;
  }
  const nuevos = nodo.tipo === 'comando'
    ? { titulo, ejecutable: datos.ejecutable.trim(), argumentos: datos.argumentosTexto.split('\n').filter((l) => l.length > 0) }
    : proveedor
      ? { titulo, prompt: datos.prompt, modelo: datos.modelo }
      : { titulo, segundos: Number(datos.segundos) };
  props.parametros.aplicar(datos.variable.trim() ? { ...nuevos, variable: datos.variable.trim() } : nuevos);
  props.parametros.cerrar();
}

estado.aplicar = aplicar;
onBeforeUnmount(() => {
  estado.aplicar = undefined;
});
</script>
