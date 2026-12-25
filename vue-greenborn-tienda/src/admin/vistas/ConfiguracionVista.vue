<script setup>
// Claves editables que informa el back; las que no estén descritas acá se editan según su tipo.
import { computed, onMounted, reactive, ref } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import { useTiendaConfigStore } from '../../stores/config.js'
import { errorContraste } from '../../core/tema.js'
import EstadoCarga from '../../componentes/EstadoCarga.vue'
import ImagenTienda from '../../componentes/ImagenTienda.vue'
import SubidorImagen from '../componentes/catalogo/SubidorImagen.vue'
import { subirBinario } from '../componentes/catalogo/util.js'
import { useRecurso } from '../componentes/gestion/useRecurso.js'

const { http, sso } = useTienda()
const avisos = useAvisos()
const tienda = useTiendaConfigStore()
const puedeEditar = sso.tienePermiso('tienda_configuracion.editar')

const GRUPOS = { marca: 'Marca y contacto', tema: 'Apariencia', textos: 'Textos', pwa: 'Aplicación instalable (PWA)' }
const CAMPOS = {
  'marca.nombre': ['Nombre de la tienda', 'text'],
  'marca.logoImagenId': ['Logo', 'imagen'],
  'marca.contacto.email': ['Email de contacto', 'email'],
  'marca.contacto.whatsapp': ['WhatsApp (solo números, con código de país)', 'tel'],
  'marca.redes.instagram': ['Instagram', 'text'],
  'marca.redes.facebook': ['Facebook', 'text'],
  'marca.redes.tiktok': ['TikTok', 'text'],
  'tema.colorPrimario': ['Color primario', 'color'],
  'tema.colorSecundario': ['Color secundario', 'color'],
  'tema.fuente': ['Fuente', 'text'],
  'tema.radioBorde': ['Radio de borde', 'text'],
  'textos.aviso': ['Aviso destacado', 'area'],
  'textos.inicio': ['Texto de inicio', 'area'],
  'textos.pie': ['Texto del pie', 'area'],
  'pwa.activa': ['Disponible como aplicación instalable', 'booleano'],
  'pwa.ofrecerInstalacion': ['Invitar a los clientes a instalarla', 'booleano'],
  'pwa.nombreCorto': ['Nombre corto bajo el ícono (vacío: el de la tienda)', 'text'],
  'pwa.iconoImagenId': ['Ícono de la aplicación (vacío: el logo)', 'imagen'],
  'pwa.colorFondo': ['Color de fondo al abrir', 'color'],
}
const RELACIONES = { 'pwa.iconoImagenId': 1 }
const COLORES_CON_CONTRASTE = ['tema.colorPrimario', 'tema.colorSecundario']

const valores = reactive({})
const errores = reactive({})
const guardando = ref(null)
const estadoPwa = ref(null)
const nombreCorto = computed(() => {
  const corto = valores['pwa.nombreCorto']
  return corto === '' || corto === undefined ? valores['marca.nombre'] : corto
})
const icono = computed(() => {
  for (const clave of ['pwa.iconoImagenId', 'marca.logoImagenId']) {
    if (typeof valores[clave] === 'string' && valores[clave] !== '') return valores[clave]
  }
  return null
})

/** Estado efectivo que calcula el back (motivo si no puede encenderse). */
async function cargarEstadoPwa() {
  try {
    estadoPwa.value = await http.get('/admin/configuracion/pwa')
  } catch (e) {
    avisos.error(e, 'no se pudo consultar el estado de la aplicación instalable')
  }
}

function campo({ clave, valor, guardado }) {
  const conocido = Object.hasOwn(CAMPOS, clave)
  let tipo = 'text'
  if (conocido) tipo = CAMPOS[clave][1]
  else if (typeof valor === 'boolean') tipo = 'booleano'
  else if (typeof valor === 'number') tipo = 'number'
  return { clave, tipo, guardado, etiqueta: conocido ? CAMPOS[clave][0] : clave, id: `config-${clave.replaceAll('.', '-')}` }
}

const { datos, cargando, error, cargar } = useRecurso('no se pudo cargar la configuración', async () => {
  const { claves } = await http.get('/admin/configuracion')
  for (const c of claves) valores[c.clave] = c.valor === null ? '' : c.valor
  const grupos = new Map()
  for (const c of claves) {
    const raiz = c.clave.split('.')[0]
    if (!grupos.has(raiz)) grupos.set(raiz, { raiz, titulo: Object.hasOwn(GRUPOS, raiz) ? GRUPOS[raiz] : raiz, campos: [] })
    grupos.get(raiz).campos.push(campo(c))
  }
  if (grupos.has('pwa')) await cargarEstadoPwa()
  return [...grupos.values()]
})
onMounted(cargar)

