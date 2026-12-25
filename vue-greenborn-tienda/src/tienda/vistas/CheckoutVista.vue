<script setup>
import { useSinConexion } from '../../pwa/ciclo.js'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useTienda } from '../../core/contexto.js'
import { useCarritoStore } from '../../stores/carrito.js'
import { useCheckoutStore } from '../../stores/checkout.js'
import AvisoAceptacion from '../../componentes/solicitudes/AvisoAceptacion.vue'
import EstadoCarga from '../../componentes/EstadoCarga.vue'
import CotizadorEnvio from '../../componentes/catalogo/CotizadorEnvio.vue'
import CampoTexto from '../../componentes/cuenta/CampoTexto.vue'
import FormularioDomicilio from '../../componentes/cuenta/FormularioDomicilio.vue'
import FormularioFacturacion from '../../componentes/cuenta/FormularioFacturacion.vue'
import ResumenCompra from '../../componentes/compra/ResumenCompra.vue'
import SelectorMedioPago from '../../componentes/compra/SelectorMedioPago.vue'
import { guardarAcceso, navegacion, urlPagoValida } from '../../componentes/compra/acceso.js'

const sinConexion = useSinConexion()
const DOMICILIO = ['destinatario', 'telefono', 'calle', 'numero', 'piso', 'depto', 'codigo_postal', 'localidad', 'provincia', 'referencias']
const OBLIGATORIOS_ZONA = ['calle', 'numero', 'codigo_postal', 'localidad', 'provincia']
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const TITULOS = { contacto: 'Contacto', entrega: 'Entrega', facturacion: 'Facturación', pago: 'Pago', revision: 'Revisión' }

const router = useRouter()
const { http, sso, config } = useTienda()
const carrito = useCarritoStore()
const checkout = useCheckoutStore()
const { borrador } = checkout

const cargando = ref(true)
const errorCarga = ref(null)
const enviando = ref(false)
const terminado = ref(false)
const errores = ref({})
const aviso = ref('')
const problema = ref(null)
const sinStockDe = ref([])
const opcionEnvio = ref(null)
const cotizacion = ref(null)
const cotizando = ref(false)
const cuentaEmail = ref(null)
const domicilios = ref([])
const perfiles = ref([])
const perfilId = ref('')
const conDatosFiscales = ref(false)
const encabezado = ref(null)

const exigeSesion = computed(() => !sso.isAuthenticated.value
  && (config.clientes.invitado === false || config.venta.mostrarPrecios === 'registrados'))
const conEntrega = computed(() => Object.values(config.envios).some(Boolean))
const conFacturacion = computed(() => config.facturacion?.solicitar !== 'nunca')
const pasos = computed(() => ['contacto', conEntrega.value ? 'entrega' : null, conFacturacion.value ? 'facturacion' : null, 'pago', 'revision']
  .filter(Boolean))
const paso = computed(() => (pasos.value.includes(borrador.paso) ? borrador.paso : 'contacto'))
const medios = computed(() => (config.medios_pago ?? [])
  .filter((m) => config.venta.modo !== 'whatsapp' || m.proveedor !== 'mercado_pago'))
const medio = computed(() => medios.value.find((m) => m.codigo === borrador.medio_pago_codigo) ?? null)
const tipoEnvio = computed(() => opcionEnvio.value?.tipo)
const totalEstimado = computed(() => cotizacion.value?.total_cent ?? carrito.totales?.total_cent ?? 0)
const fiscalObligatorio = computed(() => {
  const desde = config.facturacion?.exigirDocumentoDesdeCent ?? 0
  return config.facturacion?.solicitar === 'siempre' || (desde > 0 && totalEstimado.value >= desde)
})
const pideFiscales = computed(() => fiscalObligatorio.value || conDatosFiscales.value)
const faltaEnvio = computed(() => conEntrega.value && cotizacion.value !== null && !cotizacion.value.envio)
const puedeConfirmar = computed(() => cotizacion.value !== null && !cotizando.value && !enviando.value
  && Boolean(cotizacion.value.medio_pago) && !faltaEnvio.value && !sinConexion.value)
