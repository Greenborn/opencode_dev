<template>
  <main class="demo">
    <h1>Demo · editor de imágenes</h1>
    <input type="file" accept="image/*" @change="cargarArchivo" />

    <GbImageEditor
      v-if="origen"
      :src="origen"
      @guardar="(dataUrl) => (resultado = dataUrl)"
      @cancelar="origen = ''"
    />

    <section v-if="resultado">
      <h2>Resultado</h2>
      <img :src="resultado" alt="Imagen editada" class="demo-resultado" />
    </section>
  </main>
</template>

<script setup>
import { ref } from 'vue'
import { GbImageEditor } from '../src/index.js'

const origen = ref('')
const resultado = ref('')

function cargarArchivo(evento) {
  const archivo = evento.target.files?.[0]
  if (!archivo) return
  const lector = new FileReader()
  lector.onload = () => {
    origen.value = lector.result
    resultado.value = ''
  }
  lector.readAsDataURL(archivo)
}
</script>

<style>
body { font-family: system-ui, sans-serif; margin: 0; padding: 24px; }
.demo-resultado { max-width: 100%; border: 1px solid #ced4da; margin-top: 8px; }
</style>
