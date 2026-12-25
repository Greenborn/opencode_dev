import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { diasRestantes, sumarCorridos, sumarHabiles } from '../src/legal/plazos.js';
import { crearEntorno } from './util/app.js';
import * as f from './util/fabricas.js';
import { montar } from './util/estatico.js';
import { carritoCon, comprar, medioTransferencia, sinFacturacion } from './compra/util.js';

const API = '/api/tienda';
const DOCUMENTOS = ['privacidad', 'terminos-y-condiciones', 'derechos-arco'];
const zonaHoraria = 'America/Argentina/Buenos_Aires';

test('plazos: corridos y hábiles con fines de semana, feriados y hora local', () => {
  const viernes = '2026-12-18T12:00:00.000Z';
  assert.equal(sumarCorridos(viernes, 10, { zonaHoraria }), '2026-12-29T02:59:59.000Z');
  assert.equal(sumarHabiles(viernes, 1, { zonaHoraria, feriados: [] }), '2026-12-22T02:59:59.000Z'); // lunes 21
  assert.equal(sumarHabiles(viernes, 5, { zonaHoraria, feriados: ['2026-12-21', '2026-12-25'] }), '2026-12-30T02:59:59.000Z'); // martes 29
  // 01:00 UTC todavía es el día anterior en Argentina.
  assert.equal(sumarCorridos('2026-12-19T01:00:00.000Z', 1, { zonaHoraria }), '2026-12-20T02:59:59.000Z');
  assert.equal(diasRestantes(viernes, '2026-12-18T23:00:00.000Z', { zonaHoraria }), 0);
  assert.equal(diasRestantes(viernes, '2026-12-17T12:00:00.000Z', { zonaHoraria }), -1);
});

test('textos por defecto: BORRADOR, versión, fecha y edición desde el panel', async () => {
  const e = await crearEntorno();
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const leer = async (documento) => (await request(e.app).get(`${API}/legal/${documento}`)).body.data;
    const guardar = (clave, valor) => request(e.app).put(`${API}/admin/configuracion/${clave}`).set(admin.cabeceras).send({ valor });

    for (const documento of DOCUMENTOS) {
      const d = await leer(documento);
      assert.match(d.contenido_md, /BORRADOR/);
      assert.match(d.contenido_md, /revisarlo un asesor legal/);
      assert.deepEqual([d.version, d.borrador, d.actualizado_en], [1, true, '2026-12-25T00:00:00.000Z']);
    }
    assert.match((await leer('privacidad')).contenido_md, /\[COMPLETAR titular/);
    assert.equal((await request(e.app).get(`${API}/legal/otro`)).status, 404);
    const lista = (await request(e.app).get(`${API}/legal`)).body.data;
    assert.deepEqual(lista.map((d) => d.documento), DOCUMENTOS);
    assert.ok(!('contenido_md' in lista[0]));

    assert.equal((await guardar('legal.responsable.nombre', 'Comercio SA')).status, 200);
    const conNombre = await leer('privacidad');
    assert.match(conNombre.contenido_md, /Comercio SA/);
    assert.equal(conNombre.version, 2);
    await guardar('legal.privacidad', '# Texto propio');
    const propio = await leer('privacidad');
    assert.deepEqual([propio.contenido_md, propio.borrador, propio.version], ['# Texto propio', false, 3]);
    await guardar('legal.privacidad', null);
    assert.deepEqual([(await leer('privacidad')).borrador, (await leer('privacidad')).version], [true, 4]);
    assert.equal((await guardar('legal.responsable.email', 'no-es-email')).status, 400);
    assert.equal((await guardar('legal.plazos.accesoDiasCorridos', 90)).status, 400);

    const publica = JSON.stringify((await request(e.app).get(`${API}/config`)).body);
    assert.ok(!publica.includes('Comercio SA') && !publica.includes('"legal"'));
  } finally {
    await e.cerrar();
  }
});

test('registro y checkout guardan la versión aceptada y la fecha', async () => {
  const e = await crearEntorno({ config: sinFacturacion });
  try {
    const alta = await request(e.app).post(`${API}/cuenta/registro`).send({ email: 'n@example.com', password: 'clave-segura-123', nombre: 'N' });
    assert.ok(alta.status < 300, JSON.stringify(alta.body));
    const cliente = await e.knex('tienda_clientes').first();
    assert.equal(cliente.version_politica, '1');
    assert.ok(cliente.aceptado_en);

    const { variantes: [v] } = await f.crearProducto(e.knex, { variantes: [{ stock_fisico: 5 }] });
    await medioTransferencia(e.knex);
    const compra = await comprar(e.app, await carritoCon(e.app, v.id));
    assert.equal(compra.status, 201, JSON.stringify(compra.body));
    const pedido = await e.knex('tienda_pedidos').first();
    assert.equal(pedido.version_politica, '1');
    assert.ok(pedido.aceptado_en);
  } finally {
    await e.cerrar();
  }
});

test('las páginas legales y /arco salen en el HTML estático y se regeneran al editar', async (t) => {
  const m = await montar(t);
  for (const documento of DOCUMENTOS) {
    const html = await m.leer(`${documento}.html`);
    assert.match(html, /BORRADOR/);
    assert.match(html, /Versión 1\. Última edición: 2026-12-25/);
    assert.match(await m.leer('sitemap-paginas.xml'), new RegExp(`/${documento}<`));
  }
  assert.match(await m.leer('arco.html'), /Solicitudes sobre mis datos/);
  await m.guardar('legal.terminos', 'Condiciones propias del comercio.');
  assert.match(await m.leer('terminos-y-condiciones.html'), /Condiciones propias del comercio/);
});
