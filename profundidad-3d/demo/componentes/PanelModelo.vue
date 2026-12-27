<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
import * as THREE from 'three';
import { crearVisor } from '@greenborn/profundidad-3d/visor';
import { exportarPLY, exportarOBJ, exportarGLB } from '@greenborn/profundidad-3d/exportar';
import { codificarImagen, descargar } from '@greenborn/profundidad-3d/navegador';
import { estado, informarError, textoDeError } from '../estado.js';

const MODOS = [['malla', 'Malla'], ['alambre', 'Alambre'], ['puntos', 'Puntos']];
const contenedor = ref(null);
const modo = ref('malla');
const falloVisor = ref(null);
const vacio = ref(false);
const exportando = ref(false);
let visor = null;
let parMostrado = null;

function mostrar(resultado) {
  if (visor === null || resultado === null) return;
  vacio.value = resultado.malla.indices.length === 0;
  if (vacio.value) return;
  try {
    // Con el mismo par (cambio de parámetros) se mantiene la vista que eligió el usuario.
    visor.mostrar(resultado.malla, { modo: modo.value, textura: resultado.textura, conservarVista: parMostrado === estado.par });
    parMostrado = estado.par;
  } catch (error) {
    informarError(error);
  }
}

function cambiarModo(nuevo) {
  modo.value = nuevo;
  if (vacio.value) return;
  try {
    visor.cambiarModo(nuevo);
  } catch (error) {
    informarError(error);
  }
}

async function exportar(formato) {
  const { malla, textura } = estado.resultado;
  exportando.value = true;
  try {
    if (formato === 'ply') {
      descargar(exportarPLY(malla), 'modelo.ply', 'application/octet-stream');
      return;
    }
    const imagen = await codificarImagen(textura, { nombre: 'modelo.jpg' });
    if (formato === 'glb') {
      descargar(exportarGLB(malla, { textura: imagen }), 'modelo.glb', 'model/gltf-binary');
      return;
    }
    const { obj, mtl } = exportarOBJ(malla, { nombre: 'modelo', textura: imagen });
    descargar(obj, 'modelo.obj', 'model/obj');
    descargar(mtl, 'modelo.mtl', 'model/mtl');
    descargar(imagen.bytes, imagen.nombre, imagen.tipo);
  } catch (error) {
    informarError(error);
  } finally {
    exportando.value = false;
  }
}

/** El visor se recupera solo; la demo quita su error. El evento no burbujea: se escucha en la fase de captura. */
function alRestaurarContexto() {
  console.log('[demo] se restauró el contexto WebGL');
  falloVisor.value = null;
}

onMounted(() => {
  contenedor.value.addEventListener('webglcontextrestored', alRestaurarContexto, true);
  try {
    visor = crearVisor({ THREE, contenedor: contenedor.value, alFallar: error => { falloVisor.value = textoDeError(error); } });
  } catch (error) {
    informarError(error);
  }
});
onBeforeUnmount(() => {
  contenedor.value.removeEventListener('webglcontextrestored', alRestaurarContexto, true);
  if (visor !== null) visor.destruir();
  visor = null;
});

// 'post': el panel ya está visible y el contenedor tiene tamaño.
watch(() => estado.resultado, mostrar, { flush: 'post' });
</script>

<template>
  <section v-show="estado.resultado !== null" class="panel">
    <h2>Modelo 3D</h2>
    <div class="fila">
      <button v-for="[id, nombre] in MODOS" :key="id" type="button" :data-modo="id" :aria-pressed="modo === id"
              :disabled="falloVisor !== null" @click="cambiarModo(id)">{{ nombre }}</button>
      <button type="button" data-accion="reiniciar" :disabled="falloVisor !== null" @click="visor.reiniciarVista()">Reiniciar vista</button>
    </div>
    <p v-if="falloVisor !== null" class="mensaje error" role="alert">{{ falloVisor }}</p>
    <p v-if="vacio" class="mensaje aviso">El modelo quedó vacío: no hay superficie con profundidad suficiente.</p>
    <!-- Con la malla vacía se oculta: el visor todavía tiene el modelo anterior. -->
    <div v-show="!vacio" ref="contenedor" class="lienzo-3d" data-visor />
    <p v-if="estado.resultado !== null" class="metricas">
      <span>{{ estado.resultado.malla.posiciones.length / 3 }} vértices</span>
      <span>{{ estado.resultado.malla.indices.length / 3 }} triángulos</span>
      <span>{{ estado.resultado.calibracion.metrica ? 'Profundidad métrica' : 'Profundidad relativa' }}</span>
      <span>{{ (estado.resultado.tiempos.total / 1000).toFixed(1) }} s</span>
    </p>
    <div class="fila" style="margin-top: 8px">
      <span>Descargar:</span>
      <button v-for="formato in ['ply', 'obj', 'glb']" :key="formato" type="button" :data-descarga="formato"
              :disabled="exportando || vacio" @click="exportar(formato)">{{ formato.toUpperCase() }}</button>
    </div>
  </section>
</template>
