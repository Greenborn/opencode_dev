<script setup>
import { ref } from 'vue'
import { GbOcr } from '@greenborn/vue-greenborn-ocr/vue'
import { GbWebcamViewer } from '@greenborn/vue-greenborn-webcam-viewer'

const ocr = ref(null)
const webcam = ref(null)
const verWebcam = ref(false)
const aviso = ref('')

async function sacarFoto() {
  aviso.value = ''
  try {
    const foto = await webcam.value.capturarFoto()
    if (!foto) {
      aviso.value = 'Primero iniciá la cámara.'
      return
    }
    verWebcam.value = false
    await ocr.value.cargarImagen(foto)
  } catch (e) {
    console.error('sacarFoto:', e)
    aviso.value = 'No se pudo sacar la foto.'
  }
}
</script>

<template>
  <main>
    <h1>OCR experimental</h1>
    <GbOcr ref="ocr" base-url="" modelo="_caracteres">
      <template #origen>
        <button type="button" class="gb-ocr-boton" @click="verWebcam = !verWebcam">
          {{ verWebcam ? 'Cerrar cámara' : 'Usar cámara' }}
        </button>
      </template>
    </GbOcr>
    <section v-if="verWebcam" class="webcam">
      <GbWebcamViewer ref="webcam" auto-iniciar />
      <button type="button" class="gb-ocr-boton gb-ocr-boton-principal" @click="sacarFoto">Sacar foto y reconocer</button>
      <p v-if="aviso" role="alert">{{ aviso }}</p>
    </section>
  </main>
</template>

<style>
body { margin: 0; font: 14px/1.4 system-ui, sans-serif; }
main { position: relative; box-sizing: border-box; display: flex; flex-direction: column; gap: 12px; height: 100vh; padding: 16px; }
main > .gb-ocr { flex: 1; }
h1 { margin: 0; font: 600 20px system-ui, sans-serif; }
.webcam { position: absolute; top: 110px; left: 32px; z-index: 5; width: min(640px, calc(100% - 64px)); padding: 12px; background: #fff; border: 1px solid #9aa5b1; border-radius: 4px; box-shadow: 0 6px 24px rgb(0 0 0 / .25); }
</style>
