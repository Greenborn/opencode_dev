<script setup>
// Acciones válidas del pedido: transiciones que informa el back, pago manual, reembolso y notas.
import { computed, reactive, ref } from 'vue'
import { GbMoneyInput } from '@greenborn/vue-greenborn-money-input'
import '@greenborn/vue-greenborn-money-input/style.css'
import { useTienda } from '../../../core/contexto.js'
import { useAvisos } from '../../../core/avisos.js'
import { ETIQUETAS_ESTADO } from '../../../componentes/EstadoPedido.vue'
import { useEnvio, errorFormulario } from '../catalogo/formulario.js'
import ErroresFormulario from '../catalogo/ErroresFormulario.vue'
import { claveNueva, precio, vacioANulo } from './util.js'

const props = defineProps({ pedido: { type: Object, required: true } })
const emit = defineEmits(['cambiado'])
const { http, sso, config } = useTienda()
const avisos = useAvisos()
const { enviando, error, enviar } = useEnvio('no se pudo actualizar el pedido')

const cambio = reactive({ detalle: '', reponer_stock: false, seguimiento_codigo: '', seguimiento_url: '' })
const nota = reactive({ nota: '', visible_cliente: false })
const reembolso = reactive({ monto: null, motivo: '' })
const clave = ref(null)

const gestiona = computed(() => sso.tienePermiso('tienda_pedidos.gestionar'))
const nombre = (estado) => (Object.hasOwn(ETIQUETAS_ESTADO, estado) ? ETIQUETAS_ESTADO[estado][0] : estado)
const COBRADOS = ['aprobado', 'reembolso_parcial', 'reembolsado', 'contracargo']
const puedeConfirmarPago = computed(() => sso.tienePermiso('tienda_pagos.confirmar')
  && !['cancelado', 'expirado'].includes(props.pedido.estado)
  && !props.pedido.pagos.some((p) => COBRADOS.includes(p.estado))
  && props.pedido.pagos.some((p) => p.proveedor !== 'mercado_pago'))
const puedeConsultarMp = computed(() => sso.tienePermiso('tienda_pagos.confirmar')
  && props.pedido.pagos.some((p) => p.proveedor === 'mercado_pago' && p.orden_externa_id))
const consultarMp = () => ejecutar(() => http.post(ruta('consultar-pago'), {}), 'Pedido actualizado con los datos de Mercado Pago')
const reembolsable = computed(() => props.pedido.pagos
  .filter((p) => ['aprobado', 'reembolso_parcial'].includes(p.estado))
  .reduce((mayor, p) => Math.max(mayor, p.monto_cent - p.reembolsado_cent), 0))
const puedeReembolsar = computed(() => sso.tienePermiso('tienda_pagos.reembolsar') && reembolsable.value > 0)

const ruta = (sufijo) => `/admin/pedidos/${props.pedido.id}/${sufijo}`

async function ejecutar(operacion, mensaje) {
  const bien = await enviar(operacion)
  if (bien) avisos.exito(mensaje)
  // Ante un error el pedido pudo cambiar en el servidor: siempre se vuelve a leer.
  emit('cambiado')
  return bien
}

function transicionar(hacia) {
  const cuerpo = { hacia, detalle: vacioANulo(cambio.detalle) }
  if (hacia === 'cancelado') cuerpo.reponer_stock = cambio.reponer_stock
  if (hacia === 'enviado') {
    cuerpo.seguimiento_codigo = vacioANulo(cambio.seguimiento_codigo)
    cuerpo.seguimiento_url = vacioANulo(cambio.seguimiento_url)
  }
  avisos.confirmar({
    titulo: 'Cambiar estado',
    texto: `¿Pasar el pedido ${props.pedido.codigo} a "${nombre(hacia)}"?`,
    peligro: hacia === 'cancelado',
    alConfirmar: async () => {
      if (await ejecutar(() => http.post(ruta('transicion'), cuerpo), 'Estado actualizado')) cambio.detalle = ''
    },
  })
}

function confirmarPago() {
  avisos.confirmar({
    titulo: 'Confirmar pago',
    texto: `¿Confirmar que se cobró el pedido ${props.pedido.codigo} por ${precio(props.pedido.total_cent, config.region)}?`,
    alConfirmar: () => ejecutar(() => http.post(ruta('confirmar-pago'), {}), 'Pago confirmado'),
  })
}

async function reembolsar() {
  const monto_cent = reembolso.monto === null ? 0 : Math.round(reembolso.monto * 100)
  if (monto_cent <= 0 || monto_cent > reembolsable.value || reembolso.motivo.trim() === '') {
    await enviar(async () => {
      throw errorFormulario(`Indicá un motivo y un importe de hasta ${precio(reembolsable.value, config.region)}.`)
    })
    return
  }
  const cuerpo = { monto_cent, motivo: reembolso.motivo.trim() }
  const huella = JSON.stringify(cuerpo)
  // Reintentar lo mismo usa la misma clave: el back no reembolsa dos veces.
  if (clave.value === null || clave.value.huella !== huella) clave.value = { huella, valor: claveNueva('reembolso') }
  avisos.confirmar({
    titulo: 'Reembolsar',
    texto: `¿Reembolsar ${precio(monto_cent, config.region)} del pedido ${props.pedido.codigo}?`,
    peligro: true,
    alConfirmar: async () => {
      const opciones = { cabeceras: { 'Idempotency-Key': clave.value.valor } }
      if (await ejecutar(() => http.post(ruta('reembolsos'), cuerpo, opciones), 'Reembolso registrado')) {
        clave.value = null
        Object.assign(reembolso, { monto: null, motivo: '' })
      }
    },
  })
}

