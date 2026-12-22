import { test } from 'node:test';
import assert from 'node:assert/strict';
import knex from 'knex';
import { migrarFlujos } from '../src/index.js';

function crearDb() {
  return knex({ client: 'better-sqlite3', connection: { filename: ':memory:' }, useNullAsDefault: true, pool: { min: 1, max: 1, afterCreate: (conn, done) => { conn.pragma('foreign_keys = ON'); done(null, conn); } } });
}

test('la migración corre dos veces sin error y crea las tablas esperadas', async () => {
  const db = crearDb();
  try {
    await migrarFlujos(db);
    await migrarFlujos(db);
    assert.equal(await db.schema.hasTable('flujos_ejecuciones'), true);
    assert.equal(await db.schema.hasTable('flujos_ejecucion_pasos'), true);
    assert.equal(await db.schema.hasColumn('flujos_ejecuciones', 'flujo_nombre'), true);
  } finally {
    await db.destroy();
  }
});

test('la migración agrega columnas faltantes en una tabla existente', async () => {
  const db = crearDb();
  try {
    await db.schema.createTable('flujos_ejecuciones', (t) => { t.increments('id'); });
    await migrarFlujos(db);
    assert.equal(await db.schema.hasColumn('flujos_ejecuciones', 'estado'), true);
    assert.equal(await db.schema.hasColumn('flujos_ejecuciones', 'flujo_nombre'), true);
  } finally {
    await db.destroy();
  }
});

test('borrar una ejecución borra sus pasos (cascada)', async () => {
  const db = crearDb();
  try {
    await migrarFlujos(db);
    const [ejecucionId] = await db('flujos_ejecuciones').insert({
      flujo_id: 1, flujo_nombre: 'X', estado: 'completado', disparo: 'manual', total_pasos: 1,
    });
    await db('flujos_ejecucion_pasos').insert({
      ejecucion_id: ejecucionId, nodo_id: 'n1', orden: 0, tipo: 'espera', estado: 'ok',
    });
    await db('flujos_ejecuciones').where({ id: ejecucionId }).del();
    const restantes = await db('flujos_ejecucion_pasos').count({ n: '*' }).first();
    assert.equal(Number(restantes.n), 0);
  } finally {
    await db.destroy();
  }
});
