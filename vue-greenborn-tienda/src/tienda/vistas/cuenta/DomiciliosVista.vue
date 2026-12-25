<script setup>
// Dueño: agente 5D.
import AbmCuenta from '../../../componentes/cuenta/AbmCuenta.vue'
import FormularioDomicilio from '../../../componentes/cuenta/FormularioDomicilio.vue'

const modelo = {
  alias: '', destinatario: '', telefono: '', calle: '', numero: '', piso: '', depto: '',
  codigo_postal: '', localidad: '', provincia: '', referencias: '', predeterminado: false,
}
const columnas = [
  { field: 'nombre', headerName: 'Nombre' },
  { field: 'direccion', headerName: 'Dirección' },
  { field: 'localidad', headerName: 'Localidad' },
  { field: 'predeterminado', headerName: 'Predeterminado' },
]
const aFila = (d) => ({
  nombre: d.alias ?? d.destinatario,
  direccion: [d.calle, d.numero, d.piso, d.depto].filter(Boolean).join(' '),
  localidad: `${d.localidad}, ${d.provincia} (${d.codigo_postal})`,
  predeterminado: d.predeterminado ? 'Sí' : 'No',
})
</script>

<template>
  <AbmCuenta titulo="Mis domicilios" endpoint="/mi/domicilios" vacio="Todavía no guardaste domicilios."
    :modelo="modelo" :columnas="columnas" :a-fila="aFila" :formulario="FormularioDomicilio" />
</template>
