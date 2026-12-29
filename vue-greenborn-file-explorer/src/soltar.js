// Archivos del sistema arrastrados sobre el explorador.

// Solo archivos: arrastrar texto, enlaces o elementos de la página no cuenta.
export const traeArchivos = (dataTransfer) => Array.from(dataTransfer?.types || []).includes('Files')

// Lista de File soltados, sin las carpetas. Hay que llamarla durante el evento drop.
export function archivosSoltados(dataTransfer) {
  const items = Array.from(dataTransfer?.items || [])
  if (!items.length) return Array.from(dataTransfer?.files || [])
  return items
    .filter((i) => i.kind === 'file' && !i.webkitGetAsEntry?.()?.isDirectory)
    .map((i) => i.getAsFile())
    .filter(Boolean)
}
