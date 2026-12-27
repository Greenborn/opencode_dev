<template>
  <div class="list-group overflow-auto" data-help="flujos-agregar-opciones">
    <button
      v-for="tipo in parametros.tipos ?? TIPOS_NODO"
      :key="tipo.tipo"
      type="button"
      class="list-group-item list-group-item-action py-3"
      :data-tipo="tipo.tipo"
      @click="elegir(tipo)"
    >
      <strong class="d-block">{{ tipo.titulo }}</strong>
      <span class="small text-secondary">{{ tipo.descripcion }}</span>
    </button>
  </div>
</template>

<script setup>
import { TIPOS_NODO } from '../tiposNodo.js';

// Selector del tipo de nodo a agregar. Recibe elegir(tipo) y cerrar().
const props = defineProps({
  parametros: { type: Object, required: true },
});

function elegir(tipo) {
  props.parametros.cerrar();
  props.parametros.elegir(tipo);
}
</script>