const avisosCotizacion = computed(() => [...new Set((cotizacion.value?.avisos ?? []).map((a) => a.mensaje))])
const cuponInvalido = computed(() => problema.value === 'CUPON_INVALIDO'
  || Boolean(cotizacion.value?.avisos?.some((a) => a.codigo === 'CUPON_INVALIDO')))

const sinPrefijo = (prefijo) => Object.fromEntries(Object.entries(errores.value)
  .filter(([k]) => k.startsWith(`${prefijo}.`)).map(([k, v]) => [k.slice(prefijo.length + 1), v]))
const erroresEnvio = computed(() => sinPrefijo('envio'))
const erroresFiscales = computed(() => ({ ...errores.value, ...sinPrefijo('facturacion') }))

const opcionesCarrito = (extra = {}) => ({ cabeceras: { ...(carrito.token ? { 'X-Carrito-Token': carrito.token } : {}), ...extra } })
const limpio = (datos, campos) => Object.fromEntries(campos
  .filter((c) => typeof datos[c] === 'string' && datos[c].trim() !== '').map((c) => [c, datos[c].trim()]))

function mensaje(e) {
  return e.name === 'ErrorApi' ? e.message : 'Ocurrió un error inesperado. Probá de nuevo.'
}

async function ir(destino) {
  borrador.paso = destino
  await nextTick()
  encabezado.value?.focus()
}

function datosFiscalesIniciales() {
  if (checkout.facturacion === null) {
    checkout.facturacion = {
      tipo_persona: 'fisica',
      condicion_iva: 'consumidor_final',
      razon_social: [borrador.contacto.nombre, borrador.contacto.apellido].filter(Boolean).join(' '),
      tipo_documento: 'DNI',
      numero_documento: '',
    }
  }
}
watch([paso, pideFiscales], ([actual]) => {
  if (actual === 'facturacion') datosFiscalesIniciales()
}, { immediate: true })

async function cargarCuenta() {
  try {
    const [perfil, lista, fiscales] = await Promise.all([http.get('/mi/perfil'), http.get('/mi/domicilios'), http.get('/mi/facturacion')])
    cuentaEmail.value = perfil.email
    domicilios.value = lista
    perfiles.value = fiscales
    for (const campo of ['nombre', 'apellido', 'telefono']) {
      if (!borrador.contacto[campo] && perfil[campo]) borrador.contacto[campo] = perfil[campo]
    }
    borrador.contacto.email = perfil.email
  } catch (e) {
    // La compra sigue: los datos se pueden completar a mano.
    console.error('[tienda] no se pudieron cargar los datos de la cuenta:', e)
    aviso.value = 'No pudimos traer los datos de tu cuenta. Completalos a mano.'
  }
}
watch(() => sso.isAuthenticated.value, (autenticado) => { if (autenticado) cargarCuenta() }, { immediate: true })

async function cargar() {
  cargando.value = true
  errorCarga.value = null
  try {
    await carrito.cargar()
    // La entrega elegida y los datos fiscales viven en memoria: tras recargar se vuelven a pedir.
    const tope = pasos.value.indexOf(conEntrega.value ? 'entrega' : conFacturacion.value ? 'facturacion' : 'pago')
    const faltan = (conEntrega.value && opcionEnvio.value === null) || (conFacturacion.value && checkout.facturacion === null)
    if (faltan && pasos.value.indexOf(paso.value) > tope) borrador.paso = pasos.value[tope]
    if (paso.value === 'pago' || paso.value === 'revision') await cotizar()
  } catch (e) {
    console.error('[tienda] no se pudo preparar la compra:', e)
    errorCarga.value = e
  } finally {
    cargando.value = false
  }
}
onMounted(cargar)

