import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { cerrarTodo, crearApp, TODOS_LOS_PERMISOS, grafoComando, grafoEspera, esperarHasta, socketFalso, NODE } from './helpers/entorno.js';

after(cerrarTodo);

const CON = (permisos) => ({ 'x-permisos': permisos });

async function crearFlujo(app, datos) {
  const res = await request(app).post('/api/flujos').set(CON(TODOS_LOS_PERMISOS)).send({
    nombre: 'Flujo de prueba', descripcion: 'x', activo: true, grafo: grafoComando(['-e', '1']), ...datos,
  });
  return res.body.data;
}

test('sin permiso cada ruta responde 403', async () => {
  const { app } = await crearApp();
  const casos = [
    ['get', '/api/flujos'], ['get', '/api/flujos/1'], ['post', '/api/flujos'], ['put', '/api/flujos/1'],
    ['delete', '/api/flujos/1'], ['patch', '/api/flujos/1/activo'], ['post', '/api/flujos/1/ejecuciones'],
    ['get', '/api/flujos/1/ejecuciones'], ['get', '/api/flujos/ejecuciones'], ['get', '/api/flujos/ejecuciones/1'],
    ['post', '/api/flujos/ejecuciones/1/cancelar'], ['get', '/api/flujos/ejecuciones/en-curso'],
  ];
  for (const [metodo, ruta] of casos) {
    const res = await request(app)[metodo](ruta).set(CON('flujos.otro'));
    assert.equal(res.status, 403, `${metodo} ${ruta}`);
  }
});

test('permiso de un recurso no alcanza para otro', async () => {
  const { app } = await crearApp();
  const res = await request(app).post('/api/flujos').set(CON('flujos.listar'));
  assert.equal(res.status, 403);
});

test('crear, ver, editar y eliminar un flujo', async () => {
  const { app } = await crearApp();
  const creado = await crearFlujo(app);
  assert.equal(creado.nombre, 'Flujo de prueba');
  assert.equal(creado.activo, true);
  assert.equal(creado.grafo.nodos.length, 1);

  const ver = await request(app).get(`/api/flujos/${creado.id}`).set(CON(TODOS_LOS_PERMISOS));
  assert.equal(ver.body.data.id, creado.id);

  const editado = await request(app).put(`/api/flujos/${creado.id}`).set(CON(TODOS_LOS_PERMISOS))
    .send({ nombre: 'Nuevo', grafo: grafoEspera(0) });
  assert.equal(editado.body.data.nombre, 'Nuevo');

  const borrado = await request(app).delete(`/api/flujos/${creado.id}`).set(CON(TODOS_LOS_PERMISOS));
  assert.equal(borrado.status, 200);
  const noExiste = await request(app).get(`/api/flujos/${creado.id}`).set(CON(TODOS_LOS_PERMISOS));
  assert.equal(noExiste.status, 404);
});

test('un grafo inválido responde 400 con errores', async () => {
  const { app } = await crearApp();
  const res = await request(app).post('/api/flujos').set(CON(TODOS_LOS_PERMISOS))
    .send({ nombre: 'Malo', activo: false, grafo: { version: 1, nodos: [{ id: 'a', tipo: 'http', datos: {} }], conexiones: [] } });
  assert.equal(res.status, 400);
  assert.equal(res.body.status, false);
  assert.ok(res.body.errors.some((e) => e.includes('Tipo de nodo')));
});

test('el listado pagina y filtra por nombre', async () => {
  const { app } = await crearApp();
  await crearFlujo(app, { nombre: 'Alfa' });
  await crearFlujo(app, { nombre: 'Beta' });
  const res = await request(app).get('/api/flujos?search=alf&pageSize=10').set(CON(TODOS_LOS_PERMISOS));
  assert.equal(res.body.total, 1);
  assert.equal(res.body.data[0].nombre, 'Alfa');
});

