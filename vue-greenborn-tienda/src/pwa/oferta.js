import { useAvisos } from '../core/avisos.js'
import { useTienda } from '../core/contexto.js'

export const INSTRUCCIONES_IOS = 'Para instalarla: tocá Compartir y después "Agregar a inicio".'

/** Devuelve la acción del botón "Instalar" (en iOS muestra las instrucciones). */
export function useInstalar() {
  const { pwa } = useTienda()
  const avisos = useAvisos()
  return async () => {
    try {
      if (await pwa.instalar() === 'instrucciones') avisos.info(INSTRUCCIONES_IOS)
    } catch (error) {
      avisos.error(error, 'no se pudo instalar la aplicación')
    }
  }
}
