<script setup>
import { ref, computed, markRaw, onBeforeUnmount } from 'vue';
import { combinarOpciones, aGris, redimensionar, medidasParaLado } from '@greenborn/profundidad-3d';
import { detectarBordes, umbralesAutomaticos } from '@greenborn/profundidad-3d/bordes';
import { aProfundidad, crearMalla, focalDesde35mm } from '@greenborn/profundidad-3d/malla';
import { estado, calcularBordes, procesar, textoDeError } from '../estado.js';

const CALIDADES = [[480, 'Rápida (480 px)'], [640, 'Media (640 px)'], [960, 'Alta (960 px)']];
const EJES = [['auto', 'Automático'], ['horizontal', 'Horizontal'], ['vertical', 'Vertical']];
const ORDENES = [['auto', 'Automático'], ['directo', 'Directo'], ['invertido', 'Invertido']];
const DIAGONAL_35MM = 43.267;

const fallo = ref(null);
let cuadro = 0;                    // recálculo pendiente
const pendiente = { bordes: false };

const o = computed(() => estado.opciones);
const foto = computed(() => (estado.entradas.izquierda === null ? estado.entradas.derecha : estado.entradas.izquierda));
const completas = computed(() => estado.entradas.izquierda !== null && estado.entradas.derecha !== null);
const metrica = computed(() => o.value.focalPx !== null && o.value.lineaBase !== null);
const focalMm = computed(() => {
  if (o.value.focalPx === null || foto.value === null) return '';
  return Number(((o.value.focalPx * DIAGONAL_35MM) / Math.hypot(foto.value.ancho, foto.value.alto)).toFixed(1));
});

function informar(error) {
  console.log('[demo] parámetros', error);
  fallo.value = textoDeError(error);
}

/** Aplica el cambio solo si las opciones resultantes son válidas. `cambiar` modifica una copia. */
function aplicar(cambiar) {
  const copia = JSON.parse(JSON.stringify(estado.opciones));
  try {
    cambiar(copia);
    Object.assign(estado.opciones, combinarOpciones(copia));
    fallo.value = null;
    return true;
  } catch (error) {
    informar(error);
    return false;
  }
}

const aNumero = texto => (texto.trim() === '' ? NaN : Number(texto));
const aNumeroONulo = texto => (texto.trim() === '' ? null : Number(texto));

/** Bordes de la referencia rectificada, sin el contorno de las zonas sin foto. */
function bordesDelResultado(resultado) {
  const { bordes } = detectarBordes(aGris(resultado.referencia), { ...estado.opciones.bordes });
  if (resultado.registro === null) return bordes;
  const { ancho, alto, datos } = bordes;
  const valida = resultado.valida.datos;
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const i = y * ancho + x;
      if (datos[i] === 0) continue;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(alto - 1, y + 1); yy++) {
        for (let xx = Math.max(0, x - 1); xx <= Math.min(ancho - 1, x + 1); xx++) {
          if (valida[yy * ancho + xx] === 0) datos[i] = 0;
        }
      }
    }
  }
  return bordes;
}

/** Rehace profundidad y malla (y los bordes si cambiaron) desde `disparidadRellena`, sin repetir el estéreo. */
function rehacer() {
  cuadro = 0;
  const conBordes = pendiente.bordes;
  pendiente.bordes = false;
  const r = estado.resultado;
  if (r === null) {
    if (conBordes) calcularBordes();
    return;
  }
  try {
    const { focalPx: focalFoto, lineaBase } = estado.opciones;
    const conocida = focalFoto !== null;
    // Sin focal se vuelve a la que dio procesarPar, no a la última que haya puesto el usuario.
    const focalPx = conocida ? focalFoto * (r.referencia.ancho / foto.value.ancho) : estado.procesado.focalPx;
    const { cx, cy } = r.calibracion;
    const bordes = conBordes ? bordesDelResultado(r) : r.bordes;
    const { profundidad, metrica: esMetrica } = aProfundidad(r.disparidadRellena,
      { focalPx: conocida ? focalPx : null, lineaBase, relacion: estado.opciones.profundidad.relacion });
    const malla = crearMalla({
      profundidad, disparidad: r.disparidadRellena, imagen: r.referencia, focalPx, cx, cy, bordes,
    }, { ...estado.opciones.malla });
    // Los avisos que dependen de la focal y la línea base se vuelven a evaluar.
    const avisos = r.avisos.filter(a => a.codigo !== 'FOCAL_ASUMIDA' && a.codigo !== 'PROFUNDIDAD_VACIA');
    if (!conocida) avisos.push({ codigo: 'FOCAL_ASUMIDA', detalle: { focalPx } });
    if (!profundidad.datos.some(Number.isFinite)) {
      avisos.push({ codigo: 'PROFUNDIDAD_VACIA', detalle: { metrica: esMetrica, pixeles: profundidad.datos.length } });
    }
    estado.resultado = markRaw({
      ...r, bordes, profundidad, malla, avisos,
      calibracion: { focalPx, cx, cy, lineaBase, metrica: esMetrica, focalAsumida: !conocida },
    });
  } catch (error) {
    informar(error);
  }
}

