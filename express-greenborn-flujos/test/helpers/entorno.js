import knex from 'knex';
import express from 'express';
import { crearMotorFlujos } from '../../src/index.js';

export const NODE = process.execPath;

const abiertas = new Set();

export function crearDb() {
  const db = knex({
    client: 'better-sqlite3',
    connection: { filename: ':memory:' },
    useNullAsDefault: true,
    pool: { min: 1, max: 1, afterCreate: (conn, done) => { conn.pragma('foreign_keys = ON'); done(null, conn); } },
  });
  abiertas.add(db);
  return db;
}

// Cierra todas las conexiones creadas por el helper (necesario para que node --test termine).
export async function cerrarTodo() {
  await Promise.all([...abiertas].map((db) => db.destroy()));
  abiertas.clear();
}

export async function crearTablaFlujos(db) {
  await db.schema.createTable('flujos', (t) => {
    t.increments('id');
    t.string('nombre', 150).notNullable();
    t.text('descripcion').nullable();
    t.text('grafo').notNullable();
    t.boolean('activo').notNullable().defaultTo(false);
    t.dateTime('updated_at').nullable();
  });
}

// Simula requirePermission del SSO: permisos en el header x-permisos (coma separada).
export function requirePermissionFalso(...permisos) {
  return (req, res, next) => {
    const otorgados = (req.headers['x-permisos'] ?? '').split(',').filter(Boolean);
    if (permisos.every((p) => otorgados.includes(p))) {
      next();
      return;
    }
    res.status(403).json({ status: false, message: 'Acceso denegado' });
  };
}

export function socketFalso() {
  const emitidos = [];
  return {
    emitidos,
    emitToRoom(sala, evento, payload) {
      emitidos.push({ sala, evento, payload });
    },
  };
}

export async function crearApp({ socket = null, opciones = {} } = {}) {
  const db = crearDb();
  await crearTablaFlujos(db);
  const motor = crearMotorFlujos({
    db,
    tabla: 'flujos',
    recurso: 'flujos',
    requirePermission: requirePermissionFalso,
    socket,
    logger: { info() {}, warn() {}, error() {} },
    ...opciones,
  });
  await motor.iniciar();
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = { id: 7 };
    next();
  });
  app.use('/api/flujos', motor.router);
  return { app, db, motor };
}

export const TODOS_LOS_PERMISOS = [
  'flujos.listar', 'flujos.ver', 'flujos.crear', 'flujos.editar', 'flujos.eliminar',
  'flujos.activar', 'flujos.ejecutar', 'flujos.historial',
].join(',');

export function grafoComando(argumentos) {
  return {
    version: 1,
    nodos: [{ id: 'a', tipo: 'comando', x: 0, y: 0, entradas: [], salidas: [], datos: { ejecutable: NODE, argumentos } }],
    conexiones: [],
  };
}

export function grafoEspera(segundos) {
  return {
    version: 1,
    nodos: [{ id: 'e', tipo: 'espera', x: 0, y: 0, entradas: [], salidas: [], datos: { segundos } }],
    conexiones: [],
  };
}

export async function esperarHasta(condicion, { intervaloMs = 20, maxMs = 5000 } = {}) {
  const inicio = Date.now();
  while (Date.now() - inicio < maxMs) {
    if (await condicion()) return;
    await new Promise((r) => setTimeout(r, intervaloMs));
  }
  throw new Error('Se agotó el tiempo esperando la condición');
}
