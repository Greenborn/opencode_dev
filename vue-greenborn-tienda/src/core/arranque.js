import { createApp } from 'vue'
import PantallaError from '../componentes/PantallaError.vue'
import { cargarConfigTienda } from './config.js'

/**
 * Carga la configuración y llama a `montar(config)`. Si falla, muestra una
 * pantalla de error con reintento en `elemento`.
 */
export async function arrancarTienda({ elemento, http, montar }) {
  if (!elemento || !http || typeof montar !== 'function') {
    throw new Error('arrancarTienda: elemento, http y montar son obligatorios')
  }
  let config
  try {
    config = await cargarConfigTienda(http)
  } catch (error) {
    console.error('[tienda] no se pudo cargar la configuración:', error)
    const pantalla = createApp(PantallaError, {
      mensaje: error.message,
      alReintentar: () => {
        pantalla.unmount()
        return arrancarTienda({ elemento, http, montar })
      },
    })
    pantalla.mount(elemento)
    return false
  }
  await montar(config)
  return true
}
