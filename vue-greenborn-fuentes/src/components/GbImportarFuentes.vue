<script setup>
// Importación de un exportable de DaFont en tres pasos: subir y analizar, confirmar, e informe final.
import { computed, onBeforeUnmount, ref } from 'vue'

const props = defineProps({
  biblioteca: { type: Object, required: true },
  /** Habilita reemplazar fuentes existentes (permiso `editar`). */
  puedeReemplazar: { type: Boolean, default: false },
})
const emit = defineEmits(['terminada', 'error'])

const subida = ref(null) // 0 a 1 mientras sube
const importacion = ref(null)
const error = ref('')
const ocupado = ref(false)
const existentes = ref('omitir')
const aceptarDiferencias = ref(false)
let aborto = null
let reloj = null
let montado = true

const analisis = computed(() => importacion.value?.analisis)
const estado = computed(() => importacion.value?.estado ?? 'inicial')
const enCurso = computed(() => ['en_cola', 'importando'].includes(estado.value))
const resultado = computed(() => (enCurso.value ? null : importacion.value?.resultado))
const diferencias = computed(() => {
  const m = analisis.value?.manifiesto
  return m ? [
    { titulo: 'Faltan en el ZIP', ...m.faltantes },
    { titulo: 'No figuran en el manifiesto', ...m.sobrantes },
    { titulo: 'Tienen otro tamaño', ...m.tamanoDistinto },
  ].filter((d) => d.total > 0) : []
})

function informar(e) {
  console.log('[fuentes] Importación:', e.message)
  error.value = e.message
  emit('error', e)
}

async function subir(evento) {
  const [archivo] = evento.target.files
  evento.target.value = ''
  if (!archivo) return
  error.value = ''
  subida.value = 0
  aborto = new AbortController()
  try {
    const nueva = await props.biblioteca.analizarExportable(archivo, {
      alProgresar: (p) => { subida.value = p }, signal: aborto.signal,
    })
    if (montado) importacion.value = nueva
    else descartar(nueva.id)
  } catch (e) {
    if (e.codigo !== 'CANCELADA') informar(e)
    else console.log('[fuentes] Subida cancelada por el usuario')
  } finally {
    subida.value = null
  }
}

async function confirmar() {
  ocupado.value = true
  error.value = ''
  try {
    importacion.value = await props.biblioteca.confirmarImportacion(importacion.value.id, {
      existentes: existentes.value, aceptarDiferencias: aceptarDiferencias.value,
    })
    consultar()
  } catch (e) {
    informar(e)
  } finally {
    ocupado.value = false
  }
}

async function consultar() {
  try {
    importacion.value = await props.biblioteca.consultarImportacion(importacion.value.id)
    error.value = ''
  } catch (e) {
    // Un corte de red no detiene la importación del servidor: se sigue consultando.
    if (e.http === 404 || e.http === 403) {
      importacion.value = null
      informar(e)
      return
    }
    console.log('[fuentes] No se pudo consultar el avance:', e.message)
    error.value = `${e.message}. Reintentando…`
  }
  if (!montado) return
  if (enCurso.value) reloj = setTimeout(consultar, 1000)
  else emit('terminada', importacion.value)
}

const descartar = (id) => props.biblioteca.cancelarImportacion(id)
  .catch((e) => console.log('[fuentes] No se pudo descartar la importación:', e.message))

async function detener() {
  await descartar(importacion.value.id)
}

function reiniciar() {
  if (estado.value === 'analizada') descartar(importacion.value.id)
  importacion.value = null
  error.value = ''
  aceptarDiferencias.value = false
}

// Al cerrar se descarta lo que no se confirmó. Una importación en curso sigue en el servidor.
onBeforeUnmount(() => {
  montado = false
  clearTimeout(reloj)
  aborto?.abort()
  if (estado.value === 'analizada') descartar(importacion.value.id)
})
</script>