let ultima = 0
async function cotizar() {
  const vuelta = ++ultima
  cotizando.value = true
  const cuerpo = {}
  if (medio.value) cuerpo.medio_pago_codigo = medio.value.codigo
  if (conEntrega.value && opcionEnvio.value) {
    cuerpo.envio = { metodo_codigo: opcionEnvio.value.metodo_codigo, ...limpio(borrador.entrega, ['codigo_postal']) }
  }
  try {
    const data = await http.post('/checkout/cotizar', cuerpo, opcionesCarrito())
    if (vuelta === ultima) cotizacion.value = data
  } catch (e) {
    console.error('[tienda] no se pudo cotizar la compra:', e)
    if (vuelta !== ultima) return
    cotizacion.value = null
    aviso.value = mensaje(e)
  } finally {
    if (vuelta === ultima) cotizando.value = false
  }
}

function elegirMedio(codigo) {
  borrador.medio_pago_codigo = codigo
  errores.value = {}
  cotizar()
}

function elegirEnvio(opcion) {
  opcionEnvio.value = opcion
  cotizacion.value = null
  if (opcion) borrador.entrega.metodo_codigo = opcion.metodo_codigo
}

function usarDomicilio(evento) {
  const elegido = domicilios.value.find((d) => String(d.id) === evento.target.value)
  if (!elegido) return
  for (const campo of DOMICILIO) borrador.entrega[campo] = elegido[campo] ?? ''
}

function validar() {
  const e = {}
  if (paso.value === 'contacto') {
    if (cuentaEmail.value === null && !EMAIL.test((borrador.contacto.email ?? '').trim())) e['comprador.email'] = 'Ingresá un email válido.'
    if (!(borrador.contacto.nombre ?? '').trim()) e['comprador.nombre'] = 'Ingresá tu nombre.'
  } else if (paso.value === 'entrega') {
    if (!opcionEnvio.value) e.envio = 'Calculá el envío y elegí una forma de entrega.'
    else if (tipoEnvio.value === 'zona') {
      for (const campo of OBLIGATORIOS_ZONA) {
        if (!(borrador.entrega[campo] ?? '').trim()) e[`envio.${campo}`] = 'Es obligatorio.'
      }
    }
  } else if (paso.value === 'facturacion') {
    if (perfilId.value === '' && pideFiscales.value && !(checkout.facturacion?.razon_social ?? '').trim()) {
      e.razon_social = 'Es obligatorio.'
    }
  } else if (paso.value === 'pago' && !medio.value) {
    e.medio_pago_codigo = 'Elegí un medio de pago.'
  }
  errores.value = e
  return Object.keys(e).length === 0
}

async function continuar() {
  aviso.value = ''
  if (!validar()) return
  await ir(pasos.value[pasos.value.indexOf(paso.value) + 1])
  if (paso.value === 'pago' || paso.value === 'revision') await cotizar()
}

function cuerpoCompra() {
  const comprador = limpio(borrador.contacto, ['email', 'nombre', 'apellido', 'telefono'])
  const cuerpo = { comprador, medio_pago_codigo: medio.value.codigo, total_esperado_cent: cotizacion.value.total_cent }
  if (conEntrega.value && opcionEnvio.value) {
    const campos = tipoEnvio.value === 'retiro' ? ['codigo_postal'] : DOMICILIO
    cuerpo.envio = { metodo_codigo: opcionEnvio.value.metodo_codigo, ...limpio(borrador.entrega, campos) }
  }
  if (conFacturacion.value) {
    if (perfilId.value !== '') cuerpo.perfil_facturacion_id = Number(perfilId.value)
    else if (pideFiscales.value && checkout.facturacion) {
      const datos = limpio(checkout.facturacion, Object.keys(checkout.facturacion))
      if (!datos.numero_documento) delete datos.tipo_documento
      cuerpo.facturacion = datos
    }
  }
  if (borrador.notas.trim() !== '') cuerpo.notas = borrador.notas.trim()
  return cuerpo
}

function pasoDeError(clave) {
  if (clave.startsWith('comprador.')) return 'contacto'
  if (clave.startsWith('envio') || clave === 'domicilio_id') return 'entrega'
  if (clave === 'medio_pago_codigo') return 'pago'
  if (clave === 'notas') return 'revision'
  return 'facturacion'
}

