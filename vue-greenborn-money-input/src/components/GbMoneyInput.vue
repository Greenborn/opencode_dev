<template>
  <div class="gb-money-input">
    <span v-if="prefijo" class="gb-money-input__prefijo" aria-hidden="true">{{ prefijo }}</span>
    <input
      ref="inputRef"
      class="gb-money-input__campo"
      type="text"
      inputmode="decimal"
      autocomplete="off"
      :id="id"
      :placeholder="placeholder"
      :disabled="disabled"
      :aria-label="ariaLabel"
      :value="textoVisible"
      @input="onInput"
      @paste="onPaste"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'

const props = defineProps({
  modelValue: { type: [Number, null], default: null },
  id: { type: String, default: '' },
  placeholder: { type: String, default: '0' },
  disabled: { type: Boolean, default: false },
  prefijo: { type: String, default: '$' },
  ariaLabel: { type: String, default: 'Monto' },
  // Cantidad máxima de dígitos enteros (antes de la coma). 0 = sin límite.
  maxEnteros: { type: Number, default: 0 },
})

const emit = defineEmits(['update:modelValue'])

const inputRef = ref(null)

// Los dígitos tipeados forman la parte entera; los decimales sólo se ingresan
// después de escribir la coma. El texto se guarda sin separadores de miles ("1234,5").
const crudo = ref(numeroACrudo(props.modelValue))

function numeroACrudo(valor) {
  if (valor === null || valor === undefined || !Number.isFinite(Number(valor)) || Number(valor) < 0) return ''
  return Number(valor).toFixed(2).replace('.', ',')
}

function crudoANumero(texto) {
  if (!texto) return null
  return Number(texto.replace(',', '.'))
}

// Deja dígitos y una sola coma, con hasta 2 decimales
function limpiar(texto) {
  const [entera, ...resto] = texto.replace(/[^\d,]/g, '').split(',')
  const sinCeros = entera.replace(/^0+(?=\d)/, '')
  if (!resto.length) return sinCeros
  return `${sinCeros || '0'},${resto.join('').slice(0, 2)}`
}

function formatear(texto) {
  const [entera, decimal] = texto.split(',')
  const miles = entera.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return decimal === undefined ? miles : `${miles},${decimal}`
}

const textoVisible = computed(() => formatear(crudo.value))

watch(
  () => props.modelValue,
  (nuevo) => {
    // No pisar lo que se está tipeando ("12," o "12,5") si representa el mismo número
    if (nuevo !== crudoANumero(crudo.value)) crudo.value = numeroACrudo(nuevo)
  }
)

// Aplica el texto editado y deja el cursor detrás de los mismos caracteres (sin contar puntos de miles)
function aplicar(el, texto, cursor) {
  const nuevo = limpiar(texto)
  if (props.maxEnteros && nuevo.split(',')[0].length > props.maxEnteros) {
    cursor -= texto.length - el.dataset.previo.length
    el.value = el.dataset.previo
    el.setSelectionRange(cursor, cursor)
    return
  }
  let restantes = texto.slice(0, cursor).replace(/[^\d,]/g, '').length
  if (nuevo.startsWith('0,') && texto.replace(/[^\d,]/g, '').startsWith(',') && restantes) restantes++
  crudo.value = nuevo
  el.value = textoVisible.value
  let pos = 0
  while (pos < el.value.length && restantes > 0) {
    if (el.value[pos] !== '.') restantes--
    pos++
  }
  el.setSelectionRange(pos, pos)
  emit('update:modelValue', crudoANumero(nuevo))
}

function onInput(evento) {
  const el = evento.target
  el.dataset.previo = textoVisible.value
  let texto = el.value
  const cursor = el.selectionStart
  // El punto del teclado numérico se toma como coma decimal
  if (evento.data === '.') texto = texto.slice(0, cursor - 1) + ',' + texto.slice(cursor)
  // No se admite una segunda coma
  if (texto.split(',').length > 2) {
    el.value = textoVisible.value
    el.setSelectionRange(cursor - 1, cursor - 1)
    return
  }
  aplicar(el, texto, cursor)
}

function onPaste(evento) {
  evento.preventDefault()
  const el = evento.target
  let pegado = (evento.clipboardData || window.clipboardData).getData('text').replace(/[^\d.,]/g, '')
  if (!pegado) return
  // "15.50" se interpreta como decimal; "1.500" como mil quinientos
  if (!pegado.includes(',')) pegado = pegado.replace(/\.(\d{1,2})$/, ',$1')
  pegado = pegado.replace(/\./g, '')
  el.dataset.previo = textoVisible.value
  const inicio = el.value.slice(0, el.selectionStart) + pegado
  aplicar(el, inicio + el.value.slice(el.selectionEnd), inicio.length)
}

defineExpose({ focus: () => inputRef.value?.focus() })
</script>
