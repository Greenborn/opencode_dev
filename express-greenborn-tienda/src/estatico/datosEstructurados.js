/** JSON-LD (schema.org). Funciones puras; el escapado lo hace `scriptJsonLd`. */
import { importe } from './metatags.js';
import { CONDICION } from './terminos.js';

const sinVacios = (objeto) => Object.fromEntries(Object.entries(objeto)
  .filter(([, v]) => v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0)));

export const grafo = (...nodos) => ({ '@context': 'https://schema.org', '@graph': nodos.filter((n) => n !== null) });

/** Propiedades de atribución: solo para obras creativas (WebSite, WebPage), nunca para Product. */
const atribucion = ({ licencia, credito }) => (licencia === null ? {} : {
  license: licencia, usageInfo: licencia, creditText: credito, conditionsOfAccess: CONDICION,
});

export const organizacion = ({ nombre, url, logo, email, telefono, redes }) => sinVacios({
  '@type': 'Organization', name: nombre, url, logo, email, telephone: telefono,
  sameAs: redes.filter((r) => typeof r === 'string' && r.startsWith('https://') && URL.canParse(r)),
});

export const sitioWeb = ({ nombre, url, licencia, credito }) =>
  sinVacios({ '@type': 'WebSite', name: nombre, url, ...atribucion({ licencia, credito }) });

export const paginaWeb = ({ nombre, url, licencia, credito }) =>
  sinVacios({ '@type': 'WebPage', name: nombre, url, ...atribucion({ licencia, credito }) });

/** `migas`: `[{ nombre, url }]`. */
export const listaMigas = (migas) => ({
  '@type': 'BreadcrumbList',
  itemListElement: migas.map((m, i) => sinVacios({ '@type': 'ListItem', position: i + 1, name: m.nombre, item: m.url })),
});

/** `precios`: importes en centavos de las variantes (vacío: no se publica ningún precio). */
export function producto({ nombre, descripcion, sku, marca, imagen, url, precios, moneda, disponible, valido_hasta }) {
  let offers = null;
  if (precios.length > 0) {
    const menor = Math.min(...precios);
    const mayor = Math.max(...precios);
    const comunes = {
      url,
      priceCurrency: moneda,
      availability: `https://schema.org/${disponible ? 'InStock' : 'OutOfStock'}`,
      priceValidUntil: valido_hasta,
    };
    offers = sinVacios(menor === mayor
      ? { '@type': 'Offer', price: importe(menor), ...comunes }
      : { '@type': 'AggregateOffer', lowPrice: importe(menor), highPrice: importe(mayor), offerCount: precios.length, ...comunes });
  }
  return sinVacios({
    '@type': 'Product', name: nombre, description: descripcion, sku,
    brand: marca === null ? null : { '@type': 'Brand', name: marca }, image: imagen, url, offers,
  });
}
