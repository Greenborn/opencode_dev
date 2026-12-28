<script setup>
import { ModalContainer } from '@greenborn/vue-greenborn-modal-manager'
import '@greenborn/vue-greenborn-modal-manager/style.css'
import { GbTranscripcion } from '@greenborn/vue-greenborn-transcripcion/vue'
</script>

<template>
  <main>
    <h1>Transcripción de audio local</h1>
    <GbTranscripcion base-url="" />
  </main>
  <ModalContainer />
</template>

<style>
body { margin: 0; font: 14px/1.4 system-ui, sans-serif; }
main { box-sizing: border-box; display: flex; flex-direction: column; gap: 12px; height: 100vh; padding: 16px; }
main > .gb-transcripcion { flex: 1; min-height: 0; }
h1 { margin: 0; font: 600 20px system-ui, sans-serif; }
</style>
