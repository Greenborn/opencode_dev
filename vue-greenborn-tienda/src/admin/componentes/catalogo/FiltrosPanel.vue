<script setup>
import { reactive } from 'vue'

/** Texto, categoría y marca. Emite `filtrar` con solo los criterios elegidos. */
defineProps({
  categorias: { type: Array, required: true },
  marcas: { type: Array, required: true },
  prefijo: { type: String, default: 'filtro' },
})
const emit = defineEmits(['filtrar'])
const f = reactive({ q: '', categoria_id: '', marca_id: '' })

function filtrar() {
  emit('filtrar', Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '')))
}
</script>

<template>
  <form class="row g-2 align-items-end mb-3" role="search" @submit.prevent="filtrar">
    <div class="col-12 col-md">
      <label :for="`${prefijo}-q`" class="form-label small mb-0">Buscar (nombre o SKU)</label>
      <input :id="`${prefijo}-q`" v-model.trim="f.q" type="search" maxlength="100" class="form-control" />
    </div>
    <div class="col-6 col-md-3">
      <label :for="`${prefijo}-categoria`" class="form-label small mb-0">Categoría</label>
      <select :id="`${prefijo}-categoria`" v-model="f.categoria_id" class="form-select">
        <option value="">Todas</option>
        <option v-for="c in categorias" :key="c.id" :value="c.id">{{ c.etiqueta }}</option>
      </select>
    </div>
    <div class="col-6 col-md-3">
      <label :for="`${prefijo}-marca`" class="form-label small mb-0">Marca</label>
      <select :id="`${prefijo}-marca`" v-model="f.marca_id" class="form-select">
        <option value="">Todas</option>
        <option v-for="m in marcas" :key="m.id" :value="m.id">{{ m.nombre }}</option>
      </select>
    </div>
    <slot />
    <div class="col-auto"><button type="submit" class="btn btn-primary">Filtrar</button></div>
  </form>
</template>
