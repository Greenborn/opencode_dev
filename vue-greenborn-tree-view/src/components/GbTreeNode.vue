<template>
  <li
    class="gb-tree-view__nodo"
    role="treeitem"
    :aria-level="nivel + 1"
    :aria-expanded="tieneHijosNodo ? abierto : undefined"
    :aria-selected="esSeleccionado"
    :tabindex="arbol.claveTabulable() === clave ? 0 : -1"
    @focusin="onFoco"
    @keydown="onTecla">
    <div
      class="gb-tree-view__fila"
      :class="{ 'gb-tree-view__fila--seleccionado': esSeleccionado }"
      @click="arbol.seleccionar(nodo)">
      <span class="gb-tree-view__toggle" aria-hidden="true" @click.stop="arbol.alternar(nodo, clave)">
        <slot name="toggle" :nodo="nodo" :abierto="abierto" :tiene-hijos="tieneHijosNodo">
          <i
            v-if="tieneHijosNodo"
            class="gb-tree-view__icono"
            :class="abierto ? 'gb-tree-view__icono--abierto' : 'gb-tree-view__icono--cerrado'"></i>
          <i v-else class="gb-tree-view__icono gb-tree-view__icono--hoja"></i>
        </slot>
      </span>
      <span class="gb-tree-view__contenido">
        <slot name="nodo" :nodo="nodo" :nivel="nivel" :abierto="abierto" :seleccionado="esSeleccionado">
          {{ nodo.label ?? nodo.name ?? nodo.nombre ?? nodo[arbol.campoId()] }}
        </slot>
      </span>
    </div>

    <ul v-if="abierto" class="gb-tree-view__hijos" role="group">
      <li v-if="estado.cargando && estado.hijos === null" role="none" class="gb-tree-view__estado gb-tree-view__estado--hijo">{{ arbol.textoCargando() }}</li>
      <li v-if="estado.error" role="none" class="gb-tree-view__estado gb-tree-view__estado--hijo gb-tree-view__estado--error">{{ estado.error }}</li>
      <li v-else-if="estado.hijos?.length === 0" role="none" class="gb-tree-view__estado gb-tree-view__estado--hijo">{{ arbol.textoSinHijos() }}</li>
      <GbTreeNode
        v-for="hijo in estado.hijos ?? []"
        :key="hijo[arbol.campoId()]"
        :nodo="hijo"
        :clave="arbol.claveDe(clave, hijo)"
        :nivel="nivel + 1">
        <template v-if="$slots.nodo" #nodo="s"><slot name="nodo" v-bind="s" /></template>
        <template v-if="$slots.toggle" #toggle="s"><slot name="toggle" v-bind="s" /></template>
      </GbTreeNode>
    </ul>
  </li>
</template>

<script setup>
  // Nodo recursivo de GbTreeView. No se exporta desde el paquete: se usa
  // siempre a traves de GbTreeView, que guarda el estado y lo provee.
  import { computed, inject } from 'vue'

  const props = defineProps({
    nodo: { type: Object, required: true },
    clave: { type: String, required: true },
    nivel: { type: Number, default: 0 },
  })

  const arbol = inject('gbTreeView')
  const estado = computed(() => arbol.leer(props.clave))
  // Si el nodo no informa el campo (p.ej. el backend no precalculo si tiene
  // hijos), se asume expandible: al abrirlo se intenta cargar y, si no trae
  // nada, se muestra "Sin subelementos" en lugar de ocultar el toggle.
  const tieneHijosNodo = computed(() => arbol.tieneHijos(props.nodo))
  const abierto = computed(() => tieneHijosNodo.value && estado.value.abierto)
  const esSeleccionado = computed(() => arbol.esSeleccionado(props.nodo))

  // Los eventos burbujean por los nodos ancestros: solo responde el nodo más cercano.
  const esPropio = (e) => e.target.closest('[role="treeitem"]') === e.currentTarget

  function onFoco(e) {
    if (esPropio(e)) arbol.fijarFoco(props.clave)
  }

  function onTecla(e) {
    if (!esPropio(e) || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.target.closest('input, textarea, select, [contenteditable]')) return
    if (e.key === 'Enter' || e.key === ' ') {
      // Un control dentro del slot resuelve Enter/Espacio por sí mismo.
      if (e.target !== e.currentTarget) return
      e.preventDefault()
      arbol.seleccionar(props.nodo)
    } else if (arbol.tecla(e.key, props.clave)) {
      e.preventDefault()
    }
  }
</script>

<style scoped>
  .gb-tree-view__nodo {
    list-style: none;
  }

  .gb-tree-view__hijos {
    list-style: none;
    margin: 0;
    padding-left: 1.25rem;
  }

  .gb-tree-view__fila {
    display: flex;
    align-items: center;
    padding: 0.2rem 0.35rem;
    border-radius: 0.25rem;
    cursor: pointer;
  }

  .gb-tree-view__nodo:focus {
    outline: none;
  }

  .gb-tree-view__nodo:focus-visible > .gb-tree-view__fila {
    outline: 2px solid var(--gb-tree-view-focus-color, #0d6efd);
    outline-offset: -2px;
  }

  .gb-tree-view__fila:hover {
    background-color: var(--gb-tree-view-hover-bg, #f1f3f5);
  }

  .gb-tree-view__fila--seleccionado {
    background-color: var(--gb-tree-view-selected-bg, #cfe2ff);
  }

  .gb-tree-view__toggle {
    width: 1.25rem;
    display: inline-flex;
    justify-content: center;
    color: var(--gb-tree-view-toggle-color, #6c757d);
  }

  .gb-tree-view__icono::before {
    content: '';
    display: inline-block;
    width: 0.55rem;
    height: 0.55rem;
    border-right: 2px solid currentColor;
    border-bottom: 2px solid currentColor;
  }

  .gb-tree-view__icono--cerrado::before {
    transform: rotate(-45deg) translate(-1px, -1px);
  }

  .gb-tree-view__icono--abierto::before {
    transform: rotate(45deg);
  }

  .gb-tree-view__icono--hoja::before {
    width: 0.3rem;
    height: 0.3rem;
    border-radius: 50%;
    border: none;
    background: currentColor;
    transform: none;
  }

  .gb-tree-view__contenido {
    flex: 1;
  }

  .gb-tree-view__estado {
    color: var(--gb-tree-view-muted-color, #6c757d);
    font-size: 0.875rem;
    padding: 0.35rem 0.5rem;
  }

  .gb-tree-view__estado--hijo {
    padding-left: 1.25rem;
  }

  .gb-tree-view__estado--error {
    color: var(--gb-tree-view-error-color, #dc3545);
  }
</style>