test('activar y desactivar un flujo', async () => {
  const { app } = await crearApp();
  const flujo = await crearFlujo(app, { activo: false });
  const activado = await request(app).patch(`/api/flujos/${flujo.id}/activo`).set(CON(TODOS_LOS_PERMISOS)).send({ activo: true });
  assert.equal(activado.body.data.activo, true);
  const desactivado = await request(app).patch(`/api/flujos/${flujo.id}/activo`).set(CON(TODOS_LOS_PERMISOS)).send({ activo: false });
  assert.equal(desactivado.body.data.activo, false);
  const invalido = await request(app).patch(`/api/flujos/${flujo.id}/activo`).set(CON(TODOS_LOS_PERMISOS)).send({ activo: 'si' });
  assert.equal(invalido.status, 400);
});

test('ejecutar un flujo inactivo responde 409', async () => {
  const { app } = await crearApp();
  const flujo = await crearFlujo(app, { activo: false });
  const res = await request(app).post(`/api/flujos/${flujo.id}/ejecuciones`).set(CON(TODOS_LOS_PERMISOS));
  assert.equal(res.status, 409);
  assert.match(res.body.message, /desactivado/);
});

test('ejecutar un flujo activo responde 201 y el historial queda completado', async () => {
  const { app } = await crearApp();
  const flujo = await crearFlujo(app);
  const lanzada = await request(app).post(`/api/flujos/${flujo.id}/ejecuciones`).set(CON(TODOS_LOS_PERMISOS));
  assert.equal(lanzada.status, 201);
  const id = lanzada.body.ejecucion_id;
  await esperarHasta(async () => {
    const r = await request(app).get(`/api/flujos/ejecuciones/${id}`).set(CON(TODOS_LOS_PERMISOS));
    return r.body.data.estado !== 'en_curso';
  });
  const detalle = await request(app).get(`/api/flujos/ejecuciones/${id}`).set(CON(TODOS_LOS_PERMISOS));
  assert.equal(detalle.body.data.estado, 'completado');
  assert.equal(detalle.body.data.usuario_id, 7);
  assert.equal(detalle.body.data.flujo_nombre, 'Flujo de prueba');
  assert.equal(detalle.body.data.pasos[0].estado, 'ok');

  const historial = await request(app).get(`/api/flujos/${flujo.id}/ejecuciones`).set(CON(TODOS_LOS_PERMISOS));
  assert.equal(historial.body.total, 1);
  const global = await request(app).get('/api/flujos/ejecuciones?estado=error').set(CON(TODOS_LOS_PERMISOS));
  assert.equal(global.body.total, 0);
});

test('una segunda ejecución del mismo flujo mientras corre responde 409', async () => {
  const { app } = await crearApp();
  const flujo = await crearFlujo(app, { grafo: grafoEspera(60) });
  const primera = await request(app).post(`/api/flujos/${flujo.id}/ejecuciones`).set(CON(TODOS_LOS_PERMISOS));
  assert.equal(primera.status, 201);
  const segunda = await request(app).post(`/api/flujos/${flujo.id}/ejecuciones`).set(CON(TODOS_LOS_PERMISOS));
  assert.equal(segunda.status, 409);
  const enCurso = await request(app).get('/api/flujos/ejecuciones/en-curso').set(CON(TODOS_LOS_PERMISOS));
  assert.equal(enCurso.body.data.length, 1);
  assert.equal(enCurso.body.data[0].total_pasos, 1);
  // no se puede editar ni borrar con una ejecución en curso
  const editar = await request(app).put(`/api/flujos/${flujo.id}`).set(CON(TODOS_LOS_PERMISOS)).send({ nombre: 'X', grafo: grafoEspera(0) });
  assert.equal(editar.status, 409);
  const cancelar = await request(app).post(`/api/flujos/ejecuciones/${primera.body.ejecucion_id}/cancelar`).set(CON(TODOS_LOS_PERMISOS));
  assert.equal(cancelar.status, 200);
  await esperarHasta(async () => {
    const r = await request(app).get(`/api/flujos/ejecuciones/${primera.body.ejecucion_id}`).set(CON(TODOS_LOS_PERMISOS));
    return r.body.data.estado === 'cancelado';
  });
});

