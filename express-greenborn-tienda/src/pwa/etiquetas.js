/**
 * Etiquetas de PWA para el `<head>` de las páginas generadas. Función pura:
 * recibe el resultado de `tienda.servicios.pwa.estado()` y devuelve un texto por
 * etiqueta, ya escapado. Con la PWA inactiva no devuelve nada. `theme-color` y
 * el resto de los metatags son del generador de HTML.
 */
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapar = (texto) => String(texto).replace(/[&<>"']/g, (c) => ESCAPES[c]);

export function etiquetasPwa({ activa, nombre_corto, version }) {
  if (!activa) return [];
  return [
    '<link rel="manifest" href="/manifest.webmanifest">',
    `<meta name="apple-mobile-web-app-title" content="${escapar(nombre_corto)}">`,
    `<link rel="apple-touch-icon" href="/pwa/icono-apple-180.png?v=${escapar(version)}">`,
  ];
}
