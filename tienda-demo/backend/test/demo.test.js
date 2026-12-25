/**
 * Recorrido de la API de los tres perfiles en un solo proceso: datos temporales, puertos
 * efímeros en 127.0.0.1 (tienda y simuladores) y todo se cierra al terminar.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { crearSimuladorMercadoPago } from '@greenborn/express-greenborn-tienda/simulador/mercadoPago';
import { crearDemo } from '../src/app.js';
import { migrar } from '../src/base.js';
import { sembrar } from '../src/sembrar.js';
import { carpetasDe, DIST, PLANTILLA } from '../src/entorno.js';
import { crearSimuladorSgi } from '../simuladores/sgi.js';

const API = '/api/tienda';
const SILENCIO = { log() {}, info() {}, warn() {}, debug() {}, error: (...a) => console.error(...a) };
const ADMIN = { email: 'admin@tienda-demo.example', password: 'clave-de-prueba-123' };
const COMPILADO = existsSync(join(DIST, 'index.html'));

const escuchar = (servidor) => new Promise((listo) => servidor.listen(0, '127.0.0.1', () => listo(`http://127.0.0.1:${servidor.address().port}`)));
const cerrar = (servidor) => new Promise((listo) => { servidor.closeAllConnections(); servidor.close(listo); });
const pausa = (ms) => new Promise((seguir) => { setTimeout(seguir, ms); });

async function hasta(condicion, que) {
  for (let i = 0; i < 100; i += 1) {
    if (await condicion()) return;
    await pausa(30);
  }
  assert.fail(`No ocurrió: ${que}`);
}

async function montar(t, perfil) {
  const raiz = await mkdtemp(join(tmpdir(), 'tienda-demo-'));
  const sgi = crearSimuladorSgi({ apiKey: 'clave-sgi', logger: SILENCIO });
  const sgiHttp = createServer(sgi);
  const tiendaHttp = createServer();
  const urlTienda = await escuchar(tiendaHttp);
  const simuladorMp = crearSimuladorMercadoPago({
    secretoWebhook: 'secreto-webhook', urlWebhook: `${urlTienda}${API}/webhooks/mercadopago`,
    urlRetorno: 'http://localhost:5175', logger: SILENCIO,
  });
  const mpHttp = createServer(simuladorMp);
  const env = {
    TIENDA_SECRETO_PEDIDOS: 'secreto-de-pruebas-de-32-caracteres-o-mas',
    MERCADOPAGO_API_BASE: await escuchar(mpHttp),
    MERCADOPAGO_ACCESS_TOKEN: 'TEST-simulador',
    MERCADOPAGO_WEBHOOK_SECRET: 'secreto-webhook',
    SGI_EVENTOS_URL: `${await escuchar(sgiHttp)}/eventos`,
    SGI_EVENTOS_API_KEY: 'clave-sgi',
  };
  // Sin compilación del front, un service worker mínimo para probar su ruta.
  let swFile = join(DIST, 'sw.js');
  if (!existsSync(swFile)) {
    swFile = join(raiz, 'sw.js');
    await writeFile(swFile, '// sw de prueba\n');
  }
  const correos = [];
  const carpetas = carpetasDe(perfil, raiz);
  const demo = crearDemo({ perfil, env, carpetas, swFile, logger: SILENCIO, alEnviarEmail: (c) => correos.push(c) });
  t.after(async () => {
    await cerrar(tiendaHttp);
    await cerrar(mpHttp);
    if (sgiHttp.listening) await cerrar(sgiHttp);
    await demo.cerrar();
    await rm(raiz, { recursive: true, force: true });
  });
  await migrar(demo.knex);
  await demo.tienda.listo;
  assert.equal(await sembrar({ demo, perfil, admin: ADMIN }), true);
  assert.equal(await sembrar({ demo, perfil, admin: ADMIN }), false, 'sembrar dos veces no duplica');
  tiendaHttp.on('request', demo.app);
  const web = request(demo.app);
  const ok = async (peticion, status = 200) => {
    const r = await peticion;
    assert.equal(r.status, status, `${r.req.method} ${r.req.path}: ${JSON.stringify(r.body)}`);
    return r.body.data;
  };
  return { demo, web, ok, sgi, sgiHttp, simuladorMp, correos, carpetas };
}

/** Catálogo y ficha públicos; devuelve la primera variante disponible del producto. */
async function catalogo({ web, ok }, slug) {
  const lista = await ok(web.get(`${API}/productos`));
  assert.equal(lista.total, 4);
  const ficha = await ok(web.get(`${API}/productos/${slug}`));
  assert.ok(ficha.variantes.length > 0, 'la ficha trae variantes');
  assert.ok(ficha.imagenes.length > 0, 'la ficha trae imagen');
  const imagen = await web.get(`/api/imagenes/${ficha.imagenes[0].imagen_id}/miniatura?ancho=360`);
  assert.equal(imagen.status, 200);
  return ficha.variantes[0];
}

