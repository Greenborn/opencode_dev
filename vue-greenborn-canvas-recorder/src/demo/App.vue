<script setup>
import { ref, watch } from 'vue'
import GbCanvasRecorder from '../components/GbCanvasRecorder.vue'

const path = ref('orbitas.html')
const formato = ref('mp4')
const modo = ref('cuadros')
// El modo captura no admite gif.
watch(modo, (valor) => {
  if (valor === 'captura' && formato.value === 'gif') formato.value = 'mp4'
})
const eventos = ref([])
const anotar = (nombre, detalle = '') => eventos.value.push(`${nombre} ${detalle}`.trim())
</script>

<template>
  <main>
    <h1>vue-greenborn-canvas-recorder</h1>
    <p>
      <label>Path <input v-model.lazy="path" /></label>
      <label>Formato
        <select v-model="formato">
          <option>mp4</option><option>webm</option><option :disabled="modo === 'captura'">gif</option>
        </select>
      </label>
      <label>Modo
        <select v-model="modo"><option>cuadros</option><option>captura</option></select>
      </label>
    </p>
    <GbCanvasRecorder
      :path="path"
      :formato="formato"
      :modo="modo"
      :duracion="4"
      :ancho="960"
      :alto="540"
      api-base="/api/canvas-recorder"
      @cargada="anotar('cargada')"
      @inicio="anotar('inicio')"
      @lista="(g) => anotar('lista', `${g.nombre} ${g.cuadros} cuadros ${Math.round(g.blob.size / 1024)} KB`)"
      @descargada="anotar('descargada')"
      @cancelada="anotar('cancelada')"
      @error="(e) => anotar('error', e.codigo)"
    />
    <pre>{{ eventos.join('\n') }}</pre>
  </main>
</template>

<style>
body { margin: 0; background: #171b22; color: #d7dce3; font-family: system-ui, sans-serif; }
main { max-width: 760px; margin: 0 auto; padding: 24px 16px; }
h1 { font-size: 1.3rem; }
label { margin-right: 16px; }
</style>
