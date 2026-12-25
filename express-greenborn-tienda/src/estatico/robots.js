/** `robots.txt`: contenido público permitido, rutas privadas bloqueadas y condición de atribución. */
import { rutasPrivadas } from './rutas.js';
import { CONDICION } from './terminos.js';

const API_PRIVADA = ['admin', 'mi', 'carrito', 'checkout', 'pedidos', 'solicitudes'].map((r) => `/api/tienda/${r}`);

export function armarRobots({ base, atribucion, terminos, imagenesBase, privadas = rutasPrivadas() }) {
  // La API pública no se bloquea: sin ella un buscador que ejecuta JavaScript ve un error.
  const permitidas = ['/', '/api/tienda/', `${imagenesBase.replace(/\/+$/, '')}/`];
  const bloqueadas = [...privadas.map((r) => (r === 'pedido' ? '/pedido/' : `/${r}`)), ...API_PRIVADA, '/api/user'];
  const lineas = [`# ${CONDICION}`, `# Atribución sugerida: ${atribucion}`];
  if (terminos !== null) lineas.push(`# Términos de uso de los datos: ${terminos}`);
  lineas.push('', 'User-agent: *', ...permitidas.map((r) => `Allow: ${r}`), ...bloqueadas.map((r) => `Disallow: ${r}`));
  if (base !== null) lineas.push('', `Sitemap: ${base}/sitemap.xml`);
  return `${lineas.join('\n')}\n`;
}
