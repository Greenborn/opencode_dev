import { inject } from 'vue'

export const CLAVE_CONFIG_CARD = Symbol('dashboard-cards-config')

/**
 * Configuración propia de la card, independiente en cada pestaña donde aparece.
 * `obtener(nombre)` es reactivo; `guardar(nombre, valor)` la persiste en la preferencia del usuario.
 * Fuera de una card del dashboard no guarda nada.
 */
export function useCardConfig() {
  return inject(CLAVE_CONFIG_CARD, { obtener: () => undefined, guardar: () => {} })
}
