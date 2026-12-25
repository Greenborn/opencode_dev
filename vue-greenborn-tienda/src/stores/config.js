import { computed } from 'vue'
import { defineStore } from 'pinia'
import { useTienda } from '../core/contexto.js'
import { cargarConfigTienda } from '../core/config.js'
import { aplicarTema } from '../core/tema.js'

export const useTiendaConfigStore = defineStore('tienda-config', () => {
  const tienda = useTienda()
  const config = computed(() => tienda.config)
  const mediosPago = computed(() => tienda.config.medios_pago ?? [])
  const conCarrito = computed(() => tienda.config.venta.modo !== 'catalogo')

  async function recargar() {
    const nueva = await cargarConfigTienda(tienda.http)
    Object.assign(tienda.config, nueva)
    aplicarTema(tienda.config.tema)
  }

  return { config, mediosPago, conCarrito, recargar }
})