<template>
  <section class="gb-fuentes gb-fuentes__importar">
    <template v-if="estado === 'inicial'">
      <label v-if="subida === null" class="gb-fuentes__campo">
        Exportable de DaFont (.zip con indice_export.json)
        <input type="file" accept=".zip,application/zip" @change="subir" />
      </label>
      <template v-else>
        <p role="status">{{ subida < 1 ? `Subiendo… ${Math.round(subida * 100)} %` : 'Analizando el contenido…' }}</p>
        <progress :value="subida < 1 ? subida : null" max="1" aria-label="Avance de la subida" />
        <div class="gb-fuentes__pie"><button type="button" class="gb-fuentes__boton" @click="aborto.abort()">Cancelar</button></div>
      </template>
    </template>

    <template v-else-if="estado === 'analizada'">
      <dl class="gb-fuentes__resumen">
        <div><dt>Fuentes con archivo</dt><dd>{{ analisis.fuentes }}</dd></div>
        <div><dt>Ya están en la biblioteca</dt><dd>{{ analisis.yaExistentes }}</dd></div>
        <div><dt>Sin ZIP</dt><dd>{{ analisis.sinZip.total }}</dd></div>
        <div><dt>Con error de descarga</dt><dd>{{ analisis.conError.total }}</dd></div>
      </dl>
      <p class="gb-fuentes__nota">Versión {{ analisis.version }}<template v-if="analisis.generado"> · generado {{ analisis.generado }}</template></p>

      <div v-if="!analisis.manifiesto.coincide" class="gb-fuentes__aviso gb-fuentes__aviso--error" role="alert">
        <p>El contenido no coincide con el manifiesto: declara {{ analisis.manifiesto.totalDeclarado ?? 'un total desconocido de' }} archivos y hay {{ analisis.manifiesto.totalEncontrado }}.</p>
        <details v-for="d in diferencias" :key="d.titulo">
          <summary>{{ d.titulo }}: {{ d.total }}</summary>
          <ul><li v-for="r in d.ejemplos" :key="r">{{ r }}</li></ul>
        </details>
        <label class="gb-fuentes__casilla"><input v-model="aceptarDiferencias" type="checkbox" /> Importar igualmente lo que está</label>
      </div>

      <details v-if="analisis.sinZip.total">
        <summary>Fuentes sin ZIP: {{ analisis.sinZip.total }}</summary>
        <ul><li v-for="id in analisis.sinZip.ejemplos" :key="id">{{ id }}</li></ul>
      </details>
      <details v-if="analisis.conError.total">
        <summary>Fuentes con error de descarga: {{ analisis.conError.total }}</summary>
        <ul><li v-for="e in analisis.conError.ejemplos" :key="e.id">{{ e.id }}: {{ e.error }}</li></ul>
      </details>

      <fieldset v-if="analisis.yaExistentes && puedeReemplazar" class="gb-fuentes__opciones">
        <legend>Fuentes que ya están en la biblioteca</legend>
        <label class="gb-fuentes__casilla"><input v-model="existentes" type="radio" value="omitir" /> Dejarlas como están</label>
        <label class="gb-fuentes__casilla"><input v-model="existentes" type="radio" value="reemplazar" /> Reemplazarlas (se guarda un respaldo en el servidor)</label>
      </fieldset>
      <div class="gb-fuentes__pie">
        <button type="button" class="gb-fuentes__boton" @click="reiniciar">Descartar</button>
        <button
          type="button" class="gb-fuentes__boton gb-fuentes__boton--primario"
          :disabled="ocupado || (!analisis.manifiesto.coincide && !aceptarDiferencias)" @click="confirmar"
        >Importar</button>
      </div>
    </template>

    <template v-else-if="enCurso">
      <p role="status">{{ estado === 'en_cola' ? 'En espera…' : `Importando ${importacion.procesadas} de ${importacion.total}…` }}</p>
      <progress :value="importacion.procesadas" :max="importacion.total" aria-label="Avance de la importación" />
      <div class="gb-fuentes__pie"><button type="button" class="gb-fuentes__boton" @click="detener">Detener</button></div>
    </template>

    <template v-else>
      <p role="status">
        <strong>{{ { terminada: 'Importación terminada', cancelada: 'Importación detenida', fallida: 'La importación falló' }[estado] }}</strong>
        <template v-if="importacion.error">: {{ importacion.error }}</template>
      </p>
      <dl class="gb-fuentes__resumen">
        <div><dt>Importadas</dt><dd>{{ resultado.importadas.length }}</dd></div>
        <div><dt>Reemplazadas</dt><dd>{{ resultado.reemplazadas.length }}</dd></div>
        <div><dt>Omitidas</dt><dd>{{ resultado.omitidas.length }}</dd></div>
        <div><dt>Errores</dt><dd>{{ resultado.fallidas.length }}</dd></div>
      </dl>
      <details v-if="resultado.fallidas.length" open>
        <summary>Errores</summary>
        <ul><li v-for="(f, i) in resultado.fallidas" :key="i">{{ f.id }}<template v-if="f.archivo"> ({{ f.archivo }})</template>: {{ f.error }}</li></ul>
      </details>
      <details v-if="resultado.importadas.length + resultado.reemplazadas.length">
        <summary>Fuentes importadas y sus archivos</summary>
        <ul><li v-for="f in [...resultado.importadas, ...resultado.reemplazadas]" :key="f.id">{{ f.id }}: {{ f.archivos.join(', ') }}</li></ul>
      </details>
      <div class="gb-fuentes__pie"><button type="button" class="gb-fuentes__boton" @click="reiniciar">Importar otro archivo</button></div>
    </template>

    <p v-if="error" class="gb-fuentes__aviso gb-fuentes__aviso--error" role="alert">{{ error }}</p>
  </section>
</template>
