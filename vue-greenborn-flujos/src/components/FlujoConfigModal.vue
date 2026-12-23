<template>
  <form class="d-flex flex-column gap-3 overflow-auto" @submit.prevent="aplicar">
    <div v-if="error" class="alert alert-danger py-2 mb-0 small" role="alert">{{ error }}</div>
    <div data-help="flujos-config-nombre">
      <label class="form-label mb-1" for="flujo-nombre">Nombre <span class="text-danger">*</span></label>
      <input id="flujo-nombre" v-model="form.nombre" type="text" class="form-control" maxlength="150" />
    </div>
    <div data-help="flujos-config-descripcion">
      <label class="form-label mb-1" for="flujo-descripcion">Descripción</label>
      <textarea id="flujo-descripcion" v-model="form.descripcion" class="form-control" rows="3" maxlength="2000"></textarea>
    </div>
    <div class="form-check form-switch" data-help="flujos-config-activo">
      <input id="flujo-activo" v-model="form.activo" type="checkbox" class="form-check-input" />
      <label class="form-check-label" for="flujo-activo">Activo</label>
    </div>
  </form>
</template>

<script setup>
import { onBeforeUnmount, reactive, ref } from 'vue';

// Configuración propia del flujo. Recibe `valores`, aplicar(valores), cerrar() y _modalState.
const props = defineProps({
  parametros: { type: Object, required: true },
});

const form = reactive({ ...props.parametros.valores });
const error = ref(props.parametros.aviso ?? '');
const estado = props.parametros._modalState;

function aplicar() {
  if (!form.nombre.trim()) {
    error.value = 'El nombre es obligatorio';
    return;
  }
  props.parametros.aplicar({ ...form });
  props.parametros.cerrar();
}

estado.aplicar = aplicar;
onBeforeUnmount(() => {
  estado.aplicar = undefined;
});
</script>
