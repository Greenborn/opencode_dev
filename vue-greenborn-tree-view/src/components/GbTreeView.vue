<template>
  <div ref="raizEl" class="gb-tree-view">
    <div v-if="raiz.cargando && raiz.hijos === null" class="gb-tree-view__estado">{{ textoCargando }}</div>
    <div v-if="raiz.error" class="gb-tree-view__estado gb-tree-view__estado--error" role="alert">{{ raiz.error }}</div>
    <div v-else-if="raiz.hijos?.length === 0" class="gb-tree-view__estado">{{ textoVacio }}</div>
    <ul v-if="raiz.hijos?.length" class="gb-tree-view__raiz" role="tree">
      <GbTreeNode
        v-for="nodo in raiz.hijos"
        :key="nodo[campoId]"
        :nodo="nodo"
        :clave="arbol.claveDe('', nodo)"
        :nivel="0">
        <template v-if="$slots.nodo" #nodo="s"><slot name="nodo" v-bind="s" /></template>
        <template v-if="$slots.toggle" #toggle="s"><slot name="toggle" v-bind="s" /></template>
      </GbTreeNode>
    </ul>
  </div>
</template>

<script setup>
  // Vista de arbol generica con carga diferida: pide los nodos raiz al montar
  // y, por cada nodo que se expande, vuelve a invocar `cargarNodos` pasandole
  // el nodo padre (null para la raiz). No asume forma de dato ni backend: el
  // consumidor resuelve `cargarNodos` como quiera (axios, fetch, un array
  // local, etc.) y devuelve la lista de hijos.
  import { computed, nextTick, onMounted, provide, ref, watch } from 'vue'
  import GbTreeNode from './GbTreeNode.vue'
  import { crearArbol } from '../arbol.js'

  const props = defineProps({
    // async (nodoPadre: object|null) => array de nodos. nodoPadre es null
    // para pedir el nivel raiz. Si cambia la funcion, el arbol se recarga.
    cargarNodos: { type: Function, required: true },
    // Campo que identifica de forma unica a cada nodo (para :key y seleccion).
    campoId: { type: String, default: 'id' },
    // Campo booleano que indica si el nodo tiene hijos (muestra el toggle de
    // expansion antes de cargar). Si el nodo no lo define, se asume true.
    campoTieneHijos: { type: String, default: 'tieneHijos' },
    textoCargando: { type: String, default: 'Cargando...' },
    textoVacio: { type: String, default: 'Sin elementos' },
    textoSinHijos: { type: String, default: 'Sin subelementos' },
    // Id del nodo resaltado, controlado desde fuera (null: ninguno). Sin la
    // prop, el arbol resalta el ultimo nodo elegido.
    idSeleccionado: { type: null, default: undefined },
  })
  const emit = defineEmits(['seleccionar', 'update:idSeleccionado'])

  const arbol = crearArbol({
    cargarNodos: () => props.cargarNodos,
    campoId: () => props.campoId,
    campoTieneHijos: () => props.campoTieneHijos,
  })
  const { raiz, refrescar, expandir } = arbol

  const idInterno = ref(undefined)
  const idActivo = computed(() => (props.idSeleccionado === undefined ? idInterno.value : props.idSeleccionado))
  const esSeleccionado = (nodo) => idActivo.value !== undefined && idActivo.value !== null && nodo[props.campoId] === idActivo.value

  function seleccionar(nodo) {
    idInterno.value = nodo[props.campoId]
    emit('update:idSeleccionado', nodo[props.campoId])
    emit('seleccionar', nodo)
  }

  // Un solo nodo entra en el orden de tabulacion: el ultimo enfocado, el seleccionado o el primero.
  const raizEl = ref(null)
  const claveFoco = ref(null)
  const claveTabulable = computed(() => {
    const lista = arbol.visibles.value
    const actual = lista.find((v) => v.clave === claveFoco.value) ?? lista.find((v) => esSeleccionado(v.nodo)) ?? lista[0]
    return actual?.clave
  })

  async function tecla(key, clave) {
    const resultado = arbol.tecla(key, clave)
    if (!resultado) return
    claveFoco.value = resultado.foco
    await nextTick()
    const posicion = arbol.visibles.value.findIndex((v) => v.clave === resultado.foco)
    raizEl.value?.querySelectorAll('[role="treeitem"]')[posicion]?.focus()
  }

  provide('gbTreeView', {
    leer: arbol.leer,
    claveDe: arbol.claveDe,
    tieneHijos: arbol.tieneHijos,
    alternar: arbol.alternar,
    seleccionar,
    esSeleccionado,
    claveTabulable: () => claveTabulable.value,
    fijarFoco: (clave) => { claveFoco.value = clave },
    // Devuelve si la tecla es de navegacion, para anular el desplazamiento de la pagina.
    tecla: (key, clave) => {
      const propia = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)
      if (propia) tecla(key, clave)
      return propia
    },
    campoId: () => props.campoId,
    textoCargando: () => props.textoCargando,
    textoSinHijos: () => props.textoSinHijos,
  })

  watch(() => props.cargarNodos, () => refrescar())

  defineExpose({ refrescar, expandir })

  onMounted(arbol.cargar)
</script>

<style scoped>
  .gb-tree-view {
    display: block;
  }

  .gb-tree-view__raiz {
    list-style: none;
    margin: 0;
    padding-left: 0;
  }

  .gb-tree-view__estado {
    color: var(--gb-tree-view-muted-color, #6c757d);
    font-size: 0.875rem;
    padding: 0.5rem;
  }

  .gb-tree-view__estado--error {
    color: var(--gb-tree-view-error-color, #dc3545);
  }
</style>
