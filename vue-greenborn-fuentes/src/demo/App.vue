<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { ModalContainer } from '@greenborn/vue-greenborn-modal-manager'
import { GbGestorFuentes, GbSelectorFuente, crearBibliotecaFuentes, cssFamilia } from '../index.js'

// En una aplicación real: permisos de useSsoAuth() y cabecera Authorization.
const ACCIONES = ['listar', 'ver', 'crear', 'editar', 'eliminar']
const acciones = ref([...ACCIONES])
const permisos = computed(() => acciones.value.map((a) => `fuentes.${a}`))
const biblioteca = crearBibliotecaFuentes({
  apiBase: '/api/fuentes',
  obtenerHeaders: () => ({ 'x-demo-permisos': permisos.value.join(',') }),
})

const CLAVE = 'demo-fuentes'
const fuente = ref(JSON.parse(localStorage.getItem(CLAVE)))
const cargada = ref(null)
const lienzo = ref(null)
watch(fuente, (f) => localStorage.setItem(CLAVE, JSON.stringify(f)))
watch(cargada, async (f) => {
  await nextTick()
  const ctx = lienzo.value.getContext('2d')
  ctx.clearRect(0, 0, 600, 110)
  ctx.font = `${f.estilo} ${f.peso} 48px ${cssFamilia(f.familia)}`
  ctx.fillText('Canvas: Hola 123', 10, 70)
})
</script>

<template>
  <main>
    <h1>Biblioteca de fuentes</h1>
    <p>Permisos: <label v-for="a in ACCIONES" :key="a"><input v-model="acciones" type="checkbox" :value="a" /> {{ a }} </label></p>
    <h2>Selector en un editor</h2>
    <GbSelectorFuente v-model="fuente" :biblioteca="biblioteca" @fuente="cargada = $event" @error="(e) => console.log(e)" />
    <div v-if="cargada" class="lienzos">
      <canvas ref="lienzo" width="600" height="110" />
      <svg width="600" height="110"><text x="10" y="70" font-size="48" :font-family="cssFamilia(cargada.familia)" :font-weight="cargada.peso" :font-style="cargada.estilo">SVG: Hola 123</text></svg>
      <code>{{ cargada }}</code>
    </div>
    <h2>Catálogo</h2>
    <GbGestorFuentes :key="permisos.join()" :biblioteca="biblioteca" :permisos="permisos" />
    <ModalContainer />
  </main>
</template>

<style>
body { margin: 0; font-family: system-ui, sans-serif; }
main { max-width: 1200px; margin: 0 auto; padding: 1rem; }
h1 { font-size: 1.4rem; } h2 { font-size: 1.1rem; margin-top: 1.5rem; }
.lienzos { display: grid; gap: .5rem; margin-top: .5rem; } .lienzos > * { max-width: 100%; }
code { font-size: .8rem; overflow-wrap: anywhere; }
</style>