async function carrito({ web, ok }, variante_id, cantidad = 1) {
  const { token } = await ok(web.post(`${API}/carrito`), 201);
  const cabeceras = { 'X-Carrito-Token': token };
  await ok(web.post(`${API}/carrito/items`).set(cabeceras).send({ variante_id, cantidad }));
  return cabeceras;
}

let claves = 0;
async function comprar({ web, ok }, cabeceras, { medio_pago_codigo, envio }) {
  const cotizacion = await ok(web.post(`${API}/checkout/cotizar`).set(cabeceras).send({ medio_pago_codigo, envio }));
  claves += 1;
  const domicilio = envio.metodo_codigo === 'domicilio'
    ? { calle: 'Inventada', numero: '10', localidad: 'Tandil', provincia: 'Buenos Aires' } : {};
  return ok(web.post(`${API}/checkout`).set(cabeceras).set('Idempotency-Key', `demo-clave-${process.pid}-${claves}`).send({
    comprador: { email: 'compra@example.com', nombre: 'Ana', apellido: 'Ejemplo', telefono: '2494000000' },
    medio_pago_codigo,
    envio: { ...envio, ...domicilio },
    total_esperado_cent: cotizacion.total_cent,
  }), 201);
}

async function ingresarAdmin({ web }) {
  const r = await web.post('/api/user/login').send({ username: ADMIN.email, password: ADMIN.password });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return { Authorization: `Bearer ${r.body.data.token}` };
}

/** HTML estático desde la plantilla (o la compilación) y sus reglas de ruta. */
async function estatico({ demo, web }, slug) {
  const resultado = await demo.estatico.publicar(COMPILADO ? { compilado: DIST } : { plantilla: PLANTILLA });
  assert.deepEqual(resultado.errores, []);
  const inicio = await web.get('/').set('Accept', 'text/html');
  assert.equal(inicio.status, 200);
  assert.match(inicio.text, /<title>/);
  assert.match((await web.get(`/producto/${slug}`)).text, /application\/ld\+json/);
  assert.match((await web.get('/carrito')).text, /noindex/);
  assert.equal((await web.get('/producto/no-existe')).status, 404);
  assert.equal((await web.get('/productos/')).status, 301);
  const robots = await web.get('/robots.txt');
  assert.equal(robots.status, 200);
  assert.equal((await web.get('/sitemap.xml')).status, 200);
  if (COMPILADO) {
    const recurso = /src="(\/assets\/[^"]+\.js)"/.exec(inicio.text)[1];
    assert.match((await web.get(recurso)).headers['cache-control'], /immutable/);
  }
  return inicio.text;
}

test('indumentaria: compra pagada en el simulador de Mercado Pago y eventos en el SGI', async (t) => {
  const e = await montar(t, 'indumentaria');
  const config = await e.ok(e.web.get(`${API}/config`));
  assert.equal(config.venta.modo, 'online');
  assert.equal(config.pwa.activa, false);
  assert.deepEqual(config.medios_pago.map((m) => m.codigo), ['mercado-pago', 'transferencia']);
  assert.equal((await e.web.get('/manifest.webmanifest')).status, 404);
  const variante = await catalogo(e, 'remera-brisa');
  const cabeceras = await carrito(e, variante.id, 2);
  const conCupon = await e.ok(e.web.put(`${API}/carrito/cupon`).set(cabeceras).send({ codigo: 'BIENVENIDA' }));
  assert.ok(conCupon, 'el cupón se aplica');

  const compra = await comprar(e, cabeceras, { medio_pago_codigo: 'mercado-pago', envio: { metodo_codigo: 'domicilio', codigo_postal: '7000' } });
  assert.ok(compra.pago.url_pago.includes('/checkout/'), JSON.stringify(compra));
  const ordenId = compra.pago.url_pago.split('/').pop();
  const retorno = await e.simuladorMp.simulador.resolver(ordenId, 'aprobar');
  assert.ok(retorno.startsWith('http://localhost:5175/'), retorno);
  const pedido = () => e.demo.knex('tienda_pedidos').where({ codigo: compra.pedido.codigo }).first();
  await hasta(async () => (await pedido()).estado === 'confirmado', 'el pedido queda confirmado por el aviso');
  await hasta(() => e.sgi.eventos.some((x) => x.tipo === 'compra_efectuada'), 'compra_efectuada llega al SGI');
  await e.ok(e.web.get(`${API}/pedidos/${compra.pedido.codigo}`).set('X-Pedido-Token', compra.token));
  await e.demo.tienda.servicios.notificaciones.procesar();
  assert.ok(e.correos.length > 0, 'se avisa por correo simulado');

  await estatico(e, 'remera-brisa');
});

