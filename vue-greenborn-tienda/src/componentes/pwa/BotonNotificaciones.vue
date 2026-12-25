<script setup>
import { computed, ref, watch } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'

/** Avisos push de los pedidos propios. El permiso se pide solo al tocar el botón. */
const { pwa } = useTienda()
const avisos = useAvisos()
const activo = computed(() => pwa !== null && pwa.conPush.value)
const suscripto = ref(false)
const trabajando = ref(false)

watch(activo, async (si) => {
  if (!si) return
  try {
    suscripto.value = await pwa.suscripto()
  } catch (error) {
    console.error('[tienda] no se pudo leer la suscripción push:', error)
  }
}, { immediate: true })

async function alternar() {
  trabajando.value = true
  try {
    if (suscripto.value) {
      await pwa.anularPush()
      suscripto.value = await pwa.suscripto()
    } else {
      suscripto.value = await pwa.suscribir()
      if (!suscripto.value) avisos.advertencia('No se activaron los avisos. Revisá el permiso de notificaciones del navegador.')
    }
  } catch (error) {
    avisos.error(error, 'no se pudieron cambiar los avisos')
  } finally {
    trabajando.value = false
  }
}
</script>

<template>
  <div v-if="activo" class="my-3" data-notificaciones>
    <p v-if="pwa.pushExigeInstalar()" class="small text-body-secondary mb-0">
      Para recibir avisos de tus pedidos, primero instalá la app.
    </p>
    <button v-else-if="pwa.pushSoportado()" type="button" class="btn btn-outline-primary btn-sm" :disabled="trabajando" @click="alternar">
      {{ suscripto ? 'Desactivar avisos de pedidos' : 'Avisarme el estado de mis pedidos' }}
    </button>
  </div>
</template>