test('el límite global de concurrencia responde 409 por demasiadas ejecuciones', async () => {
  const { app } = await crearApp({ opciones: { maxEjecucionesConcurrentes: 1 } });
  const uno = await crearFlujo(app, { nombre: 'Uno', grafo: grafoEspera(60) });
  const dos = await crearFlujo(app, { nombre: 'Dos', grafo: grafoEspera(60) });
  const primera = await request(app).post(`/api/flujos/${uno.id}/ejecuciones`).set(CON(TODOS_LOS_PERMISOS));
  assert.equal(primera.status, 201);
  const segunda = await request(app).post(`/api/flujos/${dos.id}/ejecuciones`).set(CON(TODOS_LOS_PERMISOS));
  assert.equal(segunda.status, 409);
  assert.match(segunda.body.message, /demasiadas/);
  await request(app).post(`/api/flujos/ejecuciones/${primera.body.ejecucion_id}/cancelar`).set(CON(TODOS_LOS_PERMISOS));
});

test('cancelar una ejecución inexistente o ya terminada responde 404', async () => {
  const { app } = await crearApp();
  const res = await request(app).post('/api/flujos/ejecuciones/999/cancelar').set(CON(TODOS_LOS_PERMISOS));
  assert.equal(res.status, 404);
});

test('ids inválidos responden 400 y flujo inexistente 404', async () => {
  const { app } = await crearApp();
  assert.equal((await request(app).get('/api/flujos/abc').set(CON(TODOS_LOS_PERMISOS))).status, 400);
  assert.equal((await request(app).get('/api/flujos/404').set(CON(TODOS_LOS_PERMISOS))).status, 404);
  assert.equal((await request(app).post('/api/flujos/404/ejecuciones').set(CON(TODOS_LOS_PERMISOS))).status, 404);
});

test('el progreso se emite solo a la sala perm:flujos.ver y nunca por broadcast', async () => {
  const socket = socketFalso();
  const { app } = await crearApp({ socket });
  const flujo = await crearFlujo(app, { grafo: grafoComando(['-e', 'console.log("hola")']) });
  const lanzada = await request(app).post(`/api/flujos/${flujo.id}/ejecuciones`).set(CON(TODOS_LOS_PERMISOS));
  await esperarHasta(() => socket.emitidos.some((e) => e.evento === 'flujos:ejecucion:fin'));
  const eventos = socket.emitidos.map((e) => e.evento);
  assert.ok(eventos.includes('flujos:ejecucion:inicio'));
  assert.ok(eventos.includes('flujos:ejecucion:paso'));
  assert.ok(eventos.includes('flujos:ejecucion:salida'));
  assert.ok(socket.emitidos.every((e) => e.sala === 'perm:flujos.ver'));
  const fin = socket.emitidos.find((e) => e.evento === 'flujos:ejecucion:fin');
  assert.equal(fin.payload.ejecucion_id, lanzada.body.ejecucion_id);
  assert.equal(fin.payload.estado, 'completado');
  assert.equal(typeof NODE, 'string');
});

test('iniciar() marca como error las ejecuciones que quedaron en curso', async () => {
  const { app, db, motor } = await crearApp();
  const flujo = await crearFlujo(app);
  const [ejecucionId] = await db('flujos_ejecuciones').insert({
    flujo_id: flujo.id, flujo_nombre: 'Huérfano', estado: 'en_curso', disparo: 'manual', total_pasos: 1,
  });
  await db('flujos_ejecucion_pasos').insert({
    ejecucion_id: ejecucionId, nodo_id: 'a', orden: 0, tipo: 'comando', estado: 'en_curso',
  });
  await motor.iniciar();
  const fila = await db('flujos_ejecuciones').where({ id: ejecucionId }).first();
  assert.equal(fila.estado, 'error');
  assert.equal(fila.error, 'interrumpida por reinicio');
  const paso = await db('flujos_ejecucion_pasos').where({ ejecucion_id: ejecucionId }).first();
  assert.equal(paso.estado, 'error');
});

test('crearMotorFlujos valida opciones obligatorias', async () => {
  const { crearMotorFlujos } = await import('../src/index.js');
  assert.throws(() => crearMotorFlujos({}), /db/);
  assert.throws(() => crearMotorFlujos({ db: { schema: {} }, tabla: 'x', recurso: 'flujos', requirePermission: () => {}, socket: 'malo' }), /socket/);
  assert.throws(() => crearMotorFlujos({ db: { schema: {} }, tabla: 'x', recurso: 'flujos', requirePermission: () => {}, socket: null, comandosPermitidos: 'echo' }), /comandosPermitidos/);
});
