<script setup>
import { ref } from 'vue'
import GbMoneyInput from '../components/GbMoneyInput.vue'

const monto = ref(1234.5)
const montoUs = ref(1234.5)
</script>

<template>
  <div style="font-family: sans-serif; max-width: 480px; margin: 24px auto;">
    <h1 style="font-size: 1.1rem;">vue-greenborn-money-input demo</h1>
    <label for="ar">es-AR (por defecto)</label>
    <GbMoneyInput id="ar" v-model="monto" />
    <p id="valor-ar">Valor numérico: {{ monto }}</p>
    <label for="us">en-US</label>
    <GbMoneyInput id="us" v-model="montoUs" locale="en-US" prefijo="US$" />
    <p id="valor-us">Valor numérico: {{ montoUs }}</p>
  </div>
</template>
