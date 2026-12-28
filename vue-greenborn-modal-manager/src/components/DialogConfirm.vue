<template>
  <div v-if="parametros.html && !parametros.texto_plano" class="gmm-dialog-confirm gmm-html" v-html="html_seguro"></div>
  <div v-else class="gmm-dialog-confirm gmm-texto-plano">{{ parametros.texto }}</div>
</template>

<script setup>
import { computed } from 'vue'
import { sanitizar_html } from '../utils/sanitizarHtml.js'

const props = defineProps(['parametros'])

const html_seguro = computed(() =>
  props.parametros.html && !props.parametros.texto_plano ? sanitizar_html(props.parametros.texto) : ''
)
</script>