function guardar(c, valor) {
  delete errores[c.clave]
  if (COLORES_CON_CONTRASTE.includes(c.clave)) {
    const problema = errorContraste(valor)
    if (problema !== null) {
      errores[c.clave] = problema
      return Promise.resolve()
    }
  }
  if (c.clave === 'pwa.activa' && valor === false && estadoPwa.value?.activa === true) {
    return avisos.confirmar({
      titulo: 'Desactivar la aplicación',
      texto: 'El ícono ya instalado no se puede quitar desde la web: queda en el dispositivo y abre la tienda normal. ¿Desactivar?',
      peligro: true,
      alConfirmar: () => enviar(c, valor),
    })
  }
  return enviar(c, valor)
}

async function enviar(c, valor) {
  guardando.value = c.clave
  try {
    const cuerpo = c.tipo === 'number' ? Number(valor) : valor
    await http.put(`/admin/configuracion/${c.clave}`, { valor: cuerpo === '' ? null : cuerpo })
  } catch (e) {
    console.error(`[tienda] no se pudo guardar ${c.clave}:`, e)
    const detalle = e.errores?.[c.clave]
    errores[c.clave] = detalle === undefined ? e.message : detalle
    return
  } finally {
    guardando.value = null
  }
  valores[c.clave] = valor === null ? '' : valor
  c.guardado = true
  avisos.exito(`${c.etiqueta}: guardado`)
  if (estadoPwa.value !== null) await cargarEstadoPwa()
  try {
    await tienda.recargar()
  } catch (e) {
    avisos.error(e, 'se guardó, pero no se pudo actualizar la vista; recargá la página')
  }
}

async function subirImagen(c, archivo, recorte) {
  const { imagen_id } = await subirBinario(http, '/admin/configuracion/imagen', archivo, recorte)
  await enviar(c, imagen_id)
}
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Configuración</h1>
    <EstadoCarga :cargando="cargando && datos === null" :error="error" @reintentar="cargar">
      <section v-for="grupo in datos" :key="grupo.raiz" class="card card-body mb-3" :aria-label="grupo.titulo">
        <h2 class="h6">{{ grupo.titulo }}</h2>
        <template v-if="grupo.raiz === 'pwa' && estadoPwa !== null">
          <p class="alert py-2 small" :class="estadoPwa.activa ? 'alert-success' : 'alert-secondary'" role="status" data-estado-pwa>
            {{ estadoPwa.activa ? 'La tienda se puede instalar como aplicación.' : estadoPwa.mensaje }}
          </p>
          <figure class="text-center align-self-start" style="width: 7rem" aria-label="Vista previa de la aplicación instalada">
            <div class="border rounded-4 p-2 mb-1" :style="{ backgroundColor: valores['pwa.colorFondo'] }">
              <ImagenTienda :imagen-id="icono" alt="" proporcion="1 / 1" ajuste="contain" :fraccion="0.1" />
            </div>
            <figcaption class="small text-break">{{ nombreCorto }}</figcaption>
          </figure>
        </template>
        <form v-for="c in grupo.campos" :key="c.clave" class="mb-3" :data-clave="c.clave" @submit.prevent="guardar(c, valores[c.clave])">
          <template v-if="c.tipo === 'imagen'">
            <p class="form-label">{{ c.etiqueta }}</p>
            <div style="max-width: 12rem">
              <ImagenTienda :imagen-id="valores[c.clave] === '' ? null : valores[c.clave]" :alt="c.etiqueta" :fraccion="0.25" />
            </div>
            <template v-if="puedeEditar">
              <SubidorImagen :subir="(archivo, recorte) => subirImagen(c, archivo, recorte)" :etiqueta="`Reemplazar: ${c.etiqueta}`"
                :relacion="RELACIONES[c.clave]" :maximo-mb="8" />
              <button v-if="valores[c.clave] !== ''" type="button" class="btn btn-sm btn-outline-danger" @click="guardar(c, null)">Quitar</button>
            </template>
          </template>
          <template v-else>
            <label class="form-label" :for="c.id">{{ c.etiqueta }}</label>
            <div class="d-flex gap-2 align-items-start">
              <textarea v-if="c.tipo === 'area'" :id="c.id" v-model="valores[c.clave]" class="form-control" rows="3" maxlength="2000" :disabled="!puedeEditar"></textarea>
              <input v-else-if="c.tipo === 'booleano'" :id="c.id" v-model="valores[c.clave]" type="checkbox" class="form-check-input" :disabled="!puedeEditar" />
              <input v-else :id="c.id" v-model="valores[c.clave]" :type="c.tipo" class="form-control"
                :class="{ 'form-control-color': c.tipo === 'color' }" :disabled="!puedeEditar" />
              <button v-if="puedeEditar" type="submit" class="btn btn-primary btn-sm" :disabled="guardando !== null">Guardar</button>
            </div>
          </template>
          <div v-if="!c.guardado" class="form-text">Valor de la configuración del servidor.</div>
          <div v-if="errores[c.clave]" class="text-danger small" role="alert">{{ errores[c.clave] }}</div>
        </form>
      </section>
    </EstadoCarga>
  </div>
</template>