async function agregarNota() {
  const cuerpo = { nota: nota.nota.trim(), visible_cliente: nota.visible_cliente }
  if (cuerpo.nota === '') return
  if (await ejecutar(() => http.post(ruta('notas'), cuerpo), 'Nota agregada')) Object.assign(nota, { nota: '', visible_cliente: false })
}
</script>

<template>
  <div>
    <ErroresFormulario :error="error" />

    <section v-if="gestiona && pedido.transiciones.length" class="card card-body mb-3" aria-label="Cambiar estado">
      <h2 class="h6">Cambiar estado</h2>
      <label class="form-label" for="pedido-detalle">Detalle (opcional)</label>
      <input id="pedido-detalle" v-model="cambio.detalle" class="form-control mb-2" maxlength="1000" />
      <div v-if="pedido.transiciones.includes('enviado')" class="row g-2 mb-2">
        <div class="col-sm-6">
          <label class="form-label" for="pedido-seguimiento">Código de seguimiento</label>
          <input id="pedido-seguimiento" v-model="cambio.seguimiento_codigo" class="form-control" maxlength="100" />
        </div>
        <div class="col-sm-6">
          <label class="form-label" for="pedido-seguimiento-url">Enlace de seguimiento</label>
          <input id="pedido-seguimiento-url" v-model="cambio.seguimiento_url" type="url" class="form-control" maxlength="500" />
        </div>
      </div>
      <div v-if="pedido.transiciones.includes('cancelado')" class="form-check mb-2">
        <input id="pedido-reponer" v-model="cambio.reponer_stock" type="checkbox" class="form-check-input" />
        <label class="form-check-label" for="pedido-reponer">Al cancelar, reponer el stock ya descontado</label>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <button v-for="hacia in pedido.transiciones" :key="hacia" type="button" class="btn btn-sm"
          :class="hacia === 'cancelado' ? 'btn-outline-danger' : 'btn-primary'" :disabled="enviando"
          :data-hacia="hacia" @click="transicionar(hacia)">Pasar a {{ nombre(hacia) }}</button>
      </div>
    </section>

    <section v-if="puedeConfirmarPago" class="card card-body mb-3" aria-label="Pago manual">
      <h2 class="h6">Pago manual</h2>
      <div><button type="button" class="btn btn-sm btn-success" data-accion="confirmar-pago" :disabled="enviando"
        @click="confirmarPago">Confirmar pago recibido</button></div>
    </section>

    <section v-if="puedeConsultarMp" class="card card-body mb-3" aria-label="Mercado Pago">
      <h2 class="h6">Mercado Pago</h2>
      <p class="form-text mt-0">Actualiza pagos, reembolsos y contracargos si no llegó el aviso.</p>
      <div><button type="button" class="btn btn-sm btn-outline-primary" data-accion="consultar-pago" :disabled="enviando"
        @click="consultarMp">Consultar a Mercado Pago</button></div>
    </section>

    <form v-if="puedeReembolsar" class="card card-body mb-3" @submit.prevent="reembolsar">
      <h2 class="h6">Reembolso</h2>
      <p class="form-text mt-0">Máximo {{ precio(reembolsable, config.region) }}.</p>
      <label class="form-label" for="reembolso-monto">Importe</label>
      <GbMoneyInput id="reembolso-monto" v-model="reembolso.monto" aria-label="Importe a reembolsar" class="mb-2" />
      <label class="form-label" for="reembolso-motivo">Motivo</label>
      <input id="reembolso-motivo" v-model="reembolso.motivo" class="form-control mb-2" maxlength="255" required />
      <div><button type="submit" class="btn btn-sm btn-outline-danger" :disabled="enviando">Reembolsar</button></div>
    </form>

    <form v-if="gestiona" class="card card-body mb-3" data-form="nota" @submit.prevent="agregarNota">
      <label class="form-label h6" for="pedido-nota">Agregar nota</label>
      <textarea id="pedido-nota" v-model="nota.nota" class="form-control mb-2" rows="2" maxlength="1000" required></textarea>
      <div class="form-check mb-2">
        <input id="pedido-nota-visible" v-model="nota.visible_cliente" type="checkbox" class="form-check-input" />
        <label class="form-check-label" for="pedido-nota-visible">Visible para el cliente</label>
      </div>
      <div><button type="submit" class="btn btn-sm btn-primary" :disabled="enviando">Agregar</button></div>
    </form>
  </div>
</template>
