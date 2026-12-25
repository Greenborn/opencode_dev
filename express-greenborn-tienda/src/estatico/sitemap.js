/** Índice de sitemaps y un archivo por tipo, dentro de los límites del protocolo. Función pura. */
import { escapar } from './metatags.js';

export const MAXIMO_URL = 50000;
export const MAXIMO_BYTES = 50 * 1024 * 1024;

const CABECERA = '<?xml version="1.0" encoding="UTF-8"?>\n';
const ABRE = `${CABECERA}<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n`;
const CIERRA = '</urlset>\n';

function entrada({ url, lastmod, imagen }) {
  const fecha = lastmod === null ? '' : `<lastmod>${escapar(lastmod)}</lastmod>`;
  const foto = imagen === null ? '' : `<image:image><image:loc>${escapar(imagen.url)}</image:loc><image:title>${escapar(imagen.titulo)}</image:title></image:image>`;
  return `<url><loc>${escapar(url)}</loc>${fecha}${foto}</url>\n`;
}

/**
 * `grupos`: `{ productos: [{ url, lastmod, imagen }], ... }` con URL absolutas.
 * Devuelve un Map nombre → XML que siempre incluye `sitemap.xml` (el índice).
 */
export function armarSitemaps({ base, grupos, maximoUrl = MAXIMO_URL, maximoBytes = MAXIMO_BYTES }) {
  const archivos = new Map();
  const indice = [];
  const margen = Buffer.byteLength(ABRE) + Buffer.byteLength(CIERRA);
  for (const [tipo, urls] of Object.entries(grupos)) {
    let parte = [];
    let bytes = margen;
    let ultima = null;
    let numero = 0;
    const cerrar = () => {
      if (parte.length === 0) return;
      numero += 1;
      const nombre = numero === 1 ? `sitemap-${tipo}.xml` : `sitemap-${tipo}-${numero}.xml`;
      archivos.set(nombre, `${ABRE}${parte.join('')}${CIERRA}`);
      indice.push({ nombre, lastmod: ultima });
      parte = [];
      bytes = margen;
      ultima = null;
    };
    for (const url of urls) {
      const texto = entrada(url);
      const largo = Buffer.byteLength(texto);
      if (parte.length >= maximoUrl || bytes + largo > maximoBytes) cerrar();
      parte.push(texto);
      bytes += largo;
      if (url.lastmod !== null && (ultima === null || url.lastmod > ultima)) ultima = url.lastmod;
    }
    cerrar();
  }
  const filas = indice.map(({ nombre, lastmod }) =>
    `<sitemap><loc>${escapar(`${base}/${nombre}`)}</loc>${lastmod === null ? '' : `<lastmod>${escapar(lastmod)}</lastmod>`}</sitemap>\n`);
  archivos.set('sitemap.xml', `${CABECERA}<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${filas.join('')}</sitemapindex>\n`);
  return archivos;
}
