// Backend de la demo: SQLite y archivos en demo/datos/. Los permisos llegan por cabecera en lugar del SSO.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import express from 'express';
import knexFactory from 'knex';
import { createFuentes, createFuentesMigration } from '../src/index.js';

export async function crearDemo({ directorio = join(import.meta.dirname, 'datos') } = {}) {
  await mkdir(directorio, { recursive: true });
  const knex = knexFactory({
    client: 'better-sqlite3', connection: { filename: join(directorio, 'demo.sqlite3') }, useNullAsDefault: true,
  });
  await createFuentesMigration().up(knex);
  const requirePermission = (permiso) => (req, res, next) =>
    (String(req.headers['x-demo-permisos']).split(',').includes(permiso)
      ? next()
      : res.status(403).json({ success: false, message: 'Acceso denegado: permisos insuficientes' }));
  const app = express();
  app.use((req, _res, next) => { req.user = { id: 1 }; next(); });
  app.use('/api/fuentes', createFuentes({ knex, sso: { requirePermission }, directorio }).router);
  return app;
}
