/** Entorno de las pruebas del HTML estático: tienda real, imágenes reales y carpetas temporales. */
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createImagenes } from '@greenborn/express-greenborn-imagenes';
import { crearEntorno, SILENCIO } from './app.js';
import * as f from './fabricas.js';

const sharp = createRequire(import.meta.resolve('@greenborn/express-greenborn-imagenes'))('sharp');
export const png = (width = 64, height = 64) => sharp({ create: { width, height, channels: 3, background: '#cc3300' } }).png().toBuffer();
export const medidas = async (archivo) => {
  const { width, height, format } = await sharp(await readFile(archivo)).metadata();
  return { width, height, format };
};

const PLANTILLA = '<!doctype html><html><head><meta charset="utf-8"><!--tienda:head-->'
  + '<script type="module" src="/assets/app-1.js"></script></head><body><div id="app"><!--tienda:cuerpo--></div></body></html>';

async function existe(archivo) {
  try {
    await stat(archivo);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

/** Contenido de la etiqueta `<meta name|property="nombre">`, sin desescapar, o `null`. */
export const meta = (html, nombre) => {
  const hallada = html.match(new RegExp(`<meta (?:name|property)="${nombre}" content="([^"]*)">`));
  return hallada ? hallada[1] : null;
};
export const nodo = (html, tipo) => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph']
  .find((n) => n['@type'] === tipo);

/** Errores del logger, para comprobar que los fallos quedan registrados. */
function registro() {
  const errores = [];
  return { ...SILENCIO, errores, error: (...args) => errores.push(args.map(String).join(' ')) };
}

export async function montar(t, { config, reloj, publicar = true, opciones = {} } = {}) {
  const raiz = await mkdtemp(join(tmpdir(), 'tienda-estatico-'));
  const publico = join(raiz, 'publico');
  const trabajo = join(raiz, 'trabajo');
  const compilado = join(raiz, 'dist');
  await mkdir(join(compilado, 'assets'), { recursive: true });
  await writeFile(join(compilado, 'index.html'), PLANTILLA);
  await writeFile(join(compilado, 'assets', 'app-1.js'), 'export default 1;\n');
  // Lo que atiende el back no debe copiarse.
  await writeFile(join(compilado, 'sw.js'), '// sw');

  const sso = { authMiddleware() {}, requirePermission() {} };
  const imagenes = createImagenes({ directorio: join(raiz, 'img'), guardado: { ancho: 1600, alto: 1600 }, sso, logger: SILENCIO });
  const logger = registro();
  const e = await crearEntorno({ config, reloj, imagenes, logger });
  const parametros = {
    directorio: publico, trabajo, imagenesBase: '/api/imagenes', agrupacionMs: 60000, esperaMaximaMs: 120000, reintentoMs: 60000, ...opciones,
  };
  const estatico = e.tienda.estatico(parametros);
  const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
  t.after(async () => {
    await e.cerrar();
    await rm(raiz, { recursive: true, force: true });
  });

  const http = async (metodo, url, cuerpo, esperado) => {
    const pedido = request(e.app)[metodo](`/api/tienda${url}`).set(admin.cabeceras);
    const r = await (cuerpo === undefined ? pedido : pedido.send(cuerpo));
    const bien = esperado === undefined ? r.status < 300 : r.status === esperado;
    if (!bien) throw new Error(`${metodo} ${url}: ${r.status} ${JSON.stringify(r.body)}`);
    return r.body.data;
  };
  const m = {
    e, estatico, imagenes, logger, raiz, publico, trabajo, parametros, http,
    ruta: (nombre) => join(publico, nombre),
    leer: (nombre) => readFile(join(publico, nombre), 'utf8'),
    existe: (nombre) => existe(join(publico, nombre)),
    fecha: async (nombre) => (await stat(join(publico, nombre))).mtimeMs,
    publicar: () => estatico.publicar({ compilado }),
    /** Guarda una clave del panel y procesa lo encolado. */
    async guardar(clave, valor) {
      await http('put', `/admin/configuracion/${clave}`, { valor });
      return estatico.esperar();
    },
  };
  if (publicar) await m.publicar();
  return m;
}

/** Catálogo con categoría hija, marca, página y un producto con imagen. */
export async function catalogo(m) {
  const { knex } = m.e;
  const marca = await f.crearMarca(knex, { nombre: 'Andes', slug: 'andes' });
  const ropa = await f.crearCategoria(knex, { nombre: 'Ropa', slug: 'ropa' });
  const abrigos = await f.crearCategoria(knex, { nombre: 'Abrigos', slug: 'abrigos', padre_id: ropa.id, descripcion: 'Camperas y más' });
  const producto = await f.crearProducto(knex, {
    nombre: 'Campera', slug: 'campera', marca_id: marca.id, categoria_principal_id: abrigos.id, categorias: [abrigos.id],
    descripcion_md: '**Abrigada** y liviana.', variantes: [{ precio_cent: 123456, stock_fisico: 5 }],
  });
  const { id: imagen_id } = await m.imagenes.guardar(await png(800, 800), { acceso: 'publico' });
  await knex('tienda_producto_imagenes').insert({ producto_id: producto.id, imagen_id, alt: 'Campera roja', orden: 0, creado_en: producto.creado_en, actualizado_en: producto.actualizado_en });
  const ahora = new Date().toISOString();
  await knex('tienda_paginas').insert({
    slug: 'envios', titulo: 'Envíos', contenido_md: 'Enviamos a todo el país.', publicada: true, tipo: 'contenido', orden: 0, creado_en: ahora, actualizado_en: ahora,
  });
  return { marca, ropa, abrigos, producto, variante: producto.variantes[0], imagen_id };
}
