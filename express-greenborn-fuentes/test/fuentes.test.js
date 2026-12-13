import assert from 'node:assert/strict';
import { access, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { test } from 'node:test';
import { strToU8 } from 'fflate';
import request from 'supertest';
import { leerFuente } from '../src/index.js';
import { crearApp, exportable, PNG, ttf, zip } from './ayuda.js';

const API = '/api/fuentes';
const como = (app, usuario) => {
  const pedir = (metodo) => (ruta) => {
    const r = request(app)[metodo](`${API}${ruta}`);
    return usuario ? r.set('x-usuario', String(usuario)) : r;
  };
  return { get: pedir('get'), post: pedir('post'), put: pedir('put'), delete: pedir('delete') };
};
const importar = async (ctx, usuario, archivo, cuerpo) => {
  const api = como(ctx.app, usuario);
  const analisis = await api.post('/importaciones').attach('archivo', archivo, 'export.zip').expect(201);
  const { id } = analisis.body.data;
  await api.post(`/importaciones/${id}/confirmar`).send(cuerpo).expect(202);
  await ctx.fuentes.esperarImportaciones();
  const final = await api.get(`/importaciones/${id}`).expect(200);
  return { analisis: analisis.body.data, final: final.body.data };
};

test('leerFuente: nombres, peso, estilo y archivos inválidos', () => {
  const f = leerFuente(ttf({ familia: 'Ñandú', variante: 'Bold Italic', italica: true, licencia: 'OFL' }));
  assert.deepEqual([f.familia, f.peso, f.estilo, f.formato, f.autor, f.licencia],
    ['Ñandú', 700, 'italic', 'ttf', 'Autora Ñandú', 'OFL']);
  assert.equal(leerFuente(ttf({ familia: 'A', peso: 3 })).peso, 300);
  assert.equal(leerFuente(ttf({ familia: 'A', variante: 'SemiBold' })).peso, 400);
  const bueno = ttf({ familia: 'A' });
  for (const malo of [Buffer.alloc(0), Buffer.from('<html></html>'), bueno.subarray(0, 60), bueno.subarray(0, 200)]) {
    assert.throws(() => leerFuente(malo), { codigo: 'FUENTE_INVALIDA' });
  }
});

test('leerFuente: WOFF comprimido', () => {
  const origen = ttf({ familia: 'Comprimida con un nombre largo largo largo' });
  const tablas = [];
  for (let i = 0; i < origen.readUInt16BE(4); i += 1) {
    const b = 12 + i * 16;
    const datos = origen.subarray(origen.readUInt32BE(b + 8), origen.readUInt32BE(b + 8) + origen.readUInt32BE(b + 12));
    const chico = deflateSync(datos);
    tablas.push({ etiqueta: origen.subarray(b, b + 4), datos: chico.length < datos.length ? chico : datos, original: datos.length });
  }
  const cabecera = Buffer.alloc(44 + tablas.length * 20);
  cabecera.write('wOFF', 0, 'latin1');
  cabecera.writeUInt16BE(tablas.length, 12);
  let inicio = cabecera.length;
  tablas.forEach((t, i) => {
    t.etiqueta.copy(cabecera, 44 + i * 20);
    cabecera.writeUInt32BE(inicio, 48 + i * 20);
    cabecera.writeUInt32BE(t.datos.length, 52 + i * 20);
    cabecera.writeUInt32BE(t.original, 56 + i * 20);
    inicio += t.datos.length;
  });
  const f = leerFuente(Buffer.concat([cabecera, ...tablas.map((t) => t.datos)]));
  assert.deepEqual([f.formato, f.familia], ['woff', 'Comprimida con un nombre largo largo largo']);
});

test('permisos CRUD del SSO en todas las rutas', async () => {
  const { app } = await crearApp();
  const alta = await como(app, 1).post('/').attach('archivos', ttf({ familia: 'Uno' }), 'uno.ttf').expect(201);
  const { id, variantes: [v] } = alta.body.data;

  await como(app, null).get('/list').expect(401);
  const lector = como(app, 2);
  await lector.get('/list').expect(200);
  await lector.get('/categorias').expect(200);
  await lector.get(`/${id}`).expect(200);
  await lector.get(`/variantes/${v.id}/archivo`).expect(200);
  await lector.post('/').attach('archivos', ttf({ familia: 'X' }), 'x.ttf').expect(403);
  await lector.put(`/${id}`).send({ nombre: 'X' }).expect(403);
  await lector.post(`/${id}/variantes`).attach('archivos', ttf({ familia: 'X' }), 'x.ttf').expect(403);
  await lector.delete(`/${id}/variantes/${v.id}`).expect(403);
  await lector.delete(`/${id}`).expect(403);
  await lector.post('/importaciones').attach('archivo', exportable(), 'e.zip').expect(403);

  const carga = como(app, 3); // listar y crear
  await carga.get(`/${id}`).expect(403);
  await carga.get(`/variantes/${v.id}/archivo`).expect(403);
  const imp = await carga.post('/importaciones').attach('archivo', exportable(), 'e.zip').expect(201);
  await carga.post(`/importaciones/${imp.body.data.id}/confirmar`).send({ existentes: 'reemplazar' }).expect(403);
  await como(app, 1).get(`/importaciones/${imp.body.data.id}`).expect(404); // es de otro usuario
});

test('alta, edición, variantes y baja', async () => {
  const { app, directorio, actividad, knex } = await crearApp();
  const api = como(app, 1);
  const alta = await api.post('/').field('categoria', 'Títulos')
    .attach('archivos', ttf({ familia: 'Uno' }), 'uno.ttf')
    .attach('archivos', zip({ 'b.ttf': ttf({ familia: 'Uno', variante: 'Bold' }) }), 'uno.zip')
    .attach('archivos', Buffer.from('nada'), 'malo.ttf')
    .expect(201);
  const fuente = alta.body.data;
  assert.deepEqual([fuente.nombre, fuente.autor, fuente.cantidad_variantes], ['Uno', 'Autora Ñandú', 2]);
  assert.deepEqual(alta.body.errores.map((e) => e.archivo), ['malo.ttf']);
  assert.ok(!('hash' in fuente.variantes[0]) && !('metadatos' in fuente));

  const bajada = await api.get(`/variantes/${fuente.variantes[0].id}/archivo`).buffer().parse((r, cb) => {
    const p = []; r.on('data', (d) => p.push(d)); r.on('end', () => cb(null, Buffer.concat(p)));
  }).expect('Content-Type', 'font/ttf').expect('X-Content-Type-Options', 'nosniff').expect(200);
  assert.deepEqual(bajada.body, ttf({ familia: 'Uno' }));

  await api.put(`/${fuente.id}`).send({ nombre: 'Renombrada', activa: false, origen: 'pirata', vista: '../../x' }).expect(200);
  const lista = await api.get('/list').query({ filters: JSON.stringify({ activa: false }), search: 'renom' }).expect(200);
  assert.equal(lista.body.data.totalRecords, 1);
  assert.deepEqual([lista.body.data.rows[0].origen, lista.body.data.rows[0].vista], ['manual', null]);

  await api.post(`/${fuente.id}/variantes`).attach('archivos', ttf({ familia: 'Uno' }), 'uno.ttf').expect(409);
  const mas = await api.post(`/${fuente.id}/variantes`)
    .attach('archivos', ttf({ familia: 'Uno', variante: 'Italic', italica: true }), 'i.ttf').expect(201);
  assert.equal(mas.body.data.cantidad_variantes, 3);
  for (const v of mas.body.data.variantes.slice(0, 2)) await api.delete(`/${fuente.id}/variantes/${v.id}`).expect(200);
  await api.delete(`/${fuente.id}/variantes/${mas.body.data.variantes[2].id}`).expect(409);
  assert.equal((await readdir(join(directorio, 'fuentes', String(fuente.id)))).length, 1);

  await api.delete(`/${fuente.id}`).expect(200);
  await api.get(`/${fuente.id}`).expect(404);
  await assert.rejects(access(join(directorio, 'fuentes', String(fuente.id))));
  assert.equal((await knex('fuentes_variantes')).length, 0);
  assert.deepEqual([actividad[0].accion, actividad.at(-1).accion], ['crear', 'eliminar']);

  await api.post('/').expect(400);
  await api.post('/').attach('archivos', Buffer.from('nada'), 'malo.ttf').expect(400);
});

test('importación: analiza, informa y guarda las fuentes reales', async () => {
  const ctx = await crearApp();
  const { analisis, final } = await importar(ctx, 1, exportable(), { existentes: 'omitir' });
  assert.equal(analisis.estado, 'analizada');
  assert.equal(analisis.analisis.manifiesto.coincide, true);
  assert.equal(analisis.analisis.fuentes, 3);
  assert.deepEqual(analisis.analisis.sinZip.ejemplos, ['sin zip', 'fallo']);
  assert.deepEqual(analisis.analisis.conError.ejemplos, [{ id: 'fallo', error: 'HTTP 404' }]);

  assert.equal(final.estado, 'terminada');
  assert.deepEqual(final.resultado.importadas, [
    { id: 'alfa', archivos: ['Alfa.ttf', 'Alfa Bold.ttf'] }, { id: 'beta', archivos: ['beta.ttf'] },
  ]);
  assert.deepEqual(final.resultado.fallidas.map((f) => [f.id, f.archivo]), [['beta', 'mala.otf'], ['rota', null]]);

  const api = como(ctx.app, 1);
  const { rows } = (await api.get('/list')).body.data;
  const alfa = rows.find((r) => r.nombre === 'Alfa Display');
  assert.deepEqual([alfa.autor, alfa.licencia, alfa.categoria], ['Ana', 'Gratis para uso personal', 'Dibujos']);
  assert.deepEqual((await api.get(`/${alfa.id}/vista`).expect('Content-Type', 'image/png').expect(200)).body, PNG);
  const beta = rows.find((r) => r.nombre === 'Beta');
  assert.equal(beta.vista, null); // la "imagen" era un SVG disfrazado

  // Beta declara la misma familia, peso y estilo que Alfa: recibe un nombre CSS propio.
  const variantes = (await api.get('/variantes').query({ fuentes: `${alfa.id},${beta.id}` })).body.data;
  assert.deepEqual(variantes.map((v) => [v.familia, v.peso]), [['Alfa', 400], ['Alfa', 700], ['Alfa Regular', 400]]);
  const porFamilia = await api.get(`/variantes?familia=${'Alfa&familia='}${Array(30).fill('x').join('&familia=')}`).expect(200);
  assert.equal(porFamilia.body.data.length, 2);
  assert.deepEqual((await readdir(join(ctx.directorio, 'temporales'))), []);
});

test('importación: omitir no toca nada y reemplazar respalda y conserva ids', async () => {
  const ctx = await crearApp();
  await importar(ctx, 1, exportable(), { existentes: 'omitir' });
  const api = como(ctx.app, 1);
  const antes = (await api.get('/list').query({ search: 'Alfa Display' })).body.data.rows[0];
  await api.put(`/${antes.id}`).send({ nombre: 'Editada', etiquetas: 'logo' }).expect(200);
  const original = (await api.get(`/${antes.id}`)).body.data;

  const otra = exportable({ alterar: (a) => {
    a['fuentes/alfa.zip'] = zip({
      'Alfa.ttf': ttf({ familia: 'Alfa' }), 'Alfa Bold.ttf': ttf({ familia: 'Alfa', variante: 'Bold', relleno: 9 }),
    });
  } });
  await api.post('/importaciones').attach('archivo', otra, 'e.zip').expect(201).then(async ({ body }) => {
    assert.equal(body.data.analisis.manifiesto.coincide, false);
    assert.deepEqual(body.data.analisis.manifiesto.tamanoDistinto.ejemplos, ['fuentes/alfa.zip']);
    const r = await api.post(`/importaciones/${body.data.id}/confirmar`).send({ existentes: 'omitir' }).expect(409);
    assert.equal(r.body.codigo, 'DIFERENCIAS_SIN_ACEPTAR');
    await api.delete(`/importaciones/${body.data.id}`).expect(200);
    await api.get(`/importaciones/${body.data.id}`).expect(404);
  });

  const omitida = await importar(ctx, 1, otra, { existentes: 'omitir', aceptarDiferencias: true });
  assert.deepEqual(omitida.final.resultado.omitidas, ['alfa', 'beta']);
  assert.equal((await api.get(`/${antes.id}`)).body.data.nombre, 'Editada');

  const { final } = await importar(ctx, 1, otra, { existentes: 'reemplazar', aceptarDiferencias: true });
  assert.deepEqual(final.resultado.reemplazadas.map((r) => r.id), ['alfa', 'beta']);
  const despues = (await api.get(`/${antes.id}`)).body.data;
  assert.deepEqual([despues.nombre, despues.etiquetas], ['Alfa Display', 'logo']);
  assert.equal(despues.variantes[0].id, original.variantes[0].id); // no cambió
  assert.notEqual(despues.variantes[1].id, original.variantes[1].id);
  assert.equal(despues.variantes[1].familia, 'Alfa'); // libera el nombre de la versión anterior
  await api.get(`/${antes.id}/vista`).expect(200);

  const respaldo = JSON.parse(await ctx.leer('respaldos', final.id, String(antes.id), 'registro.json'));
  assert.equal(respaldo.fuente.nombre, 'Editada');
  assert.ok((await ctx.leer('respaldos', final.id, String(antes.id), respaldo.variantes[1].archivo)).length > 0);
  assert.equal((await readdir(join(ctx.directorio, 'fuentes', String(antes.id)))).length, 3); // 2 variantes y la vista
});

test('importación: rechaza contenedores inválidos', async () => {
  const { app, directorio } = await crearApp();
  const casos = [
    [Buffer.from('no es un zip'), 'ZIP_INVALIDO'],
    [zip({ 'a.ttf': ttf({ familia: 'A' }) }), 'FORMATO_INVALIDO'],
    [exportable({ manifiesto: { formato: 'otro' } }), 'FORMATO_INVALIDO'],
    [exportable({ alterar: (a) => { delete a['descargas.json']; } }), 'FORMATO_INVALIDO'],
    [exportable({ alterar: (a) => { a['indice.json'] = strToU8('{'); } }), 'JSON_INVALIDO'],
    [exportable({ alterar: (a) => { a['../fuera.txt'] = strToU8('x'); } }), 'ZIP_INVALIDO'],
  ];
  for (const [archivo, codigo] of casos) {
    const r = await como(app, 1).post('/importaciones').attach('archivo', archivo, 'e.zip').expect(400);
    assert.equal(r.body.codigo, codigo);
  }
  assert.deepEqual(await readdir(join(directorio, 'temporales')), []);
});

test('límites de tamaño y validación de opciones', async () => {
  const { app } = await crearApp({ limites: { archivo: 2000 } });
  const r = await como(app, 1).post('/').attach('archivos', Buffer.alloc(5000), 'g.ttf').expect(413);
  assert.equal(r.body.status, false);
  const bomba = zip({ 'g.ttf': Buffer.alloc(100_000) }); // comprimido entra; descomprimido no
  const { body } = await como(app, 1).post('/').attach('archivos', bomba, 'b.zip').expect(413);
  assert.equal(body.codigo, 'ENTRADA_MUY_GRANDE');
  await assert.rejects(crearApp({ limites: { inventado: 1 } }), /límite desconocido/);
  await assert.rejects(crearApp({ directorio: '' }), /directorio/);
});
