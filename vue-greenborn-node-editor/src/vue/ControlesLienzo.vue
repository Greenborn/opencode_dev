<script setup>
// Controles opcionales del lienzo. Autónomo: recibe `controlesDe`, que es el
// lienzo (ref de GrafoLienzo o resultado de useLienzo) con los métodos
// zoomRueda(deltaY, punto), ajustarVista() y restablecerVista().
import '../styles/controles-lienzo.css'

const props = defineProps({
  controlesDe: {
    type: Object,
    required: true,
    validator: (c) => {
      const ok = c !== null && typeof c === 'object' &&
        typeof c.zoomRueda === 'function' &&
        typeof c.ajustarVista === 'function' &&
        typeof c.restablecerVista === 'function'
      if (!ok) console.error('ControlesLienzo: controlesDe requiere zoomRueda, ajustarVista y restablecerVista')
      return ok
    },
  },
  // Punto (coordenadas del lienzo) sobre el que se acerca o aleja.
  centro: { type: Object, default: () => ({ x: 0, y: 0 }) },
  etiquetas: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['acercar', 'alejar', 'ajustar', 'restablecer'])

const textos = {
  acercar: 'Acercar',
  alejar: 'Alejar',
  ajustar: 'Ajustar vista',
  restablecer: 'Restablecer vista',
}
function texto(clave) {
  return Object.prototype.hasOwnProperty.call(props.etiquetas, clave) ? props.etiquetas[clave] : textos[clave]
}

function acercar() {
  props.controlesDe.zoomRueda(-1, props.centro)
  emit('acercar')
}
function alejar() {
  props.controlesDe.zoomRueda(1, props.centro)
  emit('alejar')
}
function ajustar() {
  props.controlesDe.ajustarVista()
  emit('ajustar')
}
function restablecer() {
  props.controlesDe.restablecerVista()
  emit('restablecer')
}
</script>

<template>
  <div class="gb-ne-controles" role="group" :aria-label="'Controles del lienzo'">
    <button type="button" class="gb-ne-controles__boton" data-accion="acercar"
      :aria-label="texto('acercar')" :title="texto('acercar')" @click="acercar">+</button>
    <button type="button" class="gb-ne-controles__boton" data-accion="alejar"
      :aria-label="texto('alejar')" :title="texto('alejar')" @click="alejar">−</button>
    <button type="button" class="gb-ne-controles__boton" data-accion="ajustar"
      :aria-label="texto('ajustar')" :title="texto('ajustar')" @click="ajustar">⤢</button>
    <button type="button" class="gb-ne-controles__boton" data-accion="restablecer"
      :aria-label="texto('restablecer')" :title="texto('restablecer')" @click="restablecer">⟲</button>
  </div>
</template>
