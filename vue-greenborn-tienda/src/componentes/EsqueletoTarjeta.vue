<script setup>
/** Marcador de carga con las mismas cajas que `TarjetaProducto`, para no saltar al llegar los datos. */
import { useTienda } from '../core/contexto.js'

const { config } = useTienda()
</script>

<template>
  <div class="card h-100 tienda-tarjeta" aria-hidden="true">
    <span class="tienda-esqueleto__bloque tienda-esqueleto__imagen"></span>
    <div class="card-body d-flex flex-column p-2 p-sm-3">
      <div class="tienda-tarjeta__marca"><span class="tienda-esqueleto__bloque w-50">&nbsp;</span></div>
      <div class="tienda-tarjeta__nombre">
        <span class="tienda-esqueleto__bloque w-100">&nbsp;</span>
        <span class="tienda-esqueleto__bloque w-75">&nbsp;</span>
      </div>
      <div class="mb-2">
        <div class="tienda-tarjeta__precio"><span class="tienda-esqueleto__bloque w-75">&nbsp;</span></div>
        <div v-if="config.precios.mostrarSinImpuestos" class="tienda-tarjeta__dato">
          <span class="tienda-esqueleto__bloque w-100">&nbsp;</span>
        </div>
      </div>
      <span class="tienda-esqueleto__bloque tienda-tarjeta__accion mt-auto"></span>
    </div>
  </div>
</template>