test('ferretería: transferencia y retiro, panel, eventos del SGI y PWA', async (t) => {
  const e = await montar(t, 'ferreteria');
  const config = await e.ok(e.web.get(`${API}/config`));
  assert.equal(config.pwa.activa, true);
  assert.equal(config.modulos.cupones, false);
  const variante = await catalogo(e, 'martillo-carpintero-500');
  const cabeceras = await carrito(e, variante.id);
  const compra = await comprar(e, cabeceras, { medio_pago_codigo: 'transferencia', envio: { metodo_codigo: 'retiro' } });
  assert.equal(compra.pedido.estado, 'pendiente_pago');

  const invalido = await e.web.post('/api/user/login').send({ username: ADMIN.email, password: 'incorrecta' });
  assert.equal(invalido.status, 401);
  const admin = await ingresarAdmin(e);
  const fila = await e.demo.knex('tienda_pedidos').where({ codigo: compra.pedido.codigo }).first('id');
  await e.ok(e.web.post(`${API}/admin/pedidos/${fila.id}/confirmar-pago`).set(admin).send({}));

  const categoria = await e.web.post(`${API}/admin/categorias`).set(admin).send({ nombre: 'Jardín' });
  assert.equal(categoria.status, 201, JSON.stringify(categoria.body));
  await e.ok(e.web.post(`${API}/admin/productos`).set(admin).send({ nombre: 'Pala de punta', sku: 'PAL-1' }), 201);
  await e.ok(e.web.put(`${API}/admin/precios/${variante.id}`).set(admin).send({ precio_cent: 1390000 }));
  for (const tipo of ['login_invalido', 'compra_efectuada', 'categoria_creada', 'producto_creado', 'precio_modificado']) {
    await hasta(() => e.sgi.eventos.some((x) => x.tipo === tipo), `${tipo} llega al SGI`);
  }

  const inicio = await estatico(e, 'martillo-carpintero-500');
  assert.match(inicio, /rel="manifest"/);
  const manifest = await e.web.get('/manifest.webmanifest');
  assert.equal(manifest.status, 200);
  const nombre = JSON.parse(manifest.text ?? manifest.body.toString()).short_name;
  assert.equal(nombre, 'Tornillo');
  for (const tipo of ['192', '512', '192-maskable', '512-maskable', 'apple-180']) {
    assert.equal((await e.web.get(`/pwa/icono-${tipo}.png`)).status, 200, `ícono ${tipo}`);
  }
  assert.equal((await e.web.get('/offline.html')).status, 200);
  assert.equal((await e.web.get('/sw.js')).status, 200);

  // Con el SGI apagado se sigue comprando y administrando.
  await cerrar(e.sgiHttp);
  const otra = await carrito(e, variante.id);
  await comprar(e, otra, { medio_pago_codigo: 'transferencia', envio: { metodo_codigo: 'retiro' } });
  await e.ok(e.web.put(`${API}/admin/precios/${variante.id}`).set(admin).send({ precio_cent: 1420000 }));

  await e.ok(e.web.put(`${API}/admin/configuracion/pwa.activa`).set(admin).send({ valor: false }));
  assert.equal((await e.web.get('/manifest.webmanifest')).status, 404);
  assert.match((await e.web.get('/sw.js')).text, /unregister/);
  await e.demo.estatico.esperar();
  assert.doesNotMatch((await e.web.get('/').set('Accept', 'text/html')).text, /rel="manifest"/);
});

test('WhatsApp: pedido sin pago en línea, con enlace wa.me', async (t) => {
  const e = await montar(t, 'whatsapp');
  const config = await e.ok(e.web.get(`${API}/config`));
  assert.equal(config.venta.modo, 'whatsapp');
  assert.equal(config.clientes.registroLocal, false);
  const variante = await catalogo(e, 'miel-de-pradera-500');
  const cabeceras = await carrito(e, variante.id, 2);
  const compra = await comprar(e, cabeceras, { medio_pago_codigo: 'whatsapp', envio: { metodo_codigo: 'convenir' } });
  assert.equal(compra.pedido.estado, 'a_confirmar');
  assert.match(compra.whatsapp_url, /^https:\/\/wa\.me\/5492490000003\?text=/);
  await estatico(e, 'miel-de-pradera-500');
});
