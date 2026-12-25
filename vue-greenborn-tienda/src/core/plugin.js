import { reactive } from 'vue'
import { GbImagenes } from '@greenborn/vue-greenborn-imagenes'
import { CLAVE_TIENDA } from './contexto.js'
import { aplicarTema } from './tema.js'
import { crearDocumento } from './documento.js'
import { crearCicloPwa } from '../pwa/ciclo.js'

/**
 * `imagenes: { base }` es la URL donde el proyecto monta express-greenborn-imagenes (o `null`).
 * `pwa`: funciones de vue-greenborn-pwa y `useAutoUpdatePwa` (o `null`); ver README.
 */
export function crearTiendaVue({ http, sso, config, base = '/', imagenes = null, pwa = null } = {}) {
  for (const [nombre, valor] of Object.entries({ http, sso, config })) {
    if (!valor) throw new Error(`crearTiendaVue: ${nombre} es obligatorio`)
  }
  return {
    install(app) {
      const contexto = { http, sso, base, imagenes, config: reactive(structuredClone(config)) }
      contexto.pwa = pwa === null ? null : crearCicloPwa({ pwa, http, sso, config: contexto.config })
      contexto.documento = crearDocumento({ config: contexto.config })
      app.provide(CLAVE_TIENDA, contexto)
      if (imagenes) app.use(GbImagenes, { base: imagenes.base, sso })
      aplicarTema(config.tema)
      // El HTML estático ya trae el título de la página: no se pisa.
      if (document.title.trim() === '') document.title = config.marca.nombre
    },
  }
}
