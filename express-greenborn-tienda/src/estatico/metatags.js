/** Armado del `<head>` y de la plantilla. Funciones puras: todo valor sale escapado. */
import { escapar } from '../pwa/etiquetas.js';
import { CONDICION } from './terminos.js';

export { escapar };

const MARCA_HEAD = '<!--tienda:head-->';
const MARCA_CUERPO = '<!--tienda:cuerpo-->';

/** Markdown a texto corrido, sin etiquetas HTML. */
export function textoPlano(markdown) {
  if (markdown === null || markdown === undefined) return '';
  return String(markdown)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<\/?[a-zA-Z][^>]*>/g, ' ')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/[*_`~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Corta por palabra y por carácter completo (nunca parte un emoji). */
export function resumir(texto, maximo = 160) {
  const letras = Array.from(String(texto).replace(/\s+/g, ' ').trim());
  if (letras.length <= maximo) return letras.join('');
  const corte = letras.slice(0, maximo - 1).join('');
  const espacio = corte.lastIndexOf(' ');
  return `${(espacio > maximo / 2 ? corte.slice(0, espacio) : corte).replace(/[\s,;:.]+$/, '')}…`;
}

/** Primer texto con contenido de la cadena: el último escalón nunca está vacío. */
export function primero(...candidatos) {
  for (const candidato of candidatos) {
    if (candidato === null || candidato === undefined) continue;
    const texto = String(candidato).replace(/\s+/g, ' ').trim();
    if (texto !== '') return texto;
  }
  throw new Error('[tienda] estático: la cadena de textos no tiene último respaldo');
}

export const importe = (cent) => (cent / 100).toFixed(2);

/** JSON dentro de `<script>`: `<` escapado para que un dato no pueda cerrar la etiqueta. */
export const scriptJsonLd = (datos) => `<script type="application/ld+json">${JSON.stringify(datos).replace(/</g, '\\u003c')}</script>`;

const meta = (atributo, nombre, contenido) => `<meta ${atributo}="${nombre}" content="${escapar(contenido)}">`;
const og = (nombre, contenido) => meta('property', nombre, contenido);
const nombrada = (nombre, contenido) => meta('name', nombre, contenido);

/**
 * `p`: `{ titulo, tituloSocial, descripcion, indexable, url, tipo, sitio, locale, imagen, twitter,
 * colorTema, iconos, pwa, licencia, sitemap, producto, jsonLd }`. Las URL ya son absolutas y
 * seguras, o `null` (entonces su etiqueta no se emite).
 */
export function armarEtiquetas(p) {
  const descripcion = resumir(p.descripcion);
  const salida = [
    `<title>${escapar(p.titulo)}</title>`,
    nombrada('description', descripcion),
    nombrada('robots', p.indexable ? 'index, follow, max-image-preview:large' : 'noindex'),
  ];
  const url = p.indexable ? p.url : null;
  if (url !== null) salida.push(`<link rel="canonical" href="${escapar(url)}">`);
  salida.push(og('og:title', p.tituloSocial), og('og:description', descripcion), og('og:type', p.tipo),
    og('og:site_name', p.sitio), og('og:locale', p.locale.replace('-', '_')));
  if (url !== null) salida.push(og('og:url', url));
  if (p.imagen !== null) {
    salida.push(og('og:image', p.imagen.url), og('og:image:width', '1200'), og('og:image:height', '630'), og('og:image:alt', p.imagen.alt));
  }
  salida.push(nombrada('twitter:card', 'summary_large_image'), nombrada('twitter:title', p.tituloSocial),
    nombrada('twitter:description', descripcion));
  if (p.imagen !== null) salida.push(nombrada('twitter:image', p.imagen.url));
  if (p.twitter !== null) salida.push(nombrada('twitter:site', p.twitter));
  if (p.producto !== null) {
    const { precio_cent, moneda, disponible, marca } = p.producto;
    if (precio_cent !== null) salida.push(og('product:price:amount', importe(precio_cent)), og('product:price:currency', moneda));
    salida.push(og('product:availability', disponible ? 'in stock' : 'out of stock'));
    if (marca !== null) salida.push(og('product:brand', marca));
  }
  salida.push(nombrada('theme-color', p.colorTema));
  // Con la PWA activa su `apple-touch-icon` reemplaza al propio.
  if (p.iconos.i32 !== null) salida.push(`<link rel="icon" href="${escapar(p.iconos.i32)}">`);
  if (p.pwa.length === 0 && p.iconos.i180 !== null) salida.push(`<link rel="apple-touch-icon" href="${escapar(p.iconos.i180)}">`);
  salida.push(...p.pwa);
  if (p.licencia !== null) salida.push(`<link rel="license" href="${escapar(p.licencia)}" title="${escapar(CONDICION)}">`);
  if (p.sitemap !== null) salida.push(`<link rel="sitemap" type="application/xml" href="${escapar(p.sitemap)}">`);
  if (p.jsonLd !== null) salida.push(scriptJsonLd(p.jsonLd));
  return salida;
}

/** La plantilla debe traer las marcas y no traer metatags propios. */
export function validarPlantilla(plantilla) {
  for (const marca of [MARCA_HEAD, MARCA_CUERPO]) {
    if (plantilla.split(marca).length !== 2) throw new Error(`[tienda] estático: la plantilla debe traer una vez la marca ${marca}`);
  }
  const sinComentarios = plantilla.replace(/<!--[\s\S]*?-->/g, '');
  const prohibidos = [
    [/<title[\s>]/i, '<title>'],
    [/<meta\s[^>]*name\s*=\s*["']?(description|robots|theme-color|twitter:)/i, 'metatags description, robots, theme-color o twitter'],
    [/<meta\s[^>]*property\s*=\s*["']?(og:|product:)/i, 'metatags Open Graph'],
    [/<link\s[^>]*rel\s*=\s*["']?(canonical|license|manifest)/i, 'enlaces canonical, license o manifest'],
  ];
  for (const [patron, nombre] of prohibidos) {
    if (patron.test(sinComentarios)) throw new Error(`[tienda] estático: la plantilla no puede traer ${nombre} (los genera la tienda)`);
  }
}

/** `sinScripts`: para páginas que la SPA no conoce (quedan como HTML puro). */
export function aplicarPlantilla(plantilla, { etiquetas, cuerpo, idioma, sinScripts = false }) {
  const sinComentarios = plantilla.replace(/<!--[\s\S]*?-->/g, '');
  const previas = [];
  if (!/<meta\s[^>]*charset/i.test(sinComentarios)) previas.push('<meta charset="utf-8">');
  if (!/<meta\s[^>]*name\s*=\s*["']?viewport/i.test(sinComentarios)) {
    previas.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  }
  let salida = plantilla;
  // Un ícono propio de la plantilla se respeta.
  const conIcono = /<link\s[^>]*rel\s*=\s*["']?(shortcut )?icon["'\s>]/i.test(sinComentarios);
  const propias = conIcono ? etiquetas.filter((e) => !e.startsWith('<link rel="icon"')) : etiquetas;
  // Reemplazos con función: un "$&" en los datos no se interpreta.
  salida = salida.replace(MARCA_HEAD, () => [...previas, ...propias].join('\n'));
  salida = salida.replace(MARCA_CUERPO, () => cuerpo);
  salida = salida.replace(/<html\b([^>]*)>/i, (_todo, atributos) =>
    `<html lang="${escapar(idioma)}"${atributos.replace(/\s+lang\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i, '')}>`);
  return sinScripts ? salida.replace(/<script\b(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>\s*/gi, '') : salida;
}
