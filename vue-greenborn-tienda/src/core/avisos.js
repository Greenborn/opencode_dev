import { useModal } from '@greenborn/vue-greenborn-modal-manager'

/** Avisos y confirmaciones; siempre en texto plano (pueden llevar datos de usuarios o del servidor). */
export function useAvisos() {
  const { mostrar_alerta, mostrar_confirm } = useModal()
  const alerta = (texto, tipo) => mostrar_alerta(texto, { tipo, texto_plano: true })
  return {
    info: (texto) => alerta(texto, 'info'),
    exito: (texto) => alerta(texto, 'success'),
    advertencia: (texto) => alerta(texto, 'warning'),
    /** Registra el error y muestra un mensaje comprensible. */
    error(error, contexto) {
      console.error(`[tienda] ${contexto}:`, error)
      alerta(error.name === 'ErrorApi' ? error.message : 'Ocurrió un error inesperado. Probá de nuevo.', 'error')
    },
    confirmar: ({ titulo, texto, alConfirmar, peligro = false }) =>
      mostrar_confirm({
        title: titulo,
        text: texto,
        texto_plano: true,
        confirmar_accion: alConfirmar,
        severity_confirmar: peligro ? 'danger' : 'primary',
      }),
  }
}
