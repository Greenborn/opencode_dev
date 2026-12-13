<script setup>
// Texto dibujado con una variante. La fuente se baja recién cuando el texto entra en pantalla.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cssFamilia } from '../utils/biblioteca.js'

const props = defineProps({
  biblioteca: { type: Object, required: true },
  variante: { type: Object, required: true },
  texto: { type: String, required: true },
})

const raiz = ref(null)
const estado = ref('espera')
let visible = false
let observador = null

async function cargar() {
  const { variante } = props
  estado.value = 'cargando'
  let final = 'lista'
  try {
    await props.biblioteca.cargar(variante, { retener: false })
  } catch (error) {
    console.log(`[fuentes] Sin vista previa de "${variante.familia}":`, error.message)
    final = 'error'
  }
  if (variante.id === props.variante.id) estado.value = final
}

onMounted(() => {
  observador = new IntersectionObserver((entradas) => {
    const antes = visible
    visible = entradas.at(-1).isIntersecting
    // También al volver a entrar: pudo descartarse por haber demasiadas muestras.
    if (visible && !antes) cargar()
  }, { rootMargin: '150px' })
  observador.observe(raiz.value)
})
onBeforeUnmount(() => observador?.disconnect())
watch(() => props.variante.id, () => { if (visible) cargar() })
</script>

<template>
  <span
    ref="raiz"
    class="gb-fuentes__muestra"
    :class="`gb-fuentes__muestra--${estado}`"
    :style="{ fontFamily: estado === 'lista' ? cssFamilia(variante.familia) : null, fontWeight: variante.peso, fontStyle: variante.estilo }"
    :title="estado === 'error' ? 'No se pudo mostrar esta fuente' : null"
  >{{ texto }}</span>
</template>
