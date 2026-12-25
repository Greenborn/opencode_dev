<script setup>
import { computed, reactive, ref } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import ErroresFormulario from '../componentes/catalogo/ErroresFormulario.vue'
import { useEnvio } from '../componentes/catalogo/formulario.js'
import { fecha, vacioANulo } from '../componentes/gestion/util.js'
import { DERECHOS, ESTADOS, TIPOS, etiqueta } from '../../componentes/solicitudes/opciones.js'

const { http, sso, config } = useTienda()
const avisos = useAvisos()
const puedeVer = sso.tienePermiso('tienda_solicitudes.ver')
const puedeEditar = sso.tienePermiso('tienda_solicitudes.editar')

const filtros = reactive({ estado: '', tipo: '', derecho: '' })
const FILTROS = [
  { campo: 'estado', nombre: 'Estado', opciones: ESTADOS },
  { campo: 'tipo', nombre: 'Tipo', opciones: TIPOS },
  { campo: 'derecho', nombre: 'Derecho', opciones: DERECHOS },
]
const version = ref(0)
const tabla = ref(null)
const emailDisponible = ref(true)
const elegida = ref(null)
const estado = ref('')
const resumen = ref('')
const manual = ref(false)
const { enviando, error, enviar } = useEnvio('no se pudo actualizar la solicitud')
let ultima = 0

async function cargar(pagina) {
  const data = await http.get('/admin/solicitudes', { params: { ...pagina, ...filtros } })
  emailDisponible.value = data.email_disponible !== false
  return data
}

function mostrar(solicitud) {
  elegida.value = solicitud
  estado.value = ''
  manual.value = false
  resumen.value = solicitud.respuesta_resumen ?? ''
}

async function abrir(fila) {
  const vuelta = ++ultima
  error.value = null
  elegida.value = null
  try {
    const data = await http.get(`/admin/solicitudes/${fila.id}`)
    if (vuelta === ultima) mostrar(data)
  } catch (e) {
    avisos.error(e, 'no se pudo abrir la solicitud')
  }
}

function cerrar() {
  ultima += 1
  elegida.value = null
}

/** Solo cuando la tienda no puede enviar emails y el titular no verificó. */
const admiteManual = computed(() => elegida.value !== null && elegida.value.email_disponible === false
  && elegida.value.derecho !== 'contacto' && elegida.value.verificada_en === null
  && ['recibida', 'en_verificacion', 'vencida'].includes(elegida.value.estado))

// El back no incluye en `transiciones` las que habilita la verificación manual.
const opciones = computed(() => {
  if (elegida.value === null) return []
  if (!manual.value) return elegida.value.transiciones
  const extra = elegida.value.estado === 'vencida' ? ['respondida', 'rechazada'] : ['en_proceso', 'rechazada']
  return [...new Set([...elegida.value.transiciones, ...extra])]
})

function alMarcarManual() {
  if (!opciones.value.includes(estado.value)) estado.value = ''
}

async function guardar() {
  const id = elegida.value.id
  const vuelta = ++ultima
  const cuerpo = { estado: estado.value }
  if (resumen.value !== (elegida.value.respuesta_resumen ?? '')) cuerpo.respuesta_resumen = vacioANulo(resumen.value)
  if (manual.value) cuerpo.verificada_manualmente = true
  let data = null
  const bien = await enviar(async () => { data = await http.put(`/admin/solicitudes/${id}`, cuerpo) })
  if (bien) {
    if (vuelta === ultima) mostrar(data)
    avisos.exito('Solicitud actualizada')
    tabla.value.recargar()
    return
  }
  if (error.value?.codigo !== 'CONFLICTO_VERSION' || vuelta !== ultima) return
  // Otra persona la cambió: se muestra lo vigente sin perder el aviso.
  try {
    const vigente = await http.get(`/admin/solicitudes/${id}`)
    if (vuelta === ultima) mostrar(vigente)
    tabla.value.recargar()
  } catch (e) {
    avisos.error(e, 'no se pudo volver a cargar la solicitud')
  }
}

