import GbImagen from './GbImagen.vue'
import { CLAVE_CONFIG, crearConfig } from './config.js'
import { ANCHOS_PANTALLA, urlMiniatura } from './logica.js'
import { usePantalla } from './usePantalla.js'
import './imagenes.css'

/** Plugin: `app.use(GbImagenes, { base: '/api/imagenes', sso })`. Registra `<GbImagen>`. */
const GbImagenes = {
  install(app, opciones) {
    app.provide(CLAVE_CONFIG, crearConfig(opciones))
    app.component('GbImagen', GbImagen)
  },
}

export { GbImagen, GbImagenes, usePantalla, urlMiniatura, ANCHOS_PANTALLA }
export default GbImagenes
