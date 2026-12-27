<script setup>
import { ref, computed } from 'vue';
import { GbImageViewer } from '@greenborn/vue-greenborn-image-viewer';
import { mapaAImagen, mascaraAImagen, crearMapa } from '@greenborn/profundidad-3d';
import { crearPar, disparidadEsperada, evaluarDisparidad } from '@greenborn/profundidad-3d/sintetico';
import { estado, aUrl } from '../estado.js';

const PESTANIAS = [
  ['originales', 'Originales'], ['bordes', 'Bordes'], ['rectificadas', 'Rectificadas'],
  ['disparidad', 'Disparidad'], ['profundidad', 'Profundidad'], ['error', 'Error'],
];
const GUIAS = 12;
const activa = ref('originales');
const visores = new Map();

const hayFoto = computed(() => estado.entradas.izquierda !== null || estado.entradas.derecha !== null);

/** Por cada ejemplo, el par sintético generado a otras medidas: generarlo cuesta. */
const verdades = new WeakMap();

/** El ejemplo a las medidas con las que se procesó (la calidad puede reducirlas). */
function verdadDe(ejemplo, ancho, alto) {
  if (ejemplo.profundidad.ancho === ancho && ejemplo.profundidad.alto === alto) return ejemplo;
  let par = verdades.get(ejemplo);
  if (par === undefined || par.profundidad.ancho !== ancho || par.profundidad.alto !== alto) {
    par = crearPar({ ...estado.entradas.ejemploDe, ancho, alto });
    verdades.set(ejemplo, par);
  }
  return par;
}

/** Verdad del ejemplo en el marco del resultado; null si no hay ejemplo o no es comparable. */
const comparacion = computed(() => {
  const r = estado.resultado, { ejemplo, intercambiadas } = estado.entradas;
  if (r === null || ejemplo === null) return null;
  // La verdad está referida a la izquierda de la escena, con desplazamiento horizontal.
  // Sin rectificar no hay `registro`: valen las opciones con que se procesó ('auto' es horizontal y directo).
  const { opciones } = estado.procesado;
  const invertido = r.registro === null ? opciones.orden === 'invertido' : r.registro.invertido;
  const eje = r.registro === null ? opciones.eje : r.registro.eje;
  if (invertido !== intercambiadas || eje === 'vertical') return null;
  const identidad = Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1);
  const rectificacion = r.registro === null ? { HI: identidad, HD: identidad } : r.registro;
  const esperada = disparidadEsperada(verdadDe(ejemplo, r.disparidad.ancho, r.disparidad.alto), rectificacion);
  const error = crearMapa(r.disparidad.ancho, r.disparidad.alto);
  for (let i = 0; i < error.datos.length; i++) {
    if (esperada.visible.datos[i] === 1) error.datos[i] = Math.abs(r.disparidad.datos[i] - esperada.disparidad.datos[i]);
  }
  return { error, metricas: evaluarDisparidad(r.disparidad, esperada.disparidad, esperada.visible) };
});

const pestanias = computed(() => PESTANIAS.filter(([id]) => id !== 'error' || comparacion.value !== null));
const actual = computed(() => (pestanias.value.some(([id]) => id === activa.value) ? activa.value : 'originales'));

function figura(titulo, imagen) {
  return { titulo, ancho: imagen.ancho, alto: imagen.alto, src: aUrl(imagen) };
}

const figuras = computed(() => {
  const r = estado.resultado, { izquierda, derecha } = estado.entradas;
  switch (actual.value) {
    case 'originales':
      return [['Izquierda', izquierda], ['Derecha', derecha]].filter(([, x]) => x !== null).map(([t, x]) => figura(t, x));
    case 'bordes': {
      const bordes = r === null ? estado.bordes : r.bordes;
      return bordes === null ? [] : [figura('Bordes (Canny)', mascaraAImagen(bordes, { fondo: 0x000000 }))];
    }
    case 'rectificadas':
      return r === null ? [] : [figura('Referencia', r.referencia), figura('Secundaria', r.secundaria)];
    case 'disparidad':
      return r === null ? [] : [
        figura('Disparidad medida', mapaAImagen(r.disparidad)), figura('Disparidad rellena', mapaAImagen(r.disparidadRellena))];
    case 'profundidad':
      return r === null ? [] : [figura('Profundidad (rojo: cerca)', mapaAImagen(r.profundidad, { invertir: true }))];
    case 'error':
      return [figura('Error de disparidad (0 a 3 px)', mapaAImagen(comparacion.value.error, { minimo: 0, maximo: 3 }))];
    default:
      return [];
  }
});

const porcentaje = x => `${(100 * x).toFixed(1)} %`;

function registrar(titulo, visor) {
  if (visor === null) visores.delete(titulo);
  else visores.set(titulo, visor);
}
function zoom(titulo, delta) {
  const visor = visores.get(titulo);
  if (delta === 0) visor.restablecerZoom();
  else visor.cambiarZoom(delta);
}
function rueda(titulo, evento) {
  visores.get(titulo).manejarRueda(evento);
}
function arrastrar(titulo, evento) {
  if (evento.ctrlKey) visores.get(titulo).iniciarPaneo(evento);
}
</script>

<template>
  <section v-if="hayFoto" class="panel">
    <h2>Mapas</h2>
    <div class="fila" role="tablist">
      <button v-for="[id, nombre] in pestanias" :key="id" type="button" role="tab" :data-pestania="id"
              :aria-pressed="actual === id" @click="activa = id">{{ nombre }}</button>
    </div>
    <p v-if="figuras.length === 0">Procesá las dos fotos para ver este mapa.</p>
    <div v-else class="visores">
      <figure v-for="f in figuras" :key="f.titulo">
        <figcaption>
          <span>{{ f.titulo }}</span>
          <span class="fila">
            <button type="button" aria-label="Alejar" @click="zoom(f.titulo, -0.5)">−</button>
            <button type="button" aria-label="Ajustar" @click="zoom(f.titulo, 0)">Ajustar</button>
            <button type="button" aria-label="Acercar" @click="zoom(f.titulo, 0.5)">+</button>
          </span>
        </figcaption>
        <div class="visor">
          <GbImageViewer :ref="v => registrar(f.titulo, v)" :src="f.src" :alt="f.titulo" :ancho="f.ancho" :alto="f.alto">
            <template #overlay>
              <svg class="capa" preserveAspectRatio="none" @wheel.prevent="rueda(f.titulo, $event)" @mousedown="arrastrar(f.titulo, $event)">
                <template v-if="actual === 'rectificadas'">
                  <line v-for="n in GUIAS - 1" :key="n" x1="0" x2="100%" :y1="`${(100 * n) / GUIAS}%`" :y2="`${(100 * n) / GUIAS}%`"
                        stroke="#22d3ee" stroke-width="1" opacity="0.8" />
                </template>
              </svg>
            </template>
          </GbImageViewer>
        </div>
      </figure>
    </div>
    <p v-if="actual === 'error' && comparacion !== null" class="metricas">
      <span>Densidad: {{ porcentaje(comparacion.metricas.densidad) }}</span>
      <span>Error &gt; 1 px: {{ porcentaje(comparacion.metricas.mal1) }}</span>
      <span>Error &gt; 2 px: {{ porcentaje(comparacion.metricas.mal2) }}</span>
      <span>Error medio: {{ comparacion.metricas.errorMedio.toFixed(2) }} px</span>
    </p>
  </section>
</template>
