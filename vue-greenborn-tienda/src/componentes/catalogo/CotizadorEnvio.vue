<script setup>
import { computed, ref, useId, watch } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { formatearPrecio } from '../../core/formato.js'

/** items: [{ variante_id, cantidad }]; codigoPostal con v-model:codigo-postal. 'seleccionar' emite la opción de envío (o null si dejó de estar disponible). */
const props = defineProps({ items: { type: Array, required: true }, codigoPostal: { type: String, default: '' } })
const emit = defineEmits(['update:codigoPostal', 'seleccionar'])
const { http, config } = useTienda()
const id = useId()

const cp = ref(props.codigoPostal)
const opciones = ref(null)
const elegida = ref(null)
const cargando = ref(false)
const error = ref('')
let ultima = 0

const lineas = computed(() => props.items.map((i) => ({ variante_id: i.variante_id, cantidad: i.cantidad })))

watch(() => props.codigoPostal, (v) => { cp.value = v })

function escribir(evento) {
  cp.value = evento.target.value
  emit('update:codigoPostal', cp.value)
}

async function cotizar() {
  const codigo = cp.value.trim()
  const pedido = ++ultima
  error.value = ''
  if (codigo === '') {
    opciones.value = null
    error.value = 'Ingresá tu código postal.'
    return
  }
  cargando.value = true
  try {
    const data = await http.post('/envios/cotizar', { codigo_postal: codigo, items: lineas.value })
    if (pedido !== ultima) return
    opciones.value = data
    if (elegida.value !== null) {
      const misma = data.find((o) => o.metodo_codigo === elegida.value)
      if (!misma) elegida.value = null
      emit('seleccionar', misma ? misma : null)
    }
  } catch (e) {
    console.error('[tienda] no se pudo cotizar el envío:', e)
    if (pedido !== ultima) return
    opciones.value = null
    error.value = e.errores && e.errores.codigo_postal ? e.errores.codigo_postal : e.message
  } finally {
    if (pedido === ultima) cargando.value = false
  }
}

// Con otros productos o cantidades el costo puede cambiar.
watch(() => JSON.stringify(lineas.value), () => { if (opciones.value !== null) cotizar() })

function elegir(opcion) {
  elegida.value = opcion.metodo_codigo
  emit('seleccionar', opcion)
}

const costo = (o) => {
  if (o.costo_cent === null) return 'A convenir'
  return o.costo_cent === 0 ? 'Gratis' : formatearPrecio(o.costo_cent, config.region)
}
</script>

<template>
  <div class="tienda-cotizador">
    <label :for="`${id}-cp`" class="form-label fw-semibold">Calculá el envío</label>
    <div class="input-group" style="max-width: 20rem">
      <input :id="`${id}-cp`" :value="cp" type="text" class="form-control" placeholder="Código postal" maxlength="10"
        autocomplete="postal-code" :aria-invalid="error !== ''" @input="escribir" @keydown.enter.prevent="cotizar" />
      <button type="button" class="btn btn-outline-primary" :disabled="cargando" @click="cotizar">Calcular</button>
    </div>
    <div role="status" aria-live="polite">
      <p v-if="cargando" class="small text-body-secondary mt-2 mb-0">Calculando…</p>
      <p v-if="error" class="small text-danger mt-2 mb-0">{{ error }}</p>
      <p v-else-if="opciones && opciones.length === 0" class="small mt-2 mb-0">No hay formas de entrega para ese código postal.</p>
    </div>
    <ul v-if="opciones && opciones.length" class="list-group mt-2">
      <li v-for="o in opciones" :key="o.metodo_codigo" class="list-group-item">
        <label class="d-flex gap-2 align-items-start mb-0">
          <input type="radio" class="form-check-input flex-shrink-0" :name="`${id}-envio`" :value="o.metodo_codigo"
            :checked="elegida === o.metodo_codigo" @change="elegir(o)" />
          <span class="flex-grow-1">
            <span class="d-flex flex-wrap justify-content-between gap-2">
              <span>{{ o.metodo_nombre }}<template v-if="o.zona_nombre"> ({{ o.zona_nombre }})</template></span>
              <strong>{{ costo(o) }}</strong>
            </span>
            <span v-if="o.plazo_texto" class="d-block small text-body-secondary">{{ o.plazo_texto }}</span>
            <span v-if="o.direccion_retiro" class="d-block small text-body-secondary">{{ o.direccion_retiro }}</span>
            <span v-if="o.instrucciones" class="d-block small text-body-secondary">{{ o.instrucciones }}</span>
          </span>
        </label>
      </li>
    </ul>
  </div>
</template>
