/** Cola de cambios, pasadas, reintentos y estado del HTML estático (3.20 G y H). */
import { join, resolve, sep } from 'node:path';
import { origenSeguro } from '../config/origen.js';
import { crearCompartir } from './compartir.js';
import { bloquear, crearEscritor, prepararCarpeta } from './escribir.js';
import { crearLectura } from './lectura.js';
import { crearMiddleware } from './middleware.js';
import { archivosRastreo, paginaProducto, paginasContenido, paginasGenerales, prepararSitio } from './paginas.js';
import { copiarCompilacion, leerOrigen, leerPlantilla, limpiarAssets } from './publicar.js';
import { BASE_PANEL, rutasPrivadas, slugValido } from './rutas.js';

const LOTE = 100;
const MAXIMO_REINTENTO_MS = 5 * 60 * 1000;
const ceder = () => new Promise((seguir) => { setImmediate(seguir); });

const trabajoVacio = () => ({ completo: false, listados: false, contenidos: false, productos: new Set(), variantes: new Set() });
function sumar(destino, parche) {
  for (const clave of ['completo', 'listados', 'contenidos']) destino[clave] ||= Boolean(parche[clave]);
  for (const clave of ['productos', 'variantes']) for (const id of parche[clave] ?? []) destino[clave].add(id);
  return destino;
}

const dentro = (hijo, padre) => hijo === padre || hijo.startsWith(padre + sep);

/**
 * `basePanel`: la de `crearRutasAdmin` del front.
 * `directorio`: carpeta pública, exclusiva. `trabajo`: carpeta NO pública (plantilla y
 * bloqueo). `imagenesBase`: URL donde está montado express-greenborn-imagenes, o `null`.
 */
