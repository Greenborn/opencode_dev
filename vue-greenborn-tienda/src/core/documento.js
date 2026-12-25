/**
 * `title` y `canonical` al navegar (3.20 L). La primera vista conserva los del HTML
 * estático; las demás etiquetas no las genera el front.
 */
import { watch } from 'vue'
import { useRoute } from 'vue-router'
import { useTienda } from './contexto.js'

/** Igual que en el generador del back: esas rutas no llevan canónica. */
const PRIVADA = /^\/(carrito|checkout|pedido|solicitudes|cuenta|login|login-redirect|registro|admin)(\/|$)/
const SIN_INDEXAR = ['buscar', 'no-encontrada']
const ORIGEN_SEGURO = /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$))/
const TITULOS = {
  productos: 'Productos',
  buscar: 'Buscar',
  arrepentimiento: 'Arrepentimiento de compra',
  arco: 'Solicitudes sobre mis datos',
  privacidad: 'Política de privacidad',
  terminos: 'Términos y condiciones',
  'derechos-arco': 'Derechos ARCO',
  solicitud: 'Seguimiento de solicitud',
  'no-encontrada': 'Página no encontrada',
}

export function crearDocumento({ config, documento = document }) {
  const conTituloPropio = documento.title.trim() !== ''
  let primera = null
  let actual = null
  let navegado = false

  /** En la primera vista con HTML estático no se toca nada. */
  const intacto = () => conTituloPropio && !navegado
  const titulo = (nombre) => {
    documento.title = nombre === undefined ? config.marca.nombre : `${nombre} | ${config.marca.nombre}`
  }

  function canonica(ruta) {
    const [enlace, ...sobrantes] = documento.head.querySelectorAll('link[rel="canonical"]')
    sobrantes.forEach((e) => e.remove())
    const base = config.marca.urlPublica
    if (ruta === null || typeof base !== 'string' || !ORIGEN_SEGURO.test(base)) {
      enlace?.remove()
      return
    }
    const destino = enlace === undefined ? documento.createElement('link') : enlace
    destino.setAttribute('rel', 'canonical')
    const limpia = ruta.replace(/\/+$/, '')
    destino.setAttribute('href', `${base.replace(/\/+$/, '')}${limpia === '' ? '/' : limpia}`)
    if (enlace === undefined) documento.head.appendChild(destino)
  }

  return {
    /** Cambio de ruta: título por defecto y canónica. Un cambio de query no cuenta. */
    navegar(route) {
      // Antes de resolverse la primera navegación no hay ruta.
      if (route.matched.length === 0 || route.path === actual) return
      actual = route.path
      if (primera === null) primera = route.path
      else if (route.path !== primera) navegado = true
      if (intacto()) return
      titulo(Object.hasOwn(TITULOS, route.name) ? TITULOS[route.name] : undefined)
      canonica(PRIVADA.test(route.path) || SIN_INDEXAR.includes(route.name) ? null : route.path)
    },
    /** Nombre de lo que muestra la vista, cuando llegan sus datos. */
    nombrar(ruta, nombre) {
      if (ruta === actual && !intacto()) titulo(nombre)
    },
    /** La vista pidió algo que no existe. */
    noEncontrada(ruta) {
      if (ruta !== actual || intacto()) return
      titulo(TITULOS['no-encontrada'])
      canonica(null)
    },
  }
}

/** Lo llaman los marcos (tienda y panel); un marco propio también debe llamarlo. */
export function useDocumentoDeRutas() {
  const route = useRoute()
  const { documento } = useTienda()
  watch(() => route.path, () => documento.navegar(route), { immediate: true })
}
