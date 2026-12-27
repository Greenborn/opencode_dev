<script setup>
import { watchEffect, onBeforeUnmount } from 'vue';
import { estado, cancelar, destruir, procesar } from './estado.js';
import EntradaImagenes from './componentes/EntradaImagenes.vue';
import PanelParametros from './componentes/PanelParametros.vue';
import PanelMapas from './componentes/PanelMapas.vue';
import PanelModelo from './componentes/PanelModelo.vue';
import Ayuda from './componentes/Ayuda.vue';

const ETAPAS = {
  registro: 'Buscando coincidencias', rectificacion: 'Rectificando', bordes: 'Detectando bordes',
  estereo: 'Calculando disparidad', refinado: 'Refinando', malla: 'Armando el modelo',
};

const AVISOS = {
  ORDEN_AMBIGUO: 'No está claro cuál foto es la izquierda. Si la profundidad se ve al revés, usá el orden contrario.',
  RECTIFICACION_POBRE: 'Las fotos no se alinean bien: puede haber zonas erróneas.',
  POCO_DESFASE: 'Hay poca diferencia de profundidad o poco desfase entre las fotos: la profundidad será imprecisa. '
    + 'Si la escena tiene relieve, mové más la cámara.',
  FOCAL_ASUMIDA: 'No se conoce la distancia focal: la profundidad es relativa.',
  COBERTURA_BAJA: 'Solo se pudo medir una parte chica de la imagen (zonas lisas o repetitivas).',
  PROFUNDIDAD_VACIA: 'No se pudo calcular ninguna profundidad. Revisá el orden de las fotos.',
};

watchEffect(() => {
  let valor = 'listo';
  if (estado.ocupado) valor = 'procesando';
  else if (estado.error !== null) valor = 'error';
  else if (estado.resultado !== null) valor = 'terminado';
  document.documentElement.dataset.estado = valor;
});

function usarOrdenContrario() {
  estado.opciones.orden = estado.resultado.registro.invertido ? 'directo' : 'invertido';
  procesar();
}

onBeforeUnmount(destruir);
</script>

<template>
  <header class="cabecera">
    <h1>Profundidad 3D</h1>
    <p>Bordes con una foto; profundidad y modelo 3D con dos fotos desfasadas. Todo se calcula en tu equipo.</p>
  </header>
  <main>
    <EntradaImagenes />
    <PanelParametros />

    <section v-if="estado.ocupado" class="panel progreso" aria-live="polite">
      <template v-if="estado.progreso !== null">
        <span>{{ ETAPAS[estado.progreso.etapa] }}… {{ Math.round(estado.progreso.fraccion * 100) }} %</span>
        <progress :value="estado.progreso.fraccion" max="1" />
        <button type="button" data-accion="cancelar" @click="cancelar">Cancelar</button>
      </template>
      <span v-else>Generando el ejemplo…</span>
    </section>

    <p v-if="estado.error !== null" class="mensaje error" role="alert">{{ estado.error }}</p>
    <ul v-if="estado.resultado !== null && estado.resultado.avisos.length > 0" class="mensaje aviso">
      <li v-for="aviso in estado.resultado.avisos" :key="aviso.codigo">
        {{ AVISOS[aviso.codigo] }}
        <button v-if="aviso.codigo === 'ORDEN_AMBIGUO'" type="button" @click="usarOrdenContrario">Usar el orden contrario</button>
      </li>
    </ul>

    <PanelMapas />
    <PanelModelo />
    <Ayuda />
  </main>
</template>
