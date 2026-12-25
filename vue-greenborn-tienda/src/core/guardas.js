import { inject } from 'vue'
import { CLAVE_TIENDA } from './contexto.js'

/** Guarda de ruta: verifica la sesión una vez y, sin ella, manda a ingresar. */
export async function exigirSesion(to) {
  // vue-router >= 4.3 ejecuta las guardas con el contexto de la app: se puede usar inject.
  const { sso } = inject(CLAVE_TIENDA)
  await sso.bootstrap()
  if (sso.isAuthenticated.value) return true
  return { name: 'ingresar', query: { volver: to.fullPath } }
}
