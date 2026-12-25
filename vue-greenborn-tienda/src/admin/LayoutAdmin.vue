<script setup>
import { computed, inject, onMounted, onUnmounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { SideMenu, HAS_PERMISSION_KEY } from '@greenborn/vue-side-menu'
import '@greenborn/vue-side-menu/style.css'
import { ModalContainer, useModal } from '@greenborn/vue-greenborn-modal-manager'
import '@greenborn/vue-greenborn-modal-manager/style.css'
// Las vistas con CrudModulo no traen los estilos de la tabla: se cargan una vez para todo el panel.
import '@greenborn/vue-table-editor/style.css'
import { useTienda } from '../core/contexto.js'
import { useDocumentoDeRutas } from '../core/documento.js'
import { seccionesAdmin } from './menu.js'
import { crearPrepararImagen } from './componentes/recorte.js'
import { CLAVE_PREPARAR_IMAGEN } from './componentes/catalogo/util.js'

const route = useRoute()
const router = useRouter()
const { config, sso, pwa } = useTienda()
useDocumentoDeRutas()
// Recorte opcional antes de subir; el proyecto puede reemplazarlo con `app.provide`.
provide(CLAVE_PREPARAR_IMAGEN, inject(CLAVE_PREPARAR_IMAGEN, crearPrepararImagen(useModal())))
const ancho = window.matchMedia('(min-width: 768px)')
const escritorio = ref(ancho.matches)
const abierto = ref(false)

const tiene = (permiso) => sso.tienePermiso(permiso)
provide(HAS_PERMISSION_KEY, tiene)
const items = computed(() => seccionesAdmin(config).map((s) => ({ label: s.label, to: { name: s.name }, permiso: s.permiso })))
const permitido = computed(() => !route.meta.permiso || tiene(route.meta.permiso))

const alCambiarAncho = (e) => { escritorio.value = e.matches }
onMounted(() => ancho.addEventListener('change', alCambiarAncho))
onUnmounted(() => ancho.removeEventListener('change', alCambiarAncho))
watch(() => route.fullPath, () => { abierto.value = false })
watch(() => sso.isAuthenticated.value, (autenticado) => {
  if (!autenticado) router.push({ name: 'ingresar', query: { volver: route.fullPath } })
})

async function salir() {
  try {
    await pwa?.anularPush()
    await sso.logout()
  } catch (error) {
    console.error('[tienda] no se pudo cerrar la sesión:', error)
  }
}
</script>

<template>
  <div class="tienda-admin">
    <header class="navbar navbar-dark bg-dark fixed-top px-2 flex-nowrap" style="height: 56px">
      <button type="button" class="btn btn-outline-light btn-sm d-md-none me-2" :aria-expanded="abierto" @click="abierto = !abierto">Menú</button>
      <span class="navbar-brand me-auto text-truncate">{{ config.marca.nombre }}</span>
      <RouterLink to="/" class="btn btn-link btn-sm link-light text-nowrap">Ver tienda</RouterLink>
      <button type="button" class="btn btn-outline-light btn-sm" @click="salir">Salir</button>
    </header>
    <SideMenu :items="items" :visible="escritorio || abierto" title="Panel" @close="abierto = false" />
    <main class="tienda-admin__contenido p-2 p-md-3">
      <RouterView v-if="permitido" />
      <div v-else class="alert alert-warning" role="alert">No tenés permiso para ver esta sección.</div>
    </main>
    <ModalContainer />
  </div>
</template>

<style>
.tienda-admin__contenido { padding-top: 56px !important; margin-top: 0.75rem; min-width: 0; }
@media (min-width: 768px) {
  .tienda-admin__contenido { margin-left: 250px; }
}
</style>
