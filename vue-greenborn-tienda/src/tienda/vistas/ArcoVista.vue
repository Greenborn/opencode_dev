<script setup>
import FormularioSolicitud from '../../componentes/solicitudes/FormularioSolicitud.vue'
</script>

<template>
  <div class="mx-auto" style="max-width: 36rem">
    <h1 class="h4">Solicitudes sobre mis datos</h1>
    <FormularioSolicitud>
      <p>
        Pedí el acceso, la rectificación, la cancelación o la oposición sobre tus datos personales.
        <RouterLink to="/derechos-arco">Qué significa cada derecho</RouterLink>.
      </p>
    </FormularioSolicitud>
  </div>
</template>
