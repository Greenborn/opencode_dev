import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ficha, listado } from '../src/estatico/cuerpo.js';
import { grafo, organizacion, producto } from '../src/estatico/datosEstructurados.js';
import { aplicarPlantilla, armarEtiquetas, primero, resumir, scriptJsonLd, textoPlano, validarPlantilla } from '../src/estatico/metatags.js';

const RARO = 'Comillas "dobles" y \'simples\' <script>alert(1)</script> & $& $1 🧥';

const datos = (cambios = {}) => ({
  titulo: 'T', tituloSocial: 'T', descripcion: 'D', indexable: true, url: 'https://t.example/', tipo: 'website', sitio: 'S',
  locale: 'es-AR', imagen: { url: 'https://t.example/compartir/a.jpg', alt: 'S' }, twitter: null, colorTema: '#000000',
  iconos: { i32: '/compartir/i32.png', i180: '/compartir/i180.png' }, pwa: [], licencia: null, sitemap: null, producto: null, jsonLd: null,
  ...cambios,
});
const plantilla = '<!doctype html><html lang="en"><head><!--tienda:head--></head><body><div id="app"><!--tienda:cuerpo--></div></body></html>';

test('todo valor sale escapado y "$&" no se interpreta', () => {
  const etiquetas = armarEtiquetas(datos({ titulo: RARO, tituloSocial: RARO, descripcion: RARO, sitio: RARO, imagen: { url: 'https://t.example/a.jpg', alt: RARO } }));
  const html = aplicarPlantilla(plantilla, { etiquetas, cuerpo: listado({ titulo: RARO, enlaces: [{ ruta: '/x', nombre: RARO }] }), idioma: 'es-AR' });
  assert.ok(!html.includes('<script>alert'));
  assert.ok(!html.includes('"dobles"'));
  assert.match(html, /<title>Comillas &quot;dobles&quot; y &#39;simples&#39; &lt;script&gt;/);
  assert.ok(html.includes('&amp; $&amp; $1 🧥'), 'el patrón de reemplazo quedó literal');
  assert.match(html, /<html lang="es-AR">/);
  assert.ok(!html.includes('tienda:head') && !html.includes('tienda:cuerpo'));
});

test('el JSON-LD no puede cerrar su etiqueta', () => {
  const script = scriptJsonLd(grafo(organizacion({ nombre: '</script><img>', url: null, logo: null, email: null, telefono: null, redes: [null, 'javascript:x', 'https://x.example/a'] })));
  assert.equal(script.split('</script>').length, 2);
  const nodo = JSON.parse(script.slice(script.indexOf('>') + 1, script.lastIndexOf('<')))['@graph'][0];
  assert.equal(nodo.name, '</script><img>');
  assert.deepEqual(nodo.sameAs, ['https://x.example/a']);
  assert.ok(!('url' in nodo) && !('logo' in nodo));
});

test('etiquetas obligatorias sin valores vacíos; privadas sin canónica', () => {
  const salida = armarEtiquetas(datos()).join('\n');
  for (const nombre of ['description', 'og:title', 'og:description', 'og:type', 'og:site_name', 'og:locale', 'og:url', 'og:image',
    'og:image:width', 'og:image:height', 'og:image:alt', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image', 'theme-color']) {
    assert.match(salida, new RegExp(`(name|property)="${nombre}" content="[^"]+"`), nombre);
  }
  assert.match(salida, /rel="canonical"/);
  assert.doesNotMatch(salida, /twitter:site|content=""/);
  const privada = armarEtiquetas(datos({ indexable: false })).join('\n');
  assert.match(privada, /name="robots" content="noindex"/);
  assert.doesNotMatch(privada, /canonical|og:url/);
});

test('textos: último respaldo, Markdown a texto y corte sin partir palabras ni emojis', () => {
  assert.equal(primero(null, '  ', undefined, 'x'), 'x');
  assert.throws(() => primero('', null));
  assert.equal(textoPlano('# Hola\n\n**mundo** [link](https://x) ![img](y) <b>z</b>'), 'Hola mundo link z');
  const corto = resumir(`${'palabra '.repeat(40)}fin`);
  assert.ok(Array.from(corto).length <= 160);
  assert.match(corto, /palabra…$/);
  const emojis = resumir('🧥'.repeat(300));
  assert.equal(Array.from(emojis).length, 160);
  assert.ok(emojis.isWellFormed());
});

test('ofertas: un precio, varios o ninguno (M6)', () => {
  const base = { nombre: 'P', descripcion: 'd', sku: 's', marca: null, imagen: null, url: 'https://t.example/producto/p', moneda: 'ARS', disponible: true, valido_hasta: null };
  const uno = producto({ ...base, precios: [100] }).offers;
  assert.deepEqual([uno['@type'], uno.price], ['Offer', '1.00']);
  const varios = producto({ ...base, precios: [300, 100, 200] }).offers;
  assert.deepEqual([varios['@type'], varios.lowPrice, varios.highPrice, varios.offerCount], ['AggregateOffer', '1.00', '3.00', 3]);
  const sin = producto({ ...base, precios: [] });
  assert.ok(!('offers' in sin) && !('license' in sin) && !('brand' in sin));
});

test('el cuerpo de la ficha escapa y no inventa precio', () => {
  const html = ficha({ lista: [{ nombre: 'Inicio', ruta: '/' }], nombre: RARO, imagen: null, precio: null, disponible: false, descripcion: RARO });
  assert.doesNotMatch(html, /<script/);
  assert.match(html, /Sin stock/);
});

test('la plantilla exige las marcas y no puede traer metatags propios', () => {
  validarPlantilla(plantilla);
  validarPlantilla(`${plantilla}<!-- <title>comentado</title> -->`);
  assert.throws(() => validarPlantilla(plantilla.replace('<!--tienda:cuerpo-->', '')), /cuerpo/);
  for (const propio of ['<title>x</title>', '<meta name="description" content="x">', '<meta property="og:title" content="x">', '<link rel="canonical" href="x">']) {
    assert.throws(() => validarPlantilla(plantilla.replace('</head>', `${propio}</head>`)), /no puede traer/, propio);
  }
});
