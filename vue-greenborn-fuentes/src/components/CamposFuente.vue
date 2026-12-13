<script setup>
defineProps({
  datos: { type: Object, required: true }, // reactive del formulario que lo contiene
  categorias: { type: Array, required: true },
  soloLectura: { type: Boolean, default: false },
  nombreOpcional: { type: Boolean, default: false },
})
</script>

<template>
  <fieldset class="gb-fuentes__campos" :disabled="soloLectura">
    <label class="gb-fuentes__campo">
      Nombre
      <input
        v-model.trim="datos.nombre" class="gb-fuentes__control" maxlength="200" :required="!nombreOpcional"
        :placeholder="nombreOpcional ? 'El que declara el archivo' : null"
      />
    </label>
    <label class="gb-fuentes__campo">Autor <input v-model.trim="datos.autor" class="gb-fuentes__control" maxlength="200" /></label>
    <label class="gb-fuentes__campo">Licencia <input v-model.trim="datos.licencia" class="gb-fuentes__control" maxlength="255" /></label>
    <label class="gb-fuentes__campo">
      Categoría
      <input v-model.trim="datos.categoria" class="gb-fuentes__control" maxlength="150" list="gb-fuentes-categorias" />
      <datalist id="gb-fuentes-categorias"><option v-for="c in categorias" :key="c.categoria" :value="c.categoria" /></datalist>
    </label>
    <label class="gb-fuentes__campo">
      Etiquetas
      <input v-model.trim="datos.etiquetas" class="gb-fuentes__control" maxlength="500" placeholder="logo, titulares" />
    </label>
  </fieldset>
</template>
