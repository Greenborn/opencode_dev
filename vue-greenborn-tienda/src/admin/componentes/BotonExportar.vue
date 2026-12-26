<script setup>
// Descarga el CSV de un listado del panel con los filtros aplicados.
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import { useEnvio } from './catalogo/formulario.js'

const props = defineProps({
  recurso: { type: String, required: true },
  permiso: { type: String, required: true },
  filtros: { type: Function, required: true },
})
const { http, sso } = useTienda()
const avisos = useAvisos()
const puede = sso.tienePermiso(props.permiso)
const { enviando, error, enviar } = useEnvio(`no se pudo exportar ${props.recurso}`)

async function exportar() {
  await enviar(async () => {
    const blob = await http.get(`/admin/exportaciones/${props.recurso}`, { params: props.filtros(), archivo: true })
    const url = URL.createObjectURL(blob)
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = `${props.recurso}.csv`
    enlace.click()
    URL.revokeObjectURL(url)
  })
  if (error.value) avisos.error(error.value, `no se pudo exportar ${props.recurso}`)
}
</script>

<template>
  <button v-if="puede" type="button" class="btn btn-outline-secondary" data-test="exportar" :disabled="enviando" @click="exportar">
    Exportar CSV
  </button>
</template>
