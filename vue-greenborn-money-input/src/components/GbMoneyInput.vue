<template>
  <div class="gb-money-input" :class="$attrs.class" :style="$attrs.style">
    <span v-if="prefijo" :id="idPrefijo" class="gb-money-input__prefijo">{{ prefijo }}</span>
    <input
      ref="inputRef"
      class="gb-money-input__campo"
      type="text"
      inputmode="decimal"
      autocomplete="off"
      :id="id || undefined"
      :placeholder="placeholder"
      :disabled="disabled"
      :value="textoVisible"
      @input="onInput"
      @paste="onPaste"
      @focus="revisarEtiqueta"
      @blur="onBlur"
      @change="cambioPendiente = false"
      v-bind="atributosCampo($attrs)"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUpdated, getCurrentInstance } from 'vue'
import {
  normalizar,
  numeroACrudo,
  crudoANumero,
  formatear,
  posicionFormateada,
  resolverFormato,
  interpretarPegado,
  construir,
} from '../money.js'

defineOptions({ inheritAttrs: false })

const props = defineProps({
  // Se aceptan strings numéricos (columnas decimal): se emite el Number equivalente
  modelValue: { type: [Number, String, null], default: null },
  id: { type: String, default: '' },
  placeholder: { type: String, default: '0' },
  disabled: { type: Boolean, default: false },
  prefijo: { type: String, default: '$' },
  // Localización: de `locale` salen los separadores; los otros dos props los sobrescriben
  locale: { type: String, default: 'es-AR' },
  separadorMiles: { type: String, default: undefined },
  separadorDecimal: { type: String, default: undefined },
  decimales: { type: Number, default: 2 },
  // Sin valor: 'Monto' sólo si el input no tiene un <label> asociado
  ariaLabel: { type: String, default: '' },
  // Cantidad máxima de dígitos enteros. 0 = hasta donde Number es preciso (13 con 2 decimales).
  maxEnteros: { type: Number, default: 0 },
})

const emit = defineEmits(['update:modelValue'])

const inputRef = ref(null)
const idPrefijo = `gb-money-input-${getCurrentInstance().uid}-prefijo`
const hayEtiqueta = ref(false)

const formato = computed(() =>
  resolverFormato({
    locale: props.locale,
    separadorMiles: props.separadorMiles,
    separadorDecimal: props.separadorDecimal,
    decimales: props.decimales,
  })
)

// Los dígitos tipeados forman la parte entera; los decimales sólo se ingresan
// después del separador decimal. Ver el formato de `crudo` en money.js.
const crudo = ref('')
// El decimal actual se tipeó como separador de miles y puede volver a interpretarse así
let comaDePunto = false
let notificando = false
// Se pegó y el navegador todavía no emitió `change`
let cambioPendiente = false

const textoVisible = computed(() => formatear(crudo.value, formato.value))

watch(
  [() => props.modelValue, () => formato.value.decimales],
  ([nuevo, decimales], [, decimalesPrevios]) => {
    const numero = normalizar(nuevo, decimales)
    const cambiaronDecimales = decimalesPrevios !== undefined && decimales !== decimalesPrevios
    // No pisar lo que se está tipeando ("12," o "12,5") si representa el mismo número
    if (cambiaronDecimales || numero !== crudoANumero(crudo.value)) {
      crudo.value = numeroACrudo(numero, decimales)
      comaDePunto = false
    }
    // El modelo tiene que coincidir con lo mostrado
    if (nuevo !== undefined && numero !== nuevo) {
      if (numero === null && nuevo !== null && nuevo !== '') {
        console.warn('[GbMoneyInput] modelValue inválido o fuera de rango, se reemplaza por null:', nuevo)
      }
      emit('update:modelValue', numero)
    }
  },
  { immediate: true }
)

function revisarEtiqueta() {
  hayEtiqueta.value = Boolean(inputRef.value?.labels?.length)
}
onMounted(revisarEtiqueta)
onUpdated(revisarEtiqueta)

// Atributos y eventos van al <input>; class y style quedan en el contenedor
function atributosCampo(attrs) {
  const { class: _clase, style: _estilo, type: _tipo, value: _valor, ...resto } = attrs
  const porDefecto = !hayEtiqueta.value && !attrs['aria-labelledby'] ? 'Monto' : undefined
  resto['aria-label'] = props.ariaLabel ? props.ariaLabel : porDefecto
  const descripciones = [props.prefijo ? idPrefijo : null, attrs['aria-describedby']].filter(Boolean)
  resto['aria-describedby'] = descripciones.length ? descripciones.join(' ') : undefined
  return resto
}

// Deja el campo como estaba, con la selección previa a la edición
function rechazar(el, inicio, fin) {
  el.value = textoVisible.value
  el.setSelectionRange(inicio, fin)
  return false
}

