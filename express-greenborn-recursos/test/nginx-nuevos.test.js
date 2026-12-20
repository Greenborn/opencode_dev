// Seguimiento incremental del error_log de nginx: cursor, línea parcial y rotación (archivo real temporal).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, appendFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearLectorNginx } from '../src/nginx.js';

const err = (msg) => `2026/12/20 10:00:00 [error] 1#0: *1 ${msg}, client: 1.2.3.4, server: x, request: "GET /a HTTP/1.1"`;

test('nuevos entrega solo lo agregado, respeta líneas parciales y detecta rotación', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'nginx-nuevos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ruta = join(dir, 'error.log');
  const lector = crearLectorNginx({ ruta });

  writeFileSync(ruta, `${err('uno')}\n2026/12/20 10:00:01 [warn] 1#0: ruido\n${err('dos')}\n`);
  const r1 = await lector.nuevos(undefined);
  assert.deepEqual(r1.eventos.map((e) => e.mensaje), ['uno', 'dos']);
  assert.equal(r1.hayMas, false);
  assert.match(r1.cursor, /^\d+:\d+$/);
  assert.ok(r1.eventos[0].linea.includes('request: "GET /a HTTP/1.1"'));

  // Una línea a medio escribir no se entrega hasta que termina.
  appendFileSync(ruta, `${err('tres')}\n${err('cuatro').slice(0, 30)}`);
  const r2 = await lector.nuevos(r1.cursor);
  assert.deepEqual(r2.eventos.map((e) => e.mensaje), ['tres']);
  appendFileSync(ruta, `${err('cuatro').slice(30)}\n`);
  const r3 = await lector.nuevos(r2.cursor);
  assert.deepEqual(r3.eventos.map((e) => e.mensaje), ['cuatro']);

  // Sin novedades: lista vacía y el mismo cursor.
  const r4 = await lector.nuevos(r3.cursor);
  assert.deepEqual(r4.eventos, []);
  assert.equal(r4.cursor, r3.cursor);

  // Rotación: el archivo nuevo tiene otro inode y se lee desde el principio.
  writeFileSync(`${ruta}.nuevo`, `${err('despues de rotar')}\n`);
  renameSync(`${ruta}.nuevo`, ruta);
  const r5 = await lector.nuevos(r4.cursor);
  assert.equal(r5.reiniciado, true);
  assert.deepEqual(r5.eventos.map((e) => e.mensaje), ['despues de rotar']);
});

test('nuevos informa archivo inexistente sin fallar', async () => {
  const lector = crearLectorNginx({ ruta: '/no/existe/error.log' });
  const r = await lector.nuevos(undefined);
  assert.equal(r.disponible, false);
  assert.equal(r.motivo, 'no_existe');
});
