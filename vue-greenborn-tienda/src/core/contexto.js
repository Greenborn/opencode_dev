import { inject } from 'vue'

export const CLAVE_TIENDA = Symbol('tienda')

/** `{ http, sso, config, base, imagenes }`; `config` es reactivo. Requiere `app.use(crearTiendaVue(...))`. */
export function useTienda() {
  const tienda = inject(CLAVE_TIENDA, null)
  if (!tienda) throw new Error('[tienda] falta app.use(crearTiendaVue({ http, sso, config }))')
  return tienda
}
