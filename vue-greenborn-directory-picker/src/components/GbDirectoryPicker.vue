<template>
  <div class="gb-directory-picker">
    <div class="gb-directory-picker__actual">
      <span class="gb-directory-picker__actual-label">Ruta seleccionada:</span>
      <span class="gb-directory-picker__actual-valor">{{ rutaSeleccionada === '' ? textoSinSeleccion : rutaSeleccionada }}</span>
    </div>
    <div class="gb-directory-picker__arbol">
      <GbTreeView
        ref="arbol"
        :cargar-nodos="cargar"
        :id-seleccionado="rutaSeleccionada === '' ? null : rutaSeleccionada"
        :campo-id="campoRuta"
        :campo-tiene-hijos="campoTieneHijos"
        :texto-cargando="textoCargando"
        :texto-vacio="textoVacio"
        :texto-sin-hijos="textoSinHijos"
        @seleccionar="onSeleccionar">
        <template #nodo="{ nodo }">
          <span class="gb-directory-picker__nombre">{{ nodo[campoNombre] }}</span>
        </template>
      </GbTreeView>
      <button v-if="errorRaiz" type="button" class="gb-directory-picker__reintentar" @click="refrescar">
        {{ textoReintentar }}
      </button>
    </div>
  </div>
</template>

<script setup>
  // Selector de directorios construido sobre vue-greenborn-tree-view: el
  // consumidor resuelve `cargarDirectorios(nodoPadre)` (nodoPadre null para
  // el nivel raiz) devolviendo los subdirectorios de ese nodo. El paquete no
  // sabe nada de filesystem real ni de backend concreto, solo muestra el
  // arbol y emite la ruta elegida al hacer click sobre un nodo.
  import { computed, ref, watch } from 'vue'
  import { GbTreeView } from '@greenborn/vue-greenborn-tree-view'
  import '@greenborn/vue-greenborn-tree-view/style.css'

  const props = defineProps({
    // Ruta seleccionada (valor inicial o v-model). null o '' = ninguna.
    modelValue: { type: [String, Number], default: undefined },
    // Debe ser una funcion estable: al cambiar se recarga el arbol y se reinicia la seleccion.
    // async (nodoPadre: object|null) => array de nodos { [campoRuta], [campoNombre], [campoTieneHijos] }.
    cargarDirectorios: { type: Function, required: true },
    campoRuta: { type: String, default: 'ruta' },
    campoNombre: { type: String, default: 'nombre' },
    campoTieneHijos: { type: String, default: 'tieneHijos' },
    textoCargando: { type: String, default: 'Cargando...' },
    textoVacio: { type: String, default: 'Sin directorios' },
    textoSinHijos: { type: String, default: 'Sin subdirectorios' },
    textoSinSeleccion: { type: String, default: 'Ninguna' },
    textoReintentar: { type: String, default: 'Reintentar' },
  })
  const emit = defineEmits(['seleccionar', 'update:modelValue'])

  const arbol = ref(null)
  const rutaSeleccionada = ref(props.modelValue ?? '')
  const errorRaiz = ref(false)
  let pedidoRaiz = 0

  // Envoltorio de la funcion de carga: registra los errores y recuerda si fallo la raiz
  // (GbTreeView no lo informa). Cambia solo si cambia `cargarDirectorios`, y eso hace
  // que GbTreeView recargue.
  const cargar = computed(() => {
    const cargarDirectorios = props.cargarDirectorios
    return async (nodoPadre) => {
      const pedido = nodoPadre === null ? ++pedidoRaiz : null
      if (pedido !== null) errorRaiz.value = false
      try {
        return await cargarDirectorios(nodoPadre)
      } catch (error) {
        console.error('[gb-directory-picker] error al cargar directorios de', nodoPadre === null ? 'la raíz' : nodoPadre, error)
        if (pedido === pedidoRaiz) errorRaiz.value = true
        throw error
      }
    }
  })

  // Un solo watch: si cambian a la vez la funcion y el valor, gana el valor nuevo.
  watch([() => props.cargarDirectorios, () => props.modelValue], ([funcion, valor], [funcionPrevia, valorPrevio]) => {
    if (valor !== valorPrevio) {
      rutaSeleccionada.value = valor ?? ''
    } else if (funcion !== funcionPrevia && rutaSeleccionada.value !== '') {
      rutaSeleccionada.value = ''
      emit('update:modelValue', '')
    }
  })

  function onSeleccionar(nodo) {
    rutaSeleccionada.value = nodo[props.campoRuta]
    emit('update:modelValue', rutaSeleccionada.value)
    emit('seleccionar', rutaSeleccionada.value)
  }

  // Recarga la raiz y las ramas abiertas sin colapsar el arbol. No toca la seleccion.
  function refrescar() {
    return arbol.value.refrescar()
  }

  defineExpose({ refrescar })
</script>

<style scoped>
  .gb-directory-picker {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .gb-directory-picker__actual {
    font-size: 0.875rem;
    color: var(--gb-directory-picker-muted-color, #6c757d);
  }

  .gb-directory-picker__actual-valor {
    color: var(--gb-directory-picker-valor-color, #212529);
    font-weight: 600;
    word-break: break-all;
  }

  .gb-directory-picker__arbol {
    max-height: 320px;
    overflow: auto;
    border: 1px solid var(--gb-directory-picker-border-color, #dee2e6);
    border-radius: 0.25rem;
    padding: 0.35rem;
  }

  .gb-directory-picker__reintentar {
    margin: 0.25rem 0.5rem;
    padding: 0.25rem 0.75rem;
    border: 1px solid var(--gb-directory-picker-border-color, #dee2e6);
    border-radius: 0.25rem;
    background: transparent;
    color: var(--gb-directory-picker-valor-color, #212529);
    cursor: pointer;
  }

  .gb-directory-picker__nombre {
    word-break: break-all;
  }
</style>