/** Agrupa los cambios de un mismo cuadro: un control deslizante emite muchos seguidos. */
function programar({ bordes = false } = {}) {
  if (bordes) pendiente.bordes = true;
  if (cuadro === 0) cuadro = requestAnimationFrame(rehacer);
}
onBeforeUnmount(() => cancelAnimationFrame(cuadro));

function cambiarBorde(clave, texto) {
  if (aplicar(c => { c.bordes[clave] = aNumero(texto); })) programar({ bordes: true });
}

function umbralAutomatico() {
  try {
    let imagen;
    if (estado.resultado !== null) imagen = estado.resultado.referencia;
    else {
      const { ancho, alto } = medidasParaLado(foto.value.ancho, foto.value.alto, estado.opciones.ladoMaximo);
      imagen = redimensionar(foto.value, ancho, alto);
    }
    const { magnitud } = detectarBordes(aGris(imagen), { ...estado.opciones.bordes });
    const { umbralBajo, umbralAlto } = umbralesAutomaticos(magnitud);
    if (aplicar(c => Object.assign(c.bordes, { umbralBajo: Math.round(umbralBajo), umbralAlto: Math.round(umbralAlto) }))) {
      programar({ bordes: true });
    }
  } catch (error) {
    informar(error);
  }
}

function cambiarProfundidad(cambiar) {
  if (aplicar(cambiar)) programar();
}

function cambiarFocal(texto) {
  cambiarProfundidad(c => {
    c.focalPx = texto.trim() === '' ? null : focalDesde35mm(Number(texto), foto.value.ancho, foto.value.alto);
  });
}

function cambiarRangoManual(manual) {
  const rango = estado.resultado === null ? { dispMin: 0, numDisp: 64 } : estado.resultado.rango;
  aplicar(c => Object.assign(c.estereo, manual ? { dispMin: rango.dispMin, numDisp: rango.numDisp } : { dispMin: null, numDisp: null }));
}

function restablecer() {
  const { ejemplo } = estado.entradas;
  const ok = aplicar(c => {
    Object.assign(c, combinarOpciones());
    // En un ejemplo, la calibración por defecto es la del par.
    if (ejemplo !== null) Object.assign(c, { focalPx: ejemplo.focalPx, lineaBase: ejemplo.lineaBase });
  });
  if (ok) programar({ bordes: true });
}
</script>