export function crearEstatico(ctx, {
  directorio, trabajo, imagenesBase = null, basePanel = BASE_PANEL, agrupacionMs = 1000, esperaMaximaMs = 10000, reintentoMs = 1000,
} = {}) {
  for (const [nombre, valor] of Object.entries({ directorio, trabajo })) {
    if (typeof valor !== 'string' || valor === '') throw new Error(`[tienda] estático: "${nombre}" es obligatorio`);
  }
  const publico = resolve(directorio);
  const privado = resolve(trabajo);
  if (dentro(privado, publico) || dentro(publico, privado)) {
    throw new Error('[tienda] estático: "trabajo" no puede estar dentro de "directorio" ni al revés');
  }
  if (imagenesBase !== null && !(/^\/(?!\/)/.test(imagenesBase) || (URL.canParse(imagenesBase) && origenSeguro(imagenesBase)))) {
    throw new Error('[tienda] estático: "imagenesBase" debe ser una ruta ("/api/imagenes") o una URL HTTPS (o localhost)');
  }
  const privadas = rutasPrivadas(basePanel);
  const base = imagenesBase === null ? null : imagenesBase.replace(/\/+$/, '');
  const escritor = crearEscritor(publico);
  const lectura = crearLectura(ctx);
  const archivoBloqueo = join(privado, 'bloqueo');

  let pendiente = null;
  let desde = null;
  let reloj = null;
  let relojReintento = null;
  let fallos = 0;
  let curso = null;
  let detenido = false;
  let ultima = null;
  let ultimaRevision = ctx.reloj().toISOString();

  /* ---------- Una pasada ---------- */

  async function borrarObsoletos(carpeta, vigentes, resultado) {
    const sobrantes = new Set();
    for (const nombre of await escritor.listar(carpeta)) {
      const original = nombre.replace(/\.(gz|br)$/, '');
      // Restos de una escritura interrumpida (con el bloqueo tomado no hay otra en curso).
      if (nombre.endsWith('.tmp')) sobrantes.add(nombre);
      else if (original.endsWith('.html') && !vigentes.has(original.slice(0, -'.html'.length))) sobrantes.add(original);
    }
    for (const nombre of sobrantes) if (await escritor.borrar(`${carpeta}/${nombre}`)) resultado.borrados += 1;
  }

  /** Arma y escribe un archivo; un error se registra y no frena a los demás. */
  async function generar(archivo, armar, resultado) {
    try {
      if (await escritor.escribir(archivo, await armar())) resultado.escritos += 1;
      return true;
    } catch (error) {
      ctx.logger.error(`[tienda] estático: no se pudo generar ${archivo}:`, error);
      resultado.errores.push({ archivo, mensaje: error.message });
      return false;
    }
  }

  async function ejecutar(cola, resultado) {
    const plantilla = await leerPlantilla(privado);
    if (plantilla === null) {
      resultado.reintentar = false;
      throw new Error('[tienda] estático: falta publicar la compilación del front (publicar())');
    }
    const fallidos = trabajoVacio();
    const compartir = crearCompartir(ctx, escritor);

    // Todo lo que decide qué se borra se lee antes: si la lectura falla, no se borra nada.
    const productos = await lectura.productos();
    const categorias = await lectura.categorias();
    const paginas = await lectura.paginas();
    const afectados = await lectura.productosDeVariantes([...cola.variantes]);

    const sinSlug = productos.filter((p) => !slugValido(p.slug));
    for (const p of sinSlug) ctx.logger.warn(`[tienda] estático: slug inválido, se omite el producto ${p.id}: ${JSON.stringify(p.slug)}`);
    const slugs = (filas) => new Set(filas.map((f) => f.slug).filter(slugValido));
    await borrarObsoletos('producto', slugs(productos), resultado);
    await borrarObsoletos('categoria', slugs(categorias.visibles), resultado);
    await borrarObsoletos('paginas', slugs(paginas), resultado);

    const sitio = await prepararSitio(ctx, { compartir, lectura, plantilla, imagenesBase: base, privadas });
    resultado.avisos = sitio.avisos;

    const pedidos = new Set([...cola.productos, ...afectados]);
    const ids = productos.filter((p) => slugValido(p.slug) && (cola.completo || pedidos.has(p.id))).map((p) => p.id);
    for (let i = 0; i < ids.length; i += LOTE) {
      const lote = ids.slice(i, i + LOTE);
      let detalle;
      try {
        detalle = await lectura.detalle(lote, sitio);
      } catch (error) {
        ctx.logger.error('[tienda] estático: no se pudo leer un lote de productos:', error);
        resultado.errores.push({ archivo: 'producto/', mensaje: error.message });
        sumar(fallidos, { productos: lote });
        continue;
      }
      for (const p of detalle) {
        if (!(await generar(`producto/${p.slug}.html`, () => paginaProducto(sitio, p, categorias), resultado))) {
          fallidos.productos.add(p.id);
        }
        await ceder();
      }
    }

    const listados = cola.completo || cola.listados;
    const contenidos = cola.completo || cola.contenidos;
    if (listados) {
      const categoriasDe = await lectura.categoriasDeProductos();
      for (const [archivo, armar] of paginasGenerales(sitio, { productos, categorias, categoriasDe })) {
        if (!(await generar(archivo, armar, resultado))) fallidos.listados = true;
        await ceder();
      }
    }
    if (contenidos) {
      for (const [archivo, armar] of paginasContenido(sitio, paginas)) {
        if (!(await generar(archivo, armar, resultado))) fallidos.contenidos = true;
        await ceder();
      }
    }
    if (listados || contenidos) {
      const rastreo = await archivosRastreo(sitio, { productos, categorias, paginas });
      // Los sitemaps que ya no corresponden se van antes de escribir el índice nuevo.
      for (const nombre of await escritor.listar('')) {
        const original = nombre.replace(/\.(gz|br)$/, '');
        const sobra = nombre.endsWith('.tmp') || (/^(sitemap[^/]*\.xml|llms\.txt)$/.test(original) && !rastreo.has(original));
        if (sobra && await escritor.borrar(nombre.endsWith('.tmp') ? nombre : original)) {
          resultado.borrados += 1;
        }
      }
      // El índice (`sitemap.xml`) es el último de los sitemaps del Map.
      for (const [archivo, texto] of rastreo) {
        if (!(await generar(archivo, async () => texto, resultado))) fallidos.listados = true;
      }
    }
    if (compartir.errores.size > 0) {
      // La página salió con la imagen de respaldo: se ve en el panel y se reintenta.
      for (const [archivo, mensaje] of compartir.errores) resultado.errores.push({ archivo, mensaje });
      sumar(fallidos, cola);
    }
    if (cola.completo && resultado.errores.length === 0) resultado.borrados += await compartir.limpiar();
    return fallidos;
  }

  async function pasada(cola) {
    const resultado = {
      inicio: ctx.reloj().toISOString(), fin: null, completa: cola.completo, escritos: 0, borrados: 0,
      errores: [], avisos: [], reintentar: true,
    };
    let fallidos = null;
    try {
      const liberar = await bloquear(archivoBloqueo);
      try {
        await prepararCarpeta(publico);
        fallidos = await ejecutar(cola, resultado);
      } finally {
        await liberar();
      }
    } catch (error) {
      ctx.logger.error('[tienda] estático: falló la pasada, se conserva lo anterior:', error);
      resultado.errores.push({ archivo: null, mensaje: error.message });
      fallidos = cola;
    }
    resultado.fin = ctx.reloj().toISOString();
    ultima = resultado;
    if (resultado.errores.length === 0) fallos = 0;
    else if (resultado.reintentar) reprogramar(fallidos);
    return resultado;
  }

  /* ---------- Cola ---------- */

  function reprogramar(cola) {
    if (detenido) return;
    const espera = Math.min(MAXIMO_REINTENTO_MS, reintentoMs * 2 ** fallos);
    fallos += 1;
    clearTimeout(relojReintento);
    relojReintento = setTimeout(() => encolar(cola), espera);
    relojReintento.unref();
  }

  function programar() {
    clearTimeout(reloj);
    const espera = Math.max(0, Math.min(agrupacionMs, desde + esperaMaximaMs - new Date().getTime()));
    reloj = setTimeout(() => { lanzar(); }, espera);
    reloj.unref();
  }

  /** Solo encola: quien avisa (panel, checkout) no espera a la generación. */
  function encolar(parche) {
    if (detenido) return;
    if (pendiente === null) {
      pendiente = trabajoVacio();
      desde = new Date().getTime();
    }
    sumar(pendiente, parche);
    if (curso === null) programar();
  }

  /** Una sola pasada a la vez. `pasada` nunca rechaza: deja sus errores en el resultado. */
  function lanzar() {
    if (curso !== null) return curso.then(() => lanzar());
    clearTimeout(reloj);
    if (pendiente === null) return Promise.resolve(ultima);
    const cola = pendiente;
    pendiente = null;
    desde = null;
    curso = pasada(cola).finally(() => {
      curso = null;
      if (pendiente !== null && !detenido) programar();
    });
    return curso;
  }

  /* ---------- Avisos ---------- */

  ctx.eventos.en('catalogo.cambiado', ({ producto_id, variante_id, variante_ids }) => {
    if (producto_id !== undefined) encolar({ productos: [producto_id], listados: true });
    else if (variante_ids !== undefined) encolar({ variantes: variante_ids });
    else if (variante_id !== undefined) encolar({ variantes: [variante_id] });
    else encolar({ completo: true });
  });
  ctx.eventos.en('precios.cambiados', ({ variante_ids }) => encolar(variante_ids === undefined ? { completo: true } : { variantes: variante_ids }));
  ctx.eventos.en('contenidos.cambiado', () => encolar({ contenidos: true }));
  ctx.eventos.en('configuracion.cambiada', () => encolar({ completo: true }));

  const regenerar = () => {
    encolar({ completo: true });
    return lanzar();
  };

  return {
    /** Recupera lo que faltó por una caída: pasada completa en segundo plano. */
    async iniciar() {
      detenido = false;
      if (await leerPlantilla(privado) === null) {
        ctx.logger.warn('[tienda] estático: todavía no hay plantilla publicada; ejecutá publicar()');
        return;
      }
      encolar({ completo: true });
    },

    /** `{ compilado }` (dist de Vite) o `{ plantilla }` (index.html fuente, en desarrollo). */
    async publicar(origen) {
      const contenido = await leerOrigen(origen);
      const compilado = origen.compilado ?? null;
      const liberar = await bloquear(archivoBloqueo);
      try {
        await prepararCarpeta(publico);
        await copiarCompilacion({ compilado, contenido, escritor, trabajo: privado, ahora: ctx.reloj() });
      } finally {
        await liberar();
      }
      const resultado = await regenerar();
      if (resultado.errores.length === 0) await limpiarAssets({ escritor, trabajo: privado, ahora: ctx.reloj() });
      return resultado;
    },

    regenerar,
    /** Procesa ya lo encolado y espera a que no quede nada (sin contar reintentos). */
    async esperar() {
      while (pendiente !== null || curso !== null) await lanzar();
      return ultima;
    },

    /** Tarea periódica: inicio o fin de una promoción desde la revisión anterior. */
    async revisarVigencias() {
      if (!ctx.config.modulos.promociones) return;
      const anterior = ultimaRevision;
      const ahora = ctx.reloj().toISOString();
      const cambio = await ctx.knex('tienda_promociones').where({ activa: true })
        .where((b) => b.where((d) => d.where('desde', '>', anterior).where('desde', '<=', ahora))
          .orWhere((h) => h.where('hasta', '>=', anterior).where('hasta', '<', ahora)))
        .first('id');
      ultimaRevision = ahora;
      if (cambio) encolar({ completo: true });
    },

    async estado() {
      return {
        publicado: await leerPlantilla(privado) !== null,
        en_curso: curso !== null,
        pendientes: pendiente === null ? null : {
          completo: pendiente.completo, productos: pendiente.productos.size, variantes: pendiente.variantes.size,
        },
        ultima,
      };
    },

    middleware: crearMiddleware({ directorio: publico, basePanel, logger: ctx.logger }),

    async detener() {
      detenido = true;
      clearTimeout(reloj);
      clearTimeout(relojReintento);
      pendiente = null;
      if (curso !== null) await curso;
    },
  };
}
