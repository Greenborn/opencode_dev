<script setup>
import { ref } from 'vue'
import GbCuitInput from '../components/GbCuitInput.vue'

const cuit = ref('20123456786')
</script>

<template>
  <div style="font-family: sans-serif; max-width: 480px; margin: 24px auto;">
    <h1 style="font-size: 1.1rem;">vue-greenborn-cuit-input demo</h1>
    <GbCuitInput v-model="cuit" />
    <p>Valor emitido: {{ cuit }}</p>
  </div>
</template>
