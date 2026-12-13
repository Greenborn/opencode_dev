import { rmSync } from 'node:fs';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSsoAuth } from '@greenborn/express-greenborn-sso-back';
import express from 'express';
import { strToU8, zipSync } from 'fflate';
import knexFactory from 'knex';
import { createFuentes, createFuentesMigration } from '../src/index.js';

/** TTF mínimo con las tablas que lee el paquete. `relleno` cambia el hash sin cambiar los nombres. */
export function ttf({ familia, variante = 'Regular', peso = 400, italica = false, relleno = 0, licencia }) {
  const nombres = [[1, familia], [2, variante], [4, `${familia} ${variante}`], [9, 'Autora Ñandú']];
  if (licencia) nombres.push([13, licencia]);
  const textos = nombres.map(([, t]) => Buffer.from(t, 'utf16le').swap16());
  const name = Buffer.alloc(6 + nombres.length * 12);
  name.writeUInt16BE(nombres.length, 2);
  name.writeUInt16BE(name.length, 4);
  let corrido = 0;
  nombres.forEach(([id], i) => {
    [3, 1, 0x409, id, textos[i].length, corrido].forEach((v, j) => name.writeUInt16BE(v, 6 + i * 12 + j * 2));
    corrido += textos[i].length;
  });
  const os2 = Buffer.alloc(96);
  os2.writeUInt16BE(peso, 4);
  os2.writeUInt16BE(italica ? 1 : 0, 62);
  const head = Buffer.alloc(54);
  head.writeUInt32BE(relleno, 8);
  const tablas = [['OS/2', os2], ['cmap', Buffer.alloc(4)], ['head', head], ['name', Buffer.concat([name, ...textos])]];
  const cabecera = Buffer.alloc(12 + tablas.length * 16);
  cabecera.writeUInt32BE(0x00010000, 0);
  cabecera.writeUInt16BE(tablas.length, 4);
  let inicio = cabecera.length;
  tablas.forEach(([etiqueta, datos], i) => {
    cabecera.write(etiqueta, 12 + i * 16, 'latin1');
    cabecera.writeUInt32BE(inicio, 12 + i * 16 + 8);
    cabecera.writeUInt32BE(datos.length, 12 + i * 16 + 12);
    inicio += datos.length;
  });
  return Buffer.concat([cabecera, ...tablas.map(([, d]) => d)]);
}

export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
export const zip = (archivos) => Buffer.from(zipSync(archivos));

/** Exportable con la estructura de src/scrapers/dafont/exporter.js. `alterar` modifica sus archivos. */
export function exportable({ alterar = () => {}, manifiesto = {} } = {}) {
  const json = (v) => strToU8(JSON.stringify(v));
  const archivos = {
    'indice.json': json({ fuentes: [
      { id: 'alfa', nombre: 'Alfa Display', autor: 'Ana', licencia: 'Gratis para uso personal' },
      { id: 'beta', nombre: 'Beta' },
      { id: 'rota', nombre: 'Rota' },
      { id: 'sin zip', nombre: 'Sin ZIP' },
    ] }),
    'categorias.json': json([{ nombre: 'Fantasía', subcategorias: ['Dibujos'] }]),
    'categorias/dibujos.json': json({ categoria: 'Dibujos', total: 1, fuentes: [{ id: 'alfa' }] }),
    'descargas.json': json({ descargados: { alfa: { zip: 'alfa.zip' }, fallo: { error: 'HTTP 404' } } }),
    'fuentes/alfa.zip': zip({
      'Alfa.ttf': ttf({ familia: 'Alfa' }),
      'sub/Alfa Bold.ttf': ttf({ familia: 'Alfa', variante: 'Bold' }),
      '__MACOSX/._Alfa.ttf': strToU8('basura'),
      'leeme.txt': strToU8('hola'),
    }),
    'fuentes/beta.zip': zip({ 'beta.ttf': ttf({ familia: 'Alfa', relleno: 7 }), 'mala.otf': strToU8('no es una fuente') }),
    'fuentes/rota.zip': strToU8('esto no es un zip'),
    'vistas/alfa.png': PNG,
    'vistas/beta.png': strToU8('<svg onload="alert(1)"/>'),
  };
  const lista = Object.entries(archivos).map(([ruta, datos]) => ({ ruta, bytes: datos.length }));
  alterar(archivos);
  archivos['indice_export.json'] = json({
    formato: 'dafont-export', version: 1, generado: '2026-12-01T00:00:00Z',
    resumen: { contenido: { totalArchivos: lista.length } }, archivos: lista, ...manifiesto,
  });
  return zip(archivos);
}

/** Aplicación real: createSsoAuth con RBAC sobre SQLite. El usuario se elige con la cabecera x-usuario. */
export async function crearApp(opciones = {}) {
  const directorio = await mkdtemp(join(tmpdir(), 'fuentes-test-'));
  process.on('exit', () => rmSync(directorio, { recursive: true, force: true }));
  const knex = knexFactory({ client: 'better-sqlite3', connection: { filename: ':memory:' }, useNullAsDefault: true });
  await knex.schema.createTable('roles', (t) => { t.increments('id'); t.string('nombre'); });
  await knex.schema.createTable('permisos', (t) => { t.increments('id'); t.string('nombre'); });
  await knex.schema.createTable('usuarios_roles', (t) => { t.integer('usuario_id'); t.integer('rol_id'); });
  await knex.schema.createTable('roles_permisos', (t) => { t.integer('rol_id'); t.integer('permiso_id'); });
  const migracion = createFuentesMigration({ recurso: 'fuentes' });
  await migracion.up(knex);
  await migracion.up(knex); // idempotente

  /** Crea un usuario cuyo rol tiene las acciones indicadas. */
  const usuario = async (id, acciones) => {
    await knex('roles').insert({ id, nombre: `rol ${id}` });
    await knex('usuarios_roles').insert({ usuario_id: id, rol_id: id });
    for (const accion of acciones) {
      const permiso = await knex('permisos').where({ nombre: `fuentes.${accion}` }).first();
      await knex('roles_permisos').insert({ rol_id: id, permiso_id: permiso.id });
    }
  };
  await usuario(1, ['listar', 'ver', 'crear', 'editar', 'eliminar']);
  await usuario(2, ['listar', 'ver']);
  await usuario(3, ['listar', 'crear']);

  const logger = { info() {}, warn() {}, error: console.error, debug() {}, log() {} };
  const sso = createSsoAuth({ knex, rbac: true, logger });
  const actividad = [];
  const fuentes = createFuentes({
    knex, sso, directorio, logger, activityLog: async (_req, a) => { actividad.push(a); }, ...opciones,
  });
  const app = express();
  app.use((req, _res, next) => {
    if (req.headers['x-usuario']) req.user = { id: Number(req.headers['x-usuario']) };
    next();
  });
  app.use('/api/fuentes', fuentes.router);
  return { app, knex, fuentes, directorio, actividad, leer: (...r) => readFile(join(directorio, ...r)) };
}
