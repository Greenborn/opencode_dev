<script setup>
import { ref, computed } from 'vue';
import { ESCENAS, VARIANTES } from '@greenborn/profundidad-3d/sintetico';
import { estado, cargarArchivo, cargarEjemplo, intercambiar, procesar, aUrl } from '../estado.js';

const LADOS = [['izquierda', 'Foto izquierda'], ['derecha', 'Foto derecha']];
const escena = ref(ESCENAS[0]);
const variante = ref(VARIANTES[0]);
const sobre = ref('');

const vistas = {
  izquierda: computed(() => aUrl(estado.entradas.izquierda)),
  derecha: computed(() => aUrl(estado.entradas.derecha)),
};
const completas = computed(() => estado.entradas.izquierda !== null && estado.entradas.derecha !== null);

function elegir(lado, evento) {
  const [archivo] = evento.target.files;
  evento.target.value = '';     // permite volver a elegir el mismo archivo
  if (archivo !== undefined) cargarArchivo(lado, archivo);
}

async function soltar(lado, evento) {
  sobre.value = '';
  const [primero, segundo] = evento.dataTransfer.files;
  if (primero === undefined) return;
  await cargarArchivo(lado, primero);
  // Dos archivos juntos llenan las dos zonas.
  if (segundo !== undefined) await cargarArchivo(lado === 'izquierda' ? 'derecha' : 'izquierda', segundo);
}
</script>

<template>
  <section class="panel">
    <h2>Fotos</h2>
    <div class="zonas">
      <label v-for="[lado, titulo] in LADOS" :key="lado" class="zona" :class="{ sobre: sobre === lado }"
             @dragover.prevent="sobre = lado" @dragleave="sobre = ''" @drop.prevent="soltar(lado, $event)">
        <strong>{{ titulo }}</strong>
        <img v-if="vistas[lado].value !== null" :src="vistas[lado].value" :alt="titulo">
        <small v-if="estado.entradas[lado] !== null">
          {{ estado.entradas.nombres[lado] }} — {{ estado.entradas[lado].ancho }} × {{ estado.entradas[lado].alto }}
        </small>
        <small v-else>Elegí o arrastrá una imagen</small>
        <input type="file" accept="image/*" :data-lado="lado" @change="elegir(lado, $event)">
      </label>
    </div>
    <div class="fila">
      <button type="button" class="principal" data-accion="procesar" :disabled="!completas || estado.ocupado" @click="procesar">Procesar</button>
      <button type="button" data-accion="intercambiar" :disabled="!completas || estado.ocupado" @click="intercambiar">Intercambiar</button>
    </div>
    <div class="fila" style="margin-top: 12px">
      <span>Ejemplo:</span>
      <select v-model="escena" aria-label="Escena" data-campo="escena">
        <option v-for="e in ESCENAS" :key="e" :value="e">{{ e }}</option>
      </select>
      <select v-model="variante" aria-label="Variante" data-campo="variante">
        <option v-for="v in VARIANTES" :key="v" :value="v">{{ v }}</option>
      </select>
      <button type="button" data-accion="ejemplo" :disabled="estado.ocupado" @click="cargarEjemplo(escena, variante)">Cargar ejemplo</button>
    </div>
  </section>
</template>
