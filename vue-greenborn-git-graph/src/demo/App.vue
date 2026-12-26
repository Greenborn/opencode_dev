<template>
  <div style="height: 100vh">
    <GitRepoView v-model:zoom="zoom" :cargar="cargar" />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { GitRepoView } from '../index.js'

const zoom = ref(100)

async function cargar({ maxCount }) {
  const res = await fetch('/api/git-graph', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ maxCount }),
  })
  const datos = await res.json()
  if (!datos.success) throw new Error(datos.error)
  return { ...datos, isRepo: true, rootPath: 'demo' }
}
</script>