// Aplica el texto editado y deja el cursor detrás de los mismos caracteres (sin contar puntos de miles)
function aplicar(el, texto, cursor, inicio, fin, opciones) {
  const resultado = construir(texto, cursor, {
    previo: crudo.value,
    maxEnteros: props.maxEnteros,
    comaDePunto: Boolean(opciones?.reinterpretar),
    formato: formato.value,
  })
  if (!resultado) return rechazar(el, inicio, fin)
  crudo.value = resultado.crudo
  if (!resultado.crudo.includes(',')) comaDePunto = false
  el.value = textoVisible.value
  const pos = posicionFormateada(el.value, resultado.cursor, formato.value)
  el.setSelectionRange(pos, pos)
  emit('update:modelValue', crudoANumero(resultado.crudo))
  return true
}

// Texto insertado de una vez (pegar, soltar, autocompletar) entre `inicio` y `fin`
function insertarBloque(el, bloque, inicio, fin) {
  let fragmento = interpretarPegado(bloque, formato.value)
  if (!fragmento) return rechazar(el, inicio, fin)
  fragmento = fragmento.replace(',', formato.value.decimal)
  const previo = textoVisible.value
  const antes = previo.slice(0, inicio)
  const texto = antes + fragmento + previo.slice(fin)
  const aplicado = aplicar(el, texto, antes.length + fragmento.length, inicio, fin)
  if (aplicado) comaDePunto = false
  return aplicado
}

// Un carácter tipeado
function tipear(el, caracter, inicio, fin) {
  const { miles, decimal } = formato.value
  // Punto, coma o separador de miles valen como decimal: el teclado numérico
  // y muchos móviles ofrecen sólo uno de ellos
  const esSeparador =
    caracter === decimal || caracter === '.' || caracter === ',' || (caracter === miles && !/\s/.test(miles))
  const esDigito = /^\d$/.test(caracter)
  if (!esDigito && !esSeparador) return rechazar(el, inicio, fin)
  if (esSeparador && !formato.value.decimales) return rechazar(el, inicio, fin)
  const previo = textoVisible.value
  const texto = previo.slice(0, inicio) + (esDigito ? caracter : decimal) + previo.slice(fin)
  if (aplicar(el, texto, inicio + 1, inicio, fin, { reinterpretar: esDigito && comaDePunto }) && esSeparador) {
    comaDePunto = caracter === miles
  }
}

function borrar(el, tipo, cursor) {
  const previo = textoVisible.value
  const inicio = cursor
  const fin = cursor + previo.length - el.value.length
  let texto = el.value
  // Borrar sólo un punto de miles no cambiaría nada: se borra el dígito contiguo
  if (previo.slice(inicio, fin) === formato.value.miles) {
    if (tipo.endsWith('Forward')) {
      texto = previo.slice(0, inicio) + previo.slice(fin + 1)
    } else {
      texto = previo.slice(0, inicio - 1) + previo.slice(fin)
      cursor = inicio - 1
    }
  }
  aplicar(el, texto, cursor, inicio, Math.max(inicio, fin))
}

function onInput(evento) {
  // Evento propio despachado tras pegar: el campo ya está actualizado
  if (notificando) return
  const el = evento.target
  const tipo = evento.inputType
  const previo = textoVisible.value
  if (el.value === previo) return

  // Autocompletado o asignación directa: se reemplaza todo el contenido
  if (!tipo || tipo === 'insertReplacementText') {
    if (el.value === '') aplicar(el, '', 0, 0, previo.length)
    else insertarBloque(el, el.value, 0, previo.length)
    return
  }
  if (tipo.startsWith('delete')) return borrar(el, tipo, el.selectionStart)
  if (tipo.startsWith('history')) {
    aplicar(el, el.value, el.selectionStart, 0, previo.length)
    return
  }

  // Inserción: tras soltar, el texto queda seleccionado; selectionEnd es su final
  const cursor = el.selectionEnd
  const fin = previo.length - (el.value.length - cursor)
  let insertado = evento.data
  if (insertado == null) insertado = evento.dataTransfer?.getData('text')
  if (!insertado) insertado = el.value.slice(commonPrefix(previo, el.value, cursor), cursor)
  const inicio = cursor - insertado.length
  if (insertado.length === 1) tipear(el, insertado, inicio, fin)
  else insertarBloque(el, insertado, inicio, fin)
}

function commonPrefix(a, b, maximo) {
  let i = 0
  while (i < maximo && i < a.length && a[i] === b[i]) i++
  return i
}

function onPaste(evento) {
  evento.preventDefault()
  const el = evento.target
  if (el.disabled || el.readOnly) return
  const pegado = (evento.clipboardData || window.clipboardData).getData('text')
  if (!insertarBloque(el, pegado, el.selectionStart, el.selectionEnd)) return
  // preventDefault suprime el input nativo: se notifica a los @input del consumidor
  notificando = true
  el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }))
  notificando = false
  cambioPendiente = true
}

function onBlur(evento) {
  comaDePunto = false
  // preventDefault al pegar hace que el navegador no emita `change` por sí solo
  if (cambioPendiente) evento.target.dispatchEvent(new Event('change', { bubbles: true }))
}

defineExpose({ focus: () => inputRef.value?.focus() })
</script>
