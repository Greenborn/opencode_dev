<script setup>
import { ref } from 'vue'
import GbBarChart from '../components/GbBarChart.vue'

const dias = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const simple = [{ name: 'Precios cargados', color: '#16a34a', values: [10, 25, 18, 40, 32, 55, 48] }]

const meses = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']
const variacion = [2.4, -1.1, 3.8, 0.6, -2.7, 1.9]
const conSigno = [{
  name: 'Variación intermensual (%)',
  values: variacion,
  colors: variacion.map((v) => (v >= 0 ? '#2e9e5b' : '#d64545')),
}]

const agrupadas = [
  { name: 'Aperturas', color: '#0d6efd', values: [10, 25, 18, 40, 32, 55, 48] },
  { name: 'Clicks', color: '#dc3545', values: [4, 9, 7, 15, 12, 20, 18] },
]

const ultimo = ref('(sin interacción)')
function onClick(e) { ultimo.value = `click: ${e.label} = ${e.value}` }
function onDblclick(e) { ultimo.value = `doble click: ${e.label} = ${e.value}` }
function tooltip({ texto, index }) { return [texto, `Productos comparados: ${(index + 1) * 120}`] }

const vacio = ref(false)
</script>

<template>
  <div style="font-family: sans-serif; max-width: 640px; margin: 24px auto;">
    <h1 style="font-size: 1.1rem;">vue-greenborn-bar-chart demo</h1>

    <h2 style="font-size: 0.95rem;">Serie simple con valores</h2>
    <GbBarChart :series="vacio ? [] : simple" :labels="dias" mostrar-valores titulo="Simple" />

    <h2 style="font-size: 0.95rem;">Color por barra, negativos, tooltip y eventos</h2>
    <GbBarChart
      :series="conSigno" :labels="meses" y-sufijo="%" :y-decimales="1" :tooltip="tooltip"
      @click="onClick" @dblclick="onDblclick" titulo="Variación"
    />
    <p style="font-size: 0.85rem;">{{ ultimo }}</p>

    <h2 style="font-size: 0.95rem;">Barras agrupadas</h2>
    <GbBarChart :series="agrupadas" :labels="dias" titulo="Agrupadas" />

    <p><button @click="vacio = !vacio">Alternar estado vacío (primer gráfico)</button></p>
  </div>
</template>
