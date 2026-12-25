import { useRoute, useRouter } from 'vue-router'
import { useTienda } from '../../core/contexto.js'

let consecutivo = 0
/** Prefijo de `id` único para asociar etiquetas cuando un formulario se repite en la página. */
export const idUnico = (prefijo) => `${prefijo}-${++consecutivo}`

/** Destino posterior al ingreso: solo rutas internas. */
export function volverSeguro(volver) {
  return typeof volver === 'string' && volver.startsWith('/') && !volver.startsWith('//') && !volver.includes('\\') ? volver : null
}

/** Token de los enlaces de email (`#t=...`) o `null`. */
export function tokenDeHash(hash) {
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('t')
  return token === '' ? null : token
}

export const mensajeError = (e) => (e.name === 'ErrorApi' ? e.message : 'Ocurrió un error inesperado. Probá de nuevo.')

export const emailValido = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

export function errorPassword(password) {
  if (password.length < 8) return 'La contraseña debe tener al menos 8 caracteres.'
  if (password.length > 128) return 'La contraseña admite hasta 128 caracteres.'
  return null
}

/**
 * Para los `catch` de las vistas con sesión. Si la sesión se cerró (el cliente HTTP la
 * borra ante 401 o ante el 400 de un token vencido) manda a ingresar y devuelve `true`.
 */
export function useSesionCuenta() {
  const { sso } = useTienda()
  const router = useRouter()
  const route = useRoute()
  return function sesionCerrada() {
    if (sso.isAuthenticated.value) return false
    router.replace({ name: 'ingresar', query: { volver: route.fullPath } })
    return true
  }
}
