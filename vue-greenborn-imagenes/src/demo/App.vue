<script setup>
import { onMounted, ref } from 'vue'
import { usePantalla } from '../index.js'

const props = defineProps({ accessToken: { type: Object, required: true } })
const pantalla = usePantalla()
const imagenes = ref([])
const anchos = ref({})

onMounted(async () => {
  try {
    imagenes.value = await (await fetch('/api/demo')).json()
  } catch (error) {
    console.error('[demo] No se pudieron consultar las imágenes:', error)
  }
})

function alternarSesion() {
  // App recibe el ref como prop: se escribe en el objeto original.
  props.accessToken.value = props.accessToken.value ? null : 'demo'
}
</script>

<template>
  <main>
    <h1>GbImagen</h1>
    <p>
      Pantalla: <b id="pantalla">{{ pantalla.ancho }} px × {{ pantalla.densidad }}</b>
      <button type="button" @click="alternarSesion">{{ accessToken.value ? 'Cerrar sesión' : 'Iniciar sesión' }}</button>
    </p>

    <template v-if="imagenes.length">
      <h2>Ancho completo, solo con el id</h2>
      <GbImagen :imagen="imagenes[0].id" alt="Imagen pública" prioritaria @carga="anchos.completa = $event.ancho" />
      <p>Miniatura: {{ anchos.completa }} px</p>

      <h2>Un tercio de pantalla: pública, con permiso y sin permiso</h2>
      <div class="grilla">
        <div v-for="imagen in imagenes" :key="imagen.id">
          <GbImagen :imagen="imagen" :alt="imagen.nombre" :fraccion="1 / 3" @carga="anchos[imagen.id] = $event.ancho" />
          <p>{{ imagen.nombre }}: {{ anchos[imagen.id] }} px</p>
        </div>
      </div>
    </template>
  </main>
</template>

<style>
body { margin: 0; font-family: system-ui, sans-serif; }
main { padding: 1rem; }
.grilla { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; }
</style>