const columnas = [
  { field: 'codigo', headerName: 'Código' },
  { field: 'alta', headerName: 'Alta', texto: (s) => fecha(s.creado_en, config.region) },
  { field: 'derecho', headerName: 'Pedido sobre', texto: (s) => etiqueta(DERECHOS, s.derecho) },
  { field: 'estado', headerName: 'Estado', texto: (s) => etiqueta(ESTADOS, s.estado) },
  { field: 'vence_en', headerName: 'Vence', texto: (s) => fecha(s.vence_en, config.region) },
  { field: 'dias_restantes', headerName: 'Días restantes', texto: (s) => s.dias_restantes ?? '—' },
  { field: 'nombre', headerName: 'Nombre' },
  { field: 'email', headerName: 'Email' },
  { field: 'pedido_codigo', headerName: 'Pedido' },
]
const acciones = puedeVer ? [{ key: 'ver', label: 'Ver', severity: 'outline-primary', onClick: abrir }] : []
const siNo = (valor) => (valor ? 'Sí' : 'No')
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Solicitudes</h1>
    <p v-if="!emailDisponible" class="alert alert-warning" role="alert" data-sin-email>
      La tienda no puede enviar emails: las solicitudes se registran, pero nadie recibe avisos ni el código de verificación.
      Verificá la identidad por otro medio y contactá al titular.
    </p>
    <div class="row g-2 mb-3">
      <div v-for="f in FILTROS" :key="f.campo" class="col-6 col-md-3">
        <label class="form-label" :for="`solicitudes-${f.campo}`">{{ f.nombre }}</label>
        <select :id="`solicitudes-${f.campo}`" v-model="filtros[f.campo]" class="form-select" @change="version += 1">
          <option value="">Todos</option>
          <option v-for="(nombre, valor) in f.opciones" :key="valor" :value="valor">{{ nombre }}</option>
        </select>
      </div>
    </div>

    <section v-if="elegida" class="card card-body mb-3" aria-label="Solicitud elegida">
      <h2 class="h6">{{ etiqueta(DERECHOS, elegida.derecho) }} {{ elegida.codigo }}</h2>
      <p class="mb-1">{{ elegida.nombre }} · <a :href="`mailto:${elegida.email}`">{{ elegida.email }}</a></p>
      <p v-if="elegida.pedido_codigo" class="mb-1">Pedido: {{ elegida.pedido_codigo }}</p>
      <p class="mb-1" data-plazo>
        Estado: {{ etiqueta(ESTADOS, elegida.estado) }} · Alta: {{ fecha(elegida.creado_en, config.region) }}
        <template v-if="elegida.vence_en"> · Fecha límite: {{ fecha(elegida.vence_en, config.region) }}</template>
        <template v-if="elegida.dias_restantes !== null"> · Días restantes: {{ elegida.dias_restantes }}</template>
      </p>
      <p class="mb-1">Email verificado: {{ elegida.verificada_en ? fecha(elegida.verificada_en, config.region) : 'No' }}</p>
      <ul v-if="elegida.arrepentimiento" class="small" data-arrepentimiento>
        <li>El pedido existe y es de este email: {{ siNo(elegida.arrepentimiento.pedido_coincide) }}</li>
        <li v-if="elegida.arrepentimiento.plazo_hasta">Plazo para arrepentirse: {{ fecha(elegida.arrepentimiento.plazo_hasta, config.region) }}</li>
        <li v-if="elegida.arrepentimiento.pedido_coincide">Pedida dentro del plazo: {{ siNo(elegida.arrepentimiento.dentro_de_plazo) }}</li>
      </ul>
      <p class="text-break" style="white-space: pre-wrap">{{ elegida.mensaje }}</p>

      <form v-if="puedeEditar && (opciones.length || admiteManual)" data-cambio @submit.prevent="guardar">
        <div v-if="admiteManual" class="form-check mb-2">
          <input id="solicitud-manual" v-model="manual" type="checkbox" class="form-check-input" @change="alMarcarManual" />
          <label class="form-check-label" for="solicitud-manual">Verifiqué la identidad del titular por otro medio</label>
        </div>
        <label class="form-label" for="solicitud-estado">Cambiar estado</label>
        <select id="solicitud-estado" v-model="estado" class="form-select mb-2" style="max-width: 20rem">
          <option value="">Elegí un estado</option>
          <option v-for="valor in opciones" :key="valor" :value="valor">{{ etiqueta(ESTADOS, valor) }}</option>
        </select>
        <label class="form-label" for="solicitud-resumen">Resumen de la respuesta</label>
        <textarea id="solicitud-resumen" v-model="resumen" class="form-control" rows="2" maxlength="1000"
          aria-describedby="solicitud-resumen-ayuda"></textarea>
        <p id="solicitud-resumen-ayuda" class="form-text">
          Sin datos personales: el titular lo ve en el seguimiento. La respuesta completa enviala desde tu email.
        </p>
        <button type="submit" class="btn btn-primary" :disabled="enviando || estado === ''">Guardar</button>
      </form>
      <p v-else-if="elegida.respuesta_resumen" class="text-break">Respuesta: {{ elegida.respuesta_resumen }}</p>
      <ErroresFormulario class="mt-2" :error="error" />
      <div class="mt-2"><button type="button" class="btn btn-outline-secondary" @click="cerrar">Cerrar</button></div>
    </section>

    <TablaAdmin ref="tabla" :key="version" nombre="solicitudes" :columnas="columnas" :cargar="cargar" :acciones="acciones" />
  </div>
</template>
