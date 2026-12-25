const LOCALES = new Set(['localhost', '127.0.0.1', '[::1]']);

/** El navegador solo permite service worker, instalación y push con HTTPS o en localhost. */
export function origenSeguro(url) {
  const { protocol, hostname } = new URL(url);
  return protocol === 'https:' || LOCALES.has(hostname);
}
