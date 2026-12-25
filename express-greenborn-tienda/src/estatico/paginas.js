/** Arma cada página (etiquetas, JSON-LD y cuerpo) a partir de lo leído en la pasada. */
import { conAncestras } from '../catalogo/comun.js';
import { DOCUMENTOS } from '../legal/textos.js';
import { etiquetasPwa } from '../pwa/etiquetas.js';
import { origenSeguro } from '../config/origen.js';
import * as cuerpos from './cuerpo.js';
import * as ld from './datosEstructurados.js';
import { aplicarPlantilla, armarEtiquetas, primero, resumir, textoPlano } from './metatags.js';
import { RUTA_TERMINOS, slugValido } from './rutas.js';
import { armarLlms } from './llms.js';
import { armarRobots } from './robots.js';
import { armarSitemaps } from './sitemap.js';
import { armarTerminos, textoAtribucion } from './terminos.js';

const ENLACES = 24;

/** Contexto común de una pasada: configuración vigente, textos generales, íconos e imagen principal. */
export async function prepararSitio(ctx, { compartir, lectura, plantilla, imagenesBase, privadas }) {
  const valores = await ctx.servicios.configuracion.vigente();
  const seo = await ctx.servicios.configuracion.seo();
  const { marca, textos, region, tema, venta } = valores;
  const base = origenSeguro(marca.urlPublica) ? marca.urlPublica.replace(/\/+$/, '') : null;
  const avisos = [];
  if (base === null) avisos.push('sin_https');

  let principal = await compartir.paraCompartir(seo.valores.imagenId);
  if (principal === null) {
    principal = await compartir.predeterminada();
    avisos.push('imagen_predeterminada');
  }
  if (seo.valores.terminos === null) avisos.push('terminos_predeterminados');
  const pwa = await ctx.servicios.pwa.estado(valores);
  const iconoId = valores.pwa.iconoImagenId === null ? marca.logoImagenId : valores.pwa.iconoImagenId;

  const absoluta = (ruta) => (base === null ? null : `${base}${ruta}`);
  const urlImagen = (ruta) => (/^https?:\/\//.test(ruta) ? ruta : absoluta(ruta));
  const listaId = venta.mostrarPrecios === 'todos' ? (await ctx.servicios.precios.listaPredeterminada()).id : null;
  const moneda = new Intl.NumberFormat(region.locale, { style: 'currency', currency: region.moneda });

  return {
    ctx, lectura, compartir, plantilla, privadas, valores, seo, base, avisos, principal, absoluta, urlImagen, listaId, imagenesBase,
    nombre: marca.nombre,
    descripcion: primero(textoPlano(seo.valores.descripcion), textoPlano(textos.inicio), `Tienda en línea de ${marca.nombre}`),
    atribucion: textoAtribucion({ atribucion: seo.valores.atribucion, nombre: marca.nombre, base }),
    terminos: absoluta(RUTA_TERMINOS),
    pwa: etiquetasPwa(pwa),
    iconos: await compartir.iconos(iconoId),
    colorTema: tema.colorPrimario,
    idioma: region.locale,
    precio: (cent) => moneda.format(cent / 100),
  };
}

/** HTML completo de una página. `ruta` es `null` en las que no tienen canónica. */
function html(s, {
  titulo, tituloSocial = titulo, descripcion = s.descripcion, ruta = null, indexable = true, tipo = 'website',
  imagen = null, alt = s.nombre, producto = null, jsonLd = null, cuerpo = '', sinScripts = false, inicio = false,
}) {
  const url = s.urlImagen(imagen === null ? s.principal : imagen);
  const etiquetas = armarEtiquetas({
    titulo, tituloSocial, descripcion, indexable, tipo, producto, jsonLd,
    url: ruta === null ? null : s.absoluta(ruta),
    sitio: s.nombre,
    locale: s.idioma,
    imagen: url === null ? null : { url, alt: primero(alt, s.nombre) },
    twitter: s.seo.valores.twitter,
    colorTema: s.colorTema,
    iconos: s.iconos,
    pwa: s.pwa,
    licencia: indexable ? s.terminos : null,
    sitemap: inicio ? s.absoluta('/sitemap.xml') : null,
  });
  return aplicarPlantilla(s.plantilla, {
    etiquetas, idioma: s.idioma, sinScripts, cuerpo: cuerpos.envolver(cuerpo, indexable && !sinScripts ? RUTA_TERMINOS : null),
  });
}

const conSufijo = (s, titulo) => `${titulo} | ${s.nombre}`;
const licenciaDe = (s) => ({ licencia: s.terminos, credito: s.atribucion });
const migasLd = (s, lista) => ld.listaMigas(lista.map((m) => ({ nombre: m.nombre, url: s.absoluta(m.ruta) })));
const INICIO = { nombre: 'Inicio', ruta: '/' };
const enlacesDe = (productos) => productos.slice(0, ENLACES).map((p) => ({ nombre: p.nombre, ruta: `/producto/${p.slug}` }));

/** Migas de una categoría visible, de la raíz a ella. */
function cadena(categorias, id) {
  if (!categorias.porId.has(id)) return [];
  return conAncestras(categorias.padres, id).reverse().map((i) => categorias.porId.get(i))
    .map((c) => ({ nombre: c.nombre, ruta: `/categoria/${c.slug}` }));
}

export async function paginaProducto(s, p, categorias) {
  const ruta = `/producto/${p.slug}`;
  const titulo = primero(p.seo_titulo, p.nombre);
  const descripcion = primero(textoPlano(p.seo_descripcion), textoPlano(p.descripcion_md), `${p.nombre} en ${s.nombre}`);
  const principal = p.imagenes.length > 0 ? p.imagenes[0] : null;
  const info = principal ? await s.compartir.publica(principal.imagen_id) : null;
  const compartida = info ? await s.compartir.paraCompartir(principal.imagen_id) : null;
  const alt = info ? primero(principal.alt, p.nombre) : p.nombre;
  let imagen = null;
  if (info && s.imagenesBase !== null) {
    const url = (ancho) => `${s.imagenesBase}/${principal.imagen_id}/miniatura?ancho=${ancho}`;
    imagen = { src: url(info.anchos[0]), srcset: info.anchos.map((a) => `${url(a)} ${a}w`).join(', '), alt };
  }
  const base = p.categoria_ids.find((id) => categorias.porId.has(id));
  const lista = [INICIO, ...(base === undefined ? [] : cadena(categorias, base)), { nombre: p.nombre, ruta }];
  const precios = p.precios;
  const menor = precios.length > 0 ? Math.min(...precios) : null;
  const desde = precios.some((x) => x !== menor) ? 'Desde ' : '';
  const jsonLd = ld.grafo(
    ld.producto({
      nombre: p.nombre, descripcion: resumir(descripcion, 5000), sku: p.sku, marca: p.marca,
      imagen: compartida === null ? null : s.urlImagen(compartida), url: s.absoluta(ruta), precios,
      moneda: s.valores.region.moneda, disponible: p.disponible, valido_hasta: p.valido_hasta,
    }),
    migasLd(s, lista),
    ld.paginaWeb({ nombre: titulo, url: s.absoluta(ruta), ...licenciaDe(s) }),
  );
  return html(s, {
    titulo: conSufijo(s, titulo), tituloSocial: titulo, descripcion, ruta, tipo: 'product', imagen: compartida, alt, jsonLd,
    producto: { precio_cent: menor, moneda: s.valores.region.moneda, disponible: p.disponible, marca: p.marca },
    cuerpo: cuerpos.ficha({
      lista, nombre: p.nombre, imagen, disponible: p.disponible, descripcion: p.descripcion_md,
      precio: menor === null ? null : `${desde}${s.precio(menor)}`,
    }),
  });
}

/** Inicio, listados, categorías y páginas fijas: Map ruta de archivo → `() => html`. */
export function paginasGenerales(s, { productos, categorias, categoriasDe }) {
  const salida = new Map();
  salida.set('index.html', async () => {
    const titulo = primero(s.seo.valores.titulo, s.nombre);
    const { marca } = s.valores;
    const logo = (await s.compartir.publica(marca.logoImagenId)) && s.imagenesBase !== null
      ? s.urlImagen(`${s.imagenesBase}/${marca.logoImagenId}/guardada`) : null;
    return html(s, {
      titulo, ruta: '/', inicio: true,
      jsonLd: ld.grafo(
        ld.organizacion({
          nombre: s.nombre, url: s.absoluta('/'), logo, email: marca.contacto.email,
          telefono: marca.contacto.whatsapp === null ? null : `+${marca.contacto.whatsapp}`,
          redes: Object.values(marca.redes),
        }),
        ld.sitioWeb({ nombre: s.nombre, url: s.absoluta('/'), ...licenciaDe(s) }),
      ),
      cuerpo: cuerpos.listado({ titulo, texto: s.descripcion, enlaces: enlacesDe(productos) }),
    });
  });

  const listado = async ({ titulo, ruta, descripcion, imagen = null, lista, enlaces }) => html(s, {
    titulo: conSufijo(s, titulo), tituloSocial: titulo, ruta, descripcion, imagen, alt: titulo,
    jsonLd: ld.grafo(migasLd(s, lista)),
    cuerpo: cuerpos.listado({ titulo, lista, texto: descripcion, enlaces }),
  });

  salida.set('productos.html', () => listado({
    titulo: 'Productos', ruta: '/productos', descripcion: s.descripcion,
    lista: [INICIO, { nombre: 'Productos', ruta: '/productos' }], enlaces: enlacesDe(productos),
  }));

  // Cada producto cuenta en sus categorías y en todas las ancestras.
  const porCategoria = new Map();
  for (const p of productos) {
    const directas = [p.categoria_principal_id, ...(categoriasDe.get(p.id) ?? []).map((c) => c.categoria_id)];
    for (const id of new Set(directas.filter((i) => categorias.porId.has(i)).flatMap((i) => conAncestras(categorias.padres, i)))) {
      if (!porCategoria.has(id)) porCategoria.set(id, []);
      porCategoria.get(id).push(p);
    }
  }
  for (const c of categorias.visibles.filter((x) => slugValido(x.slug))) {
    salida.set(`categoria/${c.slug}.html`, async () => listado({
      titulo: c.nombre,
      ruta: `/categoria/${c.slug}`,
      descripcion: primero(textoPlano(c.descripcion), `${c.nombre} en ${s.nombre}`),
      imagen: await s.compartir.paraCompartir(c.imagen_id),
      lista: [INICIO, ...cadena(categorias, c.id)],
      enlaces: enlacesDe(porCategoria.get(c.id) ?? []),
    }));
  }

  const simple = (archivo, titulo, datos) => salida.set(archivo, async () => html(s, {
    titulo: conSufijo(s, titulo), tituloSocial: titulo, ...datos,
  }));
  simple('arrepentimiento.html', 'Arrepentimiento de compra', {
    ruta: '/arrepentimiento', descripcion: `Cómo ejercer el arrepentimiento de una compra en ${s.nombre}.`,
    cuerpo: '<h1>Arrepentimiento de compra</h1>',
  });
  simple('arco.html', 'Solicitudes sobre mis datos', {
    ruta: '/arco', descripcion: `Acceso, rectificación, cancelación y oposición sobre tus datos en ${s.nombre}.`,
    cuerpo: '<h1>Solicitudes sobre mis datos</h1>',
  });
  simple('buscar.html', 'Buscar', { indexable: false });
  simple('404.html', 'Página no encontrada', {
    indexable: false, cuerpo: '<h1>Página no encontrada</h1><p><a href="/">Ir al inicio</a></p>',
  });
  salida.set('_app.html', async () => html(s, { titulo: s.nombre, indexable: false }));
  return salida;
}

/** Páginas de contenido y términos. */
export function paginasContenido(s, paginas) {
  const salida = new Map();
  const contenido = ({ titulo, ruta, markdown, sinScripts = false, conLicencia = false }) => {
    const lista = [INICIO, { nombre: titulo, ruta }];
    return html(s, {
      titulo: conSufijo(s, titulo), tituloSocial: titulo, ruta, tipo: 'article', sinScripts,
      descripcion: primero(textoPlano(markdown), s.descripcion),
      jsonLd: ld.grafo(migasLd(s, lista),
        conLicencia ? ld.paginaWeb({ nombre: titulo, url: s.absoluta(ruta), ...licenciaDe(s) }) : null),
      cuerpo: `${cuerpos.migas(lista)}<h1>${cuerpos.texto(titulo)}</h1>${cuerpos.bloques(markdown)}`,
    });
  };
  for (const p of paginas.filter((x) => slugValido(x.slug))) {
    salida.set(`paginas/${p.slug}.html`, async () => contenido({ titulo: p.titulo, ruta: `/paginas/${p.slug}`, markdown: p.contenido_md }));
  }
  for (const documento of Object.keys(DOCUMENTOS)) {
    salida.set(`${documento}.html`, async () => {
      const d = await s.ctx.servicios.legal.documento({ documento });
      return contenido({
        titulo: d.titulo, ruta: `/${documento}`,
        markdown: `${d.contenido_md}\n\nVersión ${d.version}. Última edición: ${d.actualizado_en.slice(0, 10)}`,
      });
    });
  }
  const editado = s.seo.editado.terminos;
  const fecha = editado === null ? '' : `\n\nÚltima edición: ${editado.slice(0, 10)}`;
  // Sin scripts: el front no conoce esta ruta y la reemplazaría por "no encontrada".
  salida.set(`${RUTA_TERMINOS.slice(1)}.html`, async () => contenido({
    titulo: 'Términos de uso de los datos', ruta: RUTA_TERMINOS, sinScripts: true, conLicencia: true,
    markdown: `${armarTerminos({ terminos: s.seo.valores.terminos, atribucion: s.atribucion, nombre: s.nombre })}${fecha}`,
  }));
  return salida;
}

/** `sitemap*.xml`, `robots.txt` y `llms.txt`: Map ruta de archivo → texto. */
export async function archivosRastreo(s, { productos, categorias, paginas }) {
  const salida = new Map([['robots.txt', armarRobots({
    base: s.base, atribucion: s.atribucion, terminos: s.terminos, privadas: s.privadas,
    imagenesBase: s.imagenesBase !== null && s.imagenesBase.startsWith('/') ? s.imagenesBase : '/api/imagenes',
  })]]);
  // Sitemap y llms exigen URL absolutas: sin un origen seguro no se publican.
  if (s.base === null) return salida;

  const imagenDe = async (imagen_id, titulo) => {
    if (!(await s.compartir.publica(imagen_id))) return null;
    const ruta = s.imagenesBase === null ? await s.compartir.paraCompartir(imagen_id) : `${s.imagenesBase}/${imagen_id}/guardada`;
    return ruta === null ? null : { url: s.urlImagen(ruta), titulo };
  };
  const publicables = productos.filter((p) => slugValido(p.slug));
  const imagenes = await s.lectura.imagenes(publicables.map((p) => p.id));
  const grupos = { productos: [], categorias: [], paginas: [] };
  for (const p of publicables) {
    const propias = imagenes.get(p.id);
    grupos.productos.push({
      url: s.absoluta(`/producto/${p.slug}`), lastmod: p.actualizado_en,
      imagen: propias ? await imagenDe(propias[0].imagen_id, p.nombre) : null,
    });
  }
  const visibles = categorias.visibles.filter((c) => slugValido(c.slug));
  for (const c of visibles) {
    grupos.categorias.push({ url: s.absoluta(`/categoria/${c.slug}`), lastmod: c.actualizado_en, imagen: await imagenDe(c.imagen_id, c.nombre) });
  }
  const fija = (ruta, lastmod = null) => ({ url: s.absoluta(ruta), lastmod, imagen: null });
  grupos.paginas.push(fija('/'), fija('/productos'), fija('/arrepentimiento'), fija('/arco'), ...Object.keys(DOCUMENTOS).map((d) => fija(`/${d}`)), fija(RUTA_TERMINOS, s.seo.editado.terminos),
    ...paginas.filter((p) => slugValido(p.slug)).map((p) => fija(`/paginas/${p.slug}`, p.actualizado_en)));
  for (const [nombre, xml] of armarSitemaps({ base: s.base, grupos })) salida.set(nombre, xml);

  salida.set('llms.txt', armarLlms({
    nombre: s.nombre,
    descripcion: resumir(s.descripcion, 300),
    atribucion: s.atribucion,
    secciones: [
      { titulo: 'Tienda', enlaces: [{ nombre: 'Inicio', url: s.absoluta('/') }, { nombre: 'Productos', url: s.absoluta('/productos') }] },
      { titulo: 'Categorías', enlaces: visibles.map((c) => ({ nombre: c.nombre, url: s.absoluta(`/categoria/${c.slug}`) })) },
      { titulo: 'Información', enlaces: paginas.filter((p) => slugValido(p.slug)).map((p) => ({ nombre: p.titulo, url: s.absoluta(`/paginas/${p.slug}`) })) },
      {
        titulo: 'Sitemaps y términos',
        enlaces: [{ nombre: 'Índice de sitemaps', url: s.absoluta('/sitemap.xml') }, { nombre: 'Términos de uso de los datos', url: s.terminos }],
      },
    ],
  }));
  return salida;
}
