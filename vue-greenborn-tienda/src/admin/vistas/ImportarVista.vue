<script setup>
import { computed, ref } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import ErroresFormulario from '../componentes/catalogo/ErroresFormulario.vue'
import { errorFormulario, useEnvio } from '../componentes/catalogo/formulario.js'
import { TAMANO_MAXIMO_CSV } from '../componentes/catalogo/util.js'

const { http } = useTienda()
const avisos = useAvisos()
const csv = ref(null)
const resultado = ref(null)
const aplicado = ref(false)
const { enviando, error, enviar } = useEnvio('importación CSV')

const ruta = (paso) => `/admin/importaciones/productos/${paso}`

async function elegir(evento) {
  const [archivo] = evento.target.files
  csv.value = null
  resultado.value = null
  aplicado.value = false
  if (archivo === undefined) return
  await enviar(async () => {
    if (archivo.size > TAMANO_MAXIMO_CSV) throw errorFormulario('El archivo supera los 2 MB.')
    csv.value = await archivo.text()
    resultado.value = await http.post(ruta('previsualizar'), { csv: csv.value })
  })
}

function aplicar() {
  avisos.confirmar({
    titulo: 'Importar productos',
    texto: `Se van a importar ${resultado.value.resumen.total} filas. ¿Continuar?`,
    alConfirmar: () => enviar(async () => {
      try {
        resultado.value = await http.post(ruta('aplicar'), { csv: csv.value })
      } catch (e) {
        // Con errores no se importa nada: se muestra el detalle por fila.
        if (e.codigo === 'IMPORTACION_CON_ERRORES' && e.datos) resultado.value = e.datos
        throw e
      }
      aplicado.value = true
      csv.value = null
      avisos.exito('Importación completada.')
    }),
  })
}

const acciones = { crear: 'Crear producto', variante: 'Agregar variante', actualizar: 'Actualizar' }
const columnas = [
  { field: 'fila', headerName: 'Fila' },
  { field: 'sku', headerName: 'SKU' },
  { field: 'accion', headerName: 'Acción', texto: (l) => (l.accion === null ? '' : acciones[l.accion]) },
  {
    field: 'errores',
    headerName: 'Errores',
    texto: (l) => (l.errores === null ? '' : Object.entries(l.errores).map(([c, m]) => (c === '' ? m : `${c}: ${m}`)).join('; ')),
  },
]
const filas = computed(() => resultado.value.detalle)
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Importar productos (CSV)</h1>
    <p class="small text-body-secondary">
      Columnas: sku (obligatoria), slug, nombre, descripcion, marca, categoria (Padre &gt; Hija), atributos (Talle=M|Color=Rojo),
      precio, precio_tachado, stock, estado, codigo_barras, peso_g. Separador «;» o «,». Hasta 2000 filas y 2 MB.
    </p>
    <label for="imp-archivo" class="form-label">Archivo CSV</label>
    <input id="imp-archivo" type="file" accept=".csv,text/csv" class="form-control mb-2" :disabled="enviando" @change="elegir" />
    <div v-if="enviando" role="status">Procesando…</div>
    <ErroresFormulario :error="error" />

    <section v-if="resultado" aria-label="Resultado">
      <p role="status">
        {{ aplicado ? 'Importado.' : 'Vista previa (todavía no se guardó nada).' }}
        {{ resultado.resumen.total }} filas: {{ resultado.resumen.crear }} productos nuevos, {{ resultado.resumen.variante }} variantes,
        {{ resultado.resumen.actualizar }} actualizaciones, {{ resultado.resumen.errores }} con error.
      </p>
      <button v-if="!aplicado && csv !== null" type="button" class="btn btn-primary mb-2" data-test="aplicar"
        :disabled="enviando || resultado.resumen.errores > 0" @click="aplicar">Importar</button>
      <TablaAdmin nombre="importacion" clave="fila" :columnas="columnas" :filas="filas" />
    </section>
  </div>
</template>
