<template>
  <div class="flujo-barra">
    <div class="flujo-barra__grupo" role="toolbar" aria-label="Herramientas del editor">
      <button
        v-for="boton in botones"
        :key="boton.accion"
        type="button"
        :class="['btn btn-sm flujo-barra__boton', boton.clase, { 'flujo-barra__zoom': boton.soloEscritorio }]"
        :disabled="!estado.acciones || boton.deshabilitado"
        :title="boton.texto"
        :aria-label="boton.texto"
        :data-accion="boton.accion"
        :data-help="`flujos-editor-${boton.accion}`"
        @click="ejecutar(boton.accion)"
      >
        <IconoFlujo :nombre="boton.accion" />
        <span v-if="boton.etiqueta" class="flujo-barra__etiqueta">{{ boton.etiqueta }}</span>
      </button>
    </div>
    <div class="flujo-barra__grupo flujo-barra__fin">
      <button type="button" class="btn btn-sm btn-secondary flujo-barra__boton" data-help="flujos-editor-cancelar" @click="parametros.cerrar()">
        Cancelar
      </button>
      <button
        type="button"
        class="btn btn-sm btn-success flujo-barra__boton"
        data-help="flujos-editor-guardar"
        :disabled="estado.guardando || estado.sinGrafo"
        @click="ejecutar('guardar')"
      >
        {{ estado.guardando ? 'Guardando...' : 'Guardar' }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import IconoFlujo from './IconoFlujo.vue';

// Pie del modal del editor: todos los botones en una fila (en pantallas angostas, Cancelar y Guardar
// bajan a una segunda). Invoca las acciones que registra el cuerpo en `_modalState`.
const props = defineProps({
  parametros: { type: Object, required: true },
});

const estado = computed(() => props.parametros._modalState);

const botones = computed(() => [
  { accion: 'configurar', texto: 'Configuración del flujo', etiqueta: 'Configuración', clase: 'btn-info' },
  { accion: 'agregar', texto: 'Agregar nodo', etiqueta: 'Agregar', clase: 'btn-success' },
  { accion: 'deshacer', texto: 'Deshacer', clase: 'btn-outline-secondary', deshabilitado: !estado.value.puedeDeshacer },
  { accion: 'rehacer', texto: 'Rehacer', clase: 'btn-outline-secondary', deshabilitado: !estado.value.puedeRehacer },
  { accion: 'quitarSeleccion', texto: 'Cancelar selección', clase: 'btn-secondary', deshabilitado: !estado.value.haySeleccion },
  { accion: 'editarNodo', texto: 'Editar datos del nodo', clase: 'btn-warning', deshabilitado: !estado.value.puedeEditarNodo },
  { accion: 'eliminar', texto: 'Eliminar selección', clase: 'btn-danger', deshabilitado: !estado.value.haySeleccion },
  { accion: 'alejar', texto: 'Alejar', clase: 'btn-outline-secondary', soloEscritorio: true },
  { accion: 'acercar', texto: 'Acercar', clase: 'btn-outline-secondary', soloEscritorio: true },
  { accion: 'ajustar', texto: 'Ajustar vista', clase: 'btn-outline-secondary' },
]);

function ejecutar(accion) {
  estado.value.acciones?.[accion]();
}
</script>

<style scoped>
.flujo-barra {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
}

.flujo-barra__grupo {
  display: flex;
  gap: 0.25rem;
}

.flujo-barra__fin {
  margin-left: auto;
}

.flujo-barra__boton {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  min-width: 2.25rem;
  min-height: 2.25rem;
}

/* En pantallas angostas los botones quedan solo con ícono y se reparten el ancho. */
@media (max-width: 991.98px) {
  .flujo-barra__etiqueta {
    display: none;
  }
}

@media (max-width: 767.98px) {
  .flujo-barra {
    padding: 0.35rem;
    padding-bottom: max(0.35rem, env(safe-area-inset-bottom));
  }

  .flujo-barra__grupo:first-child {
    width: 100%;
    gap: 2px;
  }

  .flujo-barra__grupo:first-child .flujo-barra__boton {
    flex: 1 1 0;
    min-width: 0;
    padding-inline: 0;
    min-height: 2.75rem;
  }

  /* El zoom se hace con dos dedos. */
  .flujo-barra__zoom {
    display: none !important;
  }
}
</style>