async function tratarError(e) {
  problema.value = e.codigo
  aviso.value = mensaje(e)
  if (e.codigo === 'TOTAL_CAMBIO') {
    cotizacion.value = e.datos
    aviso.value = 'El total cambió. Revisá el nuevo importe y confirmá otra vez.'
  } else if (e.codigo === 'SIN_STOCK') {
    sinStockDe.value = (e.errores ?? []).map(({ variante_id, pedido }) => {
      const item = carrito.items.find((i) => i.variante_id === variante_id)
      const nombre = item ? [item.nombre, item.variante_texto].filter(Boolean).join(' - ') : 'Un producto del carrito'
      return `${nombre} (pediste ${pedido})`
    })
    await carrito.cargar()
  } else if (e.codigo === 'VALIDACION' && e.errores) {
    errores.value = e.errores
    const destino = pasoDeError(Object.keys(e.errores)[0])
    if (destino === 'facturacion') conDatosFiscales.value = true
    if (pasos.value.includes(destino)) await ir(destino)
    const detalle = e.errores.facturacion ?? e.errores.envio
    if (detalle) aviso.value = detalle
  } else if (e.codigo === 'IDEMPOTENCIA_CONFLICTO') {
    checkout.renovarClave()
  } else if (e.codigo === 'MEDIO_PAGO_INVALIDO') {
    await ir('pago')
  }
}

async function confirmar() {
  if (!puedeConfirmar.value) return
  enviando.value = true
  errores.value = {}
  aviso.value = ''
  problema.value = null
  sinStockDe.value = []
  try {
    const cuerpo = cuerpoCompra()
    const clave = checkout.claveIdempotencia(cuerpo)
    const data = await http.post('/checkout', cuerpo, opcionesCarrito({ 'Idempotency-Key': clave }))
    terminado.value = true
    const { codigo } = data.pedido
    guardarAcceso(codigo, data.token)
    checkout.limpiar()
    carrito.olvidar()
    await router.replace({ name: 'pedido', params: { codigo }, hash: `#t=${data.token}` })
    // Sin URL (el proveedor no respondió) la vista del pedido permite reintentar.
    if (urlPagoValida(data.pago?.url_pago)) navegacion.ir(data.pago.url_pago)
  } catch (e) {
    console.error('[tienda] no se pudo confirmar la compra:', e)
    try {
      await tratarError(e)
    } catch (otro) {
      console.error('[tienda] no se pudo actualizar la compra tras el error:', otro)
      aviso.value = mensaje(otro)
    }
  } finally {
    enviando.value = false
  }
}

async function quitarCupon() {
  try {
    await carrito.quitarCupon()
    problema.value = null
    aviso.value = ''
    await cotizar()
  } catch (e) {
    console.error('[tienda] no se pudo quitar el cupón:', e)
    aviso.value = mensaje(e)
  }
}

const contacto = (campo, valor) => { borrador.contacto[campo] = valor }
const resumenEntrega = computed(() => {
  if (!opcionEnvio.value) return ''
  const e = borrador.entrega
  const direccion = tipoEnvio.value === 'retiro' ? '' : [e.calle, e.numero, e.piso, e.depto, e.localidad, e.provincia].filter(Boolean).join(' ')
  return [opcionEnvio.value.metodo_nombre, direccion].filter(Boolean).join(' - ')
})
</script>