<template>
  <section class="panel parametros">
    <h2>Parámetros</h2>
    <p v-if="fallo !== null" class="mensaje error" role="alert">No se aplicó el cambio. {{ fallo }}</p>

    <fieldset :disabled="estado.ocupado">
      <details data-grupo="bordes">
        <summary>Bordes</summary>
        <div class="grilla">
        <label>Suavizado (sigma): {{ o.bordes.sigma }}
          <input type="range" min="0" max="5" step="0.1" data-campo="sigma" :value="o.bordes.sigma"
                 @input="cambiarBorde('sigma', $event.target.value)">
        </label>
        <label>Umbral bajo: {{ o.bordes.umbralBajo }}
          <input type="range" min="0" max="500" step="1" data-campo="umbralBajo" :value="o.bordes.umbralBajo"
                 @input="cambiarBorde('umbralBajo', $event.target.value); $event.target.value = o.bordes.umbralBajo">
        </label>
        <label>Umbral alto: {{ o.bordes.umbralAlto }}
          <input type="range" min="0" max="500" step="1" data-campo="umbralAlto" :value="o.bordes.umbralAlto"
                 @input="cambiarBorde('umbralAlto', $event.target.value); $event.target.value = o.bordes.umbralAlto">
        </label>
        <button type="button" data-accion="automatico" :disabled="foto === null" @click="umbralAutomatico">Automático</button>
        </div>
      </details>

      <details data-grupo="profundidad" open>
        <summary>Profundidad y modelo</summary>
        <div class="grilla">
        <label>Exageración: {{ o.profundidad.relacion }}
          <input type="range" min="1.2" max="12" step="0.2" data-campo="relacion" :value="o.profundidad.relacion" :disabled="metrica"
                 @input="cambiarProfundidad(c => { c.profundidad.relacion = aNumero($event.target.value); })">
          <small v-if="metrica">Con focal y línea base la profundidad es métrica; vaciá la línea base para exagerarla.</small>
        </label>
        <label>Focal equivalente en 35 mm
          <input type="number" min="1" step="any" data-campo="focal" placeholder="desconocida" :value="focalMm"
                 :disabled="foto === null" @change="cambiarFocal($event.target.value)">
        </label>
        <label>Línea base (distancia entre las dos tomas)
          <input type="number" min="0.000001" step="any" data-campo="lineaBase" placeholder="desconocida" :value="o.lineaBase"
                 @change="cambiarProfundidad(c => { c.lineaBase = aNumeroONulo($event.target.value); })">
        </label>
        <label>Paso de la malla (px)
          <input type="number" min="1" step="1" data-campo="paso" :value="o.malla.paso"
                 @change="cambiarProfundidad(c => { c.malla.paso = aNumero($event.target.value); })">
        </label>
        <label>Corte entre superficies (disparidad)
          <input type="number" min="0.05" step="0.05" data-campo="corte" :value="o.malla.corte"
                 @change="cambiarProfundidad(c => { c.malla.corte = aNumero($event.target.value); })">
        </label>
        <small>Al cambiar estos valores, la vista 3D conserva el giro y el zoom.</small>
        </div>
      </details>

      <details data-grupo="estereo">
        <summary>Estéreo</summary>
        <div class="grilla">
        <label>Calidad
          <select data-campo="ladoMaximo" :value="o.ladoMaximo" @change="aplicar(c => { c.ladoMaximo = Number($event.target.value); })">
            <option v-for="[v, t] in CALIDADES" :key="v" :value="v">{{ t }}</option>
          </select>
        </label>
        <label>Eje del desplazamiento
          <select data-campo="eje" :value="o.eje" @change="aplicar(c => { c.eje = $event.target.value; })">
            <option v-for="[v, t] in EJES" :key="v" :value="v">{{ t }}</option>
          </select>
        </label>
        <label>Orden de las fotos
          <select data-campo="orden" :value="o.orden" @change="aplicar(c => { c.orden = $event.target.value; })">
            <option v-for="[v, t] in ORDENES" :key="v" :value="v">{{ t }}</option>
          </select>
        </label>
        <label class="casilla">
          <input type="checkbox" data-campo="rectificar" :checked="o.rectificar"
                 @change="aplicar(c => { c.rectificar = $event.target.checked; })"> Rectificar
        </label>
        <label class="casilla">
          <input type="checkbox" data-campo="rangoManual" :checked="o.estereo.dispMin !== null"
                 @change="cambiarRangoManual($event.target.checked)"> Rango de disparidad manual
        </label>
        <template v-if="o.estereo.dispMin !== null">
          <label>Disparidad mínima
            <input type="number" step="1" data-campo="dispMin" :value="o.estereo.dispMin"
                   @change="aplicar(c => { c.estereo.dispMin = aNumero($event.target.value); })">
          </label>
          <label>Cantidad de disparidades
            <input type="number" min="1" step="1" data-campo="numDisp" :value="o.estereo.numDisp"
                   @change="aplicar(c => { c.estereo.numDisp = aNumero($event.target.value); })">
          </label>
        </template>
        <label>P1 (cambios suaves)
          <input type="number" min="0" step="1" data-campo="P1" :value="o.estereo.P1"
                 @change="aplicar(c => { c.estereo.P1 = aNumero($event.target.value); })">
        </label>
        <label>P2 (saltos)
          <input type="number" min="0" step="1" data-campo="P2" :value="o.estereo.P2"
                 @change="aplicar(c => { c.estereo.P2 = aNumero($event.target.value); })">
        </label>
        <label class="casilla">
          <input type="checkbox" data-campo="rellenar" :checked="o.refinado.rellenar"
                 @change="aplicar(c => { c.refinado.rellenar = $event.target.checked; })"> Rellenar huecos
        </label>
        <label class="casilla">
          <input type="checkbox" data-campo="mediana" :checked="o.refinado.mediana"
                 @change="aplicar(c => { c.refinado.mediana = $event.target.checked; })"> Mediana guiada
        </label>
        <button type="button" class="principal" data-accion="aplicar-estereo" :disabled="!completas" @click="fallo = null; procesar()">
          Aplicar y procesar
        </button>
        </div>
      </details>

      <button type="button" data-accion="restablecer" @click="restablecer">Restablecer</button>
    </fieldset>
  </section>
</template>

<style scoped>
fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
details { border: 1px solid #333840; border-radius: 6px; padding: 0 10px; }
.grilla { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px 16px; padding-bottom: 10px; }
summary { min-height: 40px; line-height: 40px; cursor: pointer; }
label { display: flex; flex-direction: column; gap: 4px; flex: 1 1 220px; min-width: 0; }
label.casilla { flex-direction: row; align-items: center; min-height: 40px; }
input[type="number"] {
  min-height: 40px; width: 100%; padding: 0 8px; font: inherit; color: inherit;
  background: #2c3138; border: 1px solid #474e58; border-radius: 6px;
}
input[type="range"] { width: 100%; min-height: 32px; }
small { color: #a8adb4; width: 100%; }
.grilla > button { align-self: flex-end; }
.parametros > fieldset > button { align-self: flex-start; }
</style>
