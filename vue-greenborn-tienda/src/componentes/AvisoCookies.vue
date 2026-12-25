<script setup>
import { ref } from 'vue'

const CLAVE = 'tienda_cookies_ok'
function aceptadas() {
  try {
    return localStorage.getItem(CLAVE) === '1'
  } catch (error) {
    console.error('[tienda] no se pudo leer el aviso de cookies:', error)
    return false
  }
}
const visible = ref(!aceptadas())
function aceptar() {
  visible.value = false
  try {
    localStorage.setItem(CLAVE, '1')
  } catch (error) {
    console.error('[tienda] no se pudo guardar el aviso de cookies:', error)
  }
}
</script>

<template>
  <div v-if="visible" class="border-top bg-body p-3 position-sticky bottom-0 d-flex flex-wrap gap-2 align-items-center justify-content-center small"
    role="region" aria-label="Aviso de privacidad" style="z-index: 1031">
    <span>Usamos almacenamiento del navegador para el carrito y tu sesión.</span>
    <button type="button" class="btn btn-primary btn-sm" @click="aceptar">Entendido</button>
  </div>
</template>