<template>
  <div>
    <h1 class="h4">Finalizar compra</h1>
    <p v-if="terminado" role="status">Pedido registrado, un momento…</p>
    <div v-else-if="exigeSesion" class="alert alert-info">
      <p class="mb-2">Para comprar tenés que ingresar con tu cuenta.</p>
      <RouterLink :to="{ name: 'ingresar', query: { volver: '/checkout' } }" class="btn btn-primary">Ingresar</RouterLink>
    </div>
    <EstadoCarga v-else :cargando="cargando" :error="errorCarga" @reintentar="cargar">
      <template v-if="carrito.items.length === 0">
        <p>El carrito está vacío.</p>
        <RouterLink :to="{ name: 'productos' }" class="btn btn-primary">Ver productos</RouterLink>
      </template>
      <template v-else>
        <nav aria-label="Pasos de la compra">
          <ol class="nav nav-pills small flex-wrap mb-3">
            <li v-for="(p, i) in pasos" :key="p" class="nav-item">
              <button type="button" class="nav-link px-2" :class="{ active: p === paso }" :aria-current="p === paso ? 'step' : undefined"
                :disabled="i > pasos.indexOf(paso) || enviando" @click="ir(p)">{{ i + 1 }}. {{ TITULOS[p] }}</button>
            </li>
          </ol>
        </nav>

        <div v-if="aviso" class="alert alert-warning" role="alert">
          <p class="mb-0">{{ aviso }}</p>
          <ul v-if="sinStockDe.length" class="mb-0">
            <li v-for="s in sinStockDe" :key="s">{{ s }}</li>
          </ul>
          <RouterLink v-if="problema === 'SIN_STOCK' || problema === 'CARRITO_VACIO' || problema === 'NO_ENCONTRADO'"
            :to="{ name: 'carrito' }" class="alert-link">Revisar el carrito</RouterLink>
          <RouterLink v-if="problema === 'SESION_REQUERIDA'" :to="{ name: 'ingresar', query: { volver: '/checkout' } }"
            class="alert-link">Ingresar</RouterLink>
        </div>
        <button v-if="cuponInvalido" type="button" class="btn btn-outline-danger btn-sm mb-3" data-quitar-cupon @click="quitarCupon">
          Quitar el cupón
        </button>

        <h2 ref="encabezado" class="h5" tabindex="-1">{{ TITULOS[paso] }}</h2>
        <form novalidate @submit.prevent="paso === 'revision' ? confirmar() : continuar()">
          <div v-if="paso === 'contacto'" class="row g-2">
            <CampoTexto class="col-12" etiqueta="Email" tipo="email" name="email" autocomplete="email" maxlength="191"
              :readonly="cuentaEmail !== null" :model-value="borrador.contacto.email ?? ''" :error="errores['comprador.email']"
              @update:model-value="contacto('email', $event)" />
            <CampoTexto class="col-12 col-md-6" etiqueta="Nombre" name="nombre" autocomplete="given-name" maxlength="100"
              :model-value="borrador.contacto.nombre ?? ''" :error="errores['comprador.nombre']"
              @update:model-value="contacto('nombre', $event)" />
            <CampoTexto class="col-12 col-md-6" etiqueta="Apellido (opcional)" name="apellido" autocomplete="family-name" maxlength="100"
              :model-value="borrador.contacto.apellido ?? ''" :error="errores['comprador.apellido']"
              @update:model-value="contacto('apellido', $event)" />
            <CampoTexto class="col-12 col-md-6" etiqueta="Teléfono (opcional)" tipo="tel" name="telefono" autocomplete="tel" maxlength="40"
              :model-value="borrador.contacto.telefono ?? ''" :error="errores['comprador.telefono']"
              @update:model-value="contacto('telefono', $event)" />
          </div>

          <div v-else-if="paso === 'entrega'">
            <div v-if="domicilios.length" class="mb-3">
              <label for="domicilio-guardado" class="form-label">Usar un domicilio guardado</label>
              <select id="domicilio-guardado" class="form-select" @change="usarDomicilio">
                <option value="">Elegí un domicilio</option>
                <option v-for="d in domicilios" :key="d.id" :value="d.id">{{ d.alias ? `${d.alias}: ` : '' }}{{ d.calle }} {{ d.numero }}</option>
              </select>
            </div>
            <CotizadorEnvio :items="carrito.items" :codigo-postal="borrador.entrega.codigo_postal ?? ''"
              @update:codigo-postal="borrador.entrega.codigo_postal = $event" @seleccionar="elegirEnvio" />
            <p v-if="opcionEnvio" class="small mt-2" role="status">Elegiste: {{ opcionEnvio.metodo_nombre }}</p>
            <p v-if="errores.envio" class="text-danger small mt-2" role="alert">{{ errores.envio }}</p>
            <div v-if="opcionEnvio && tipoEnvio !== 'retiro'" class="mt-3">
              <p v-if="tipoEnvio !== 'zona'" class="small text-body-secondary">La dirección es opcional: la entrega se acuerda con el comercio.</p>
              <FormularioDomicilio :model-value="borrador.entrega" :errores="erroresEnvio"
                @update:model-value="Object.assign(borrador.entrega, $event)" />
            </div>
          </div>

          <div v-else-if="paso === 'facturacion'">
            <label v-if="!fiscalObligatorio" class="form-check mb-3">
              <input v-model="conDatosFiscales" type="checkbox" class="form-check-input" name="con_datos_fiscales" />
              <span class="form-check-label">Quiero cargar datos para el comprobante</span>
            </label>
            <div v-if="perfiles.length" class="mb-3">
              <label for="perfil-guardado" class="form-label">Usar un perfil guardado</label>
              <select id="perfil-guardado" v-model="perfilId" class="form-select">
                <option value="">Cargar otros datos</option>
                <option v-for="p in perfiles" :key="p.id" :value="String(p.id)">{{ p.alias ?? p.razon_social }}</option>
              </select>
            </div>
            <FormularioFacturacion v-if="perfilId === '' && pideFiscales && checkout.facturacion" :model-value="checkout.facturacion"
              :errores="erroresFiscales" @update:model-value="checkout.facturacion = $event" />
          </div>

          <div v-else-if="paso === 'pago'">
            <SelectorMedioPago :medios="medios" :model-value="borrador.medio_pago_codigo" @update:model-value="elegirMedio" />
            <p v-if="errores.medio_pago_codigo" class="text-danger small mt-2" role="alert">{{ errores.medio_pago_codigo }}</p>
            <ResumenCompra v-if="cotizacion" class="mt-3" :cotizacion="cotizacion" />
          </div>

          <div v-else>
            <dl class="row small">
              <dt class="col-12 col-sm-3">Contacto</dt>
              <dd class="col-12 col-sm-9 text-break">{{ borrador.contacto.nombre }} {{ borrador.contacto.apellido }} · {{ borrador.contacto.email }}</dd>
              <template v-if="resumenEntrega">
                <dt class="col-12 col-sm-3">Entrega</dt>
                <dd class="col-12 col-sm-9 text-break">{{ resumenEntrega }}</dd>
              </template>
              <dt class="col-12 col-sm-3">Pago</dt>
              <dd class="col-12 col-sm-9">{{ medio ? medio.nombre : 'Sin elegir' }}</dd>
            </dl>
            <div class="mb-3">
              <label for="notas" class="form-label">Notas para el comercio (opcional)</label>
              <textarea id="notas" v-model="borrador.notas" class="form-control" rows="2" maxlength="1000"></textarea>
            </div>
            <ul v-if="avisosCotizacion.length" class="small text-danger">
              <li v-for="a in avisosCotizacion" :key="a">{{ a }}</li>
            </ul>
            <p v-if="cotizando" role="status">Calculando…</p>
            <ResumenCompra :cotizacion="cotizacion" />
            <button v-if="!cotizacion && !cotizando" type="button" class="btn btn-outline-primary btn-sm" @click="cotizar">
              Volver a calcular
            </button>
            <AvisoAceptacion class="mt-3 mb-0" accion="Al confirmar la compra" />
          </div>

          <div class="d-flex flex-wrap gap-2 mt-3">
            <button v-if="paso !== pasos[0]" type="button" class="btn btn-outline-secondary" :disabled="enviando"
              @click="ir(pasos[pasos.indexOf(paso) - 1])">Volver</button>
            <button v-if="paso !== 'revision'" type="submit" class="btn btn-primary">Continuar</button>
            <button v-else type="submit" class="btn btn-primary" data-confirmar :disabled="!puedeConfirmar">
              {{ enviando ? 'Confirmando…' : 'Confirmar compra' }}
            </button>
          </div>
        </form>
      </template>
    </EstadoCarga>
  </div>
</template>
