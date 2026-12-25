<script setup>
// Dueño: agente 5D.
import AbmCuenta from '../../../componentes/cuenta/AbmCuenta.vue'
import FormularioFacturacion from '../../../componentes/cuenta/FormularioFacturacion.vue'
import { CONDICIONES_IVA } from '../../../componentes/cuenta/opciones.js'

const modelo = {
  alias: '', tipo_persona: 'fisica', razon_social: '', tipo_documento: 'DNI', numero_documento: '',
  condicion_iva: 'consumidor_final', domicilio_fiscal: '', codigo_postal: '', localidad: '', provincia: '', email: '',
  predeterminado: false,
}
const columnas = [
  { field: 'nombre', headerName: 'Nombre' },
  { field: 'documento', headerName: 'Documento' },
  { field: 'condicion', headerName: 'Condición IVA' },
  { field: 'predeterminado', headerName: 'Predeterminado' },
]
const aFila = (p) => ({
  nombre: p.alias ?? p.razon_social,
  documento: `${p.tipo_documento} ${p.numero_documento}`,
  condicion: CONDICIONES_IVA[p.condicion_iva],
  predeterminado: p.predeterminado ? 'Sí' : 'No',
})
</script>

<template>
  <AbmCuenta titulo="Datos de facturación" endpoint="/mi/facturacion" vacio="Todavía no guardaste perfiles de facturación."
    :modelo="modelo" :columnas="columnas" :a-fila="aFila" :formulario="FormularioFacturacion" />
</template>
