// Textos en español y escape para celdas que se pintan como HTML (TableEditor).
export const TEXTO_ESTADO_EJECUCION = {
  en_curso: 'En curso',
  completado: 'Completado',
  error: 'Error',
  cancelado: 'Cancelado',
};

export const TEXTO_ESTADO_PASO = {
  pendiente: 'Pendiente',
  en_curso: 'En curso',
  ok: 'OK',
  error: 'Error',
  omitido: 'Omitido',
  cancelado: 'Cancelado',
};

export const CLASE_ESTADO_EJECUCION = {
  en_curso: 'text-bg-primary',
  completado: 'text-bg-success',
  error: 'text-bg-danger',
  cancelado: 'text-bg-secondary',
};

export const CLASE_ESTADO_PASO = {
  pendiente: 'text-bg-light',
  en_curso: 'text-bg-primary',
  ok: 'text-bg-success',
  error: 'text-bg-danger',
  omitido: 'text-bg-light',
  cancelado: 'text-bg-secondary',
};

/** Escapa texto de usuario antes de pintarlo como HTML. */
export function escaparHtml(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
