<script setup>
// Contenido del modal de una fuente: datos editables y variantes. Sin permiso, solo lectura.
import { reactive, ref } from 'vue'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import CamposFuente from './CamposFuente.vue'
import GbMuestraFuente from './GbMuestraFuente.vue'

const props = defineProps({ parametros: { type: Object, required: true } })
const { biblioteca, puede, categorias, texto, alCambiar, _modal_cod } = props.parametros
const { ocultar_modal, mostrar_confirm } = useModal()

const fuente = ref(props.parametros.fuente)
const { nombre, autor, licencia, categoria, etiquetas, activa } = fuente.value
const datos = reactive({ nombre, autor, licencia, categoria, etiquetas, activa })
const ocupado = ref(false)
const error = ref('')
const aviso = ref('')

async function ejecutar(accion) {
  ocupado.value = true
  error.value = ''
  aviso.value = ''
  try {
    await accion()
    alCambiar()
  } catch (e) {
    console.log('[fuentes]', e.message)
    error.value = e.message
  } finally {
    ocupado.value = false
  }
}

const guardar = () => ejecutar(async () => {
  await biblioteca.editar(fuente.value.id, { ...datos })
  ocultar_modal(_modal_cod)
})

function agregar(evento) {
  const archivos = [...evento.target.files]
  evento.target.value = ''
  if (archivos.length === 0) return
  ejecutar(async () => {
    const { data, errores } = await biblioteca.agregarVariantes(fuente.value.id, archivos)
    fuente.value = data
    if (errores.length) aviso.value = `Se descartaron: ${errores.map((e) => e.archivo).join(', ')}`
  })
}

const quitar = (v) => mostrar_confirm({
  title: 'Quitar variante',
  text: `Se eliminará "${v.variante}" (${v.nombre_original}).\nLos documentos que la usen dejarán de mostrarla.`,
  texto_plano: true,
  severity_confirmar: 'danger',
  confirmar_accion: () => ejecutar(async () => {
    fuente.value = await biblioteca.quitarVariante(fuente.value.id, v.id)
  }),
})

const descargar = (v) => ejecutar(async () => {
  const url = URL.createObjectURL(await biblioteca.archivo(v.id))
  const enlace = Object.assign(document.createElement('a'), { href: url, download: v.nombre_original })
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
})
</script>

<template>
  <form class="gb-fuentes gb-fuentes__ficha" @submit.prevent="guardar">
    <CamposFuente :datos="datos" :categorias="categorias" :solo-lectura="!puede('editar')" />
    <label class="gb-fuentes__casilla">
      <input v-model="datos.activa" type="checkbox" :disabled="!puede('editar')" /> Disponible en los selectores
    </label>

    <h3 class="gb-fuentes__subtitulo">Variantes</h3>
    <ul class="gb-fuentes__variantes">
      <li v-for="v in fuente.variantes" :key="v.id">
        <div class="gb-fuentes__variante-texto">
          <GbMuestraFuente v-if="puede('ver')" :biblioteca="biblioteca" :variante="v" :texto="texto || fuente.nombre" />
          <small>{{ v.variante }} · {{ v.familia }} · peso {{ v.peso }} · {{ v.formato.toUpperCase() }} · {{ Math.ceil(v.bytes / 1024) }} KB</small>
        </div>
        <button v-if="puede('ver')" type="button" class="gb-fuentes__boton" @click="descargar(v)">Descargar</button>
        <button
          v-if="puede('editar') && fuente.variantes.length > 1"
          type="button" class="gb-fuentes__boton gb-fuentes__boton--peligro" :disabled="ocupado" @click="quitar(v)"
        >Quitar</button>
      </li>
    </ul>
    <label v-if="puede('editar')" class="gb-fuentes__campo">
      Agregar archivos
      <input type="file" multiple accept=".ttf,.otf,.woff,.zip" :disabled="ocupado" @change="agregar" />
    </label>

    <p v-if="aviso" class="gb-fuentes__aviso" role="status">{{ aviso }}</p>
    <p v-if="error" class="gb-fuentes__aviso gb-fuentes__aviso--error" role="alert">{{ error }}</p>
    <div class="gb-fuentes__pie">
      <button type="button" class="gb-fuentes__boton" @click="ocultar_modal(_modal_cod)">Cerrar</button>
      <button v-if="puede('editar')" class="gb-fuentes__boton gb-fuentes__boton--primario" :disabled="ocupado">Guardar</button>
    </div>
  </form>
</template>
