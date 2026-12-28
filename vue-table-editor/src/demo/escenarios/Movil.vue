<template>
  <Guia titulo="Vista móvil (tarjetas) y modo oscuro">
    <li>El recuadro es un marco de 390 px: la misma tabla se ve como tarjetas (primera columna = título, resto etiqueta/valor, acciones debajo).</li>
    <li>Tocá tarjetas y el control de selección: <code>rowSelected</code> se ve dentro del visor del marco.</li>
    <li>En tarjetas no hay fila de filtros ni encabezados para ordenar. Marcá "Modo oscuro" arriba: revisá toolbar, tarjetas, paginador, distintivos y editor, acá y en los demás escenarios. Las tarjetas deben ser legibles.</li>
    <li>En escritorio (abajo) la misma configuración se ve como tabla. La edición inline no aplica en tarjetas.</li>
  </Guia>
  <iframe :key="String(oscuro)" class="marco-movil" title="Vista móvil" :src="`?marco=1&oscuro=${oscuro ? 1 : 0}#/movil-contenido`"></iframe>
  <h4>Misma tabla a ancho completo</h4>
  <div class="caja"><MovilContenido /></div>
</template>

<script setup>
import Guia from '../Guia.vue'
import MovilContenido from './MovilContenido.vue'

defineProps({ oscuro: Boolean })
</script>
