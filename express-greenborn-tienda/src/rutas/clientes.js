// Dueño: agente 3C. Cuenta local, datos propios del cliente y clientes del panel.
import { errorValidacion, noEncontrado } from '../errores.js';
import { ok } from '../respuesta.js';
import { validar } from '../middlewares/validar.js';
import { validarDatosFiscales } from '../dominio/fiscal.js';
import { normalizarCodigoPostal } from '../dominio/envios.js';
import { paginar, reglasPaginacion } from '../util/comun.js';

const email = { tipo: 'email', requerido: true };
const password = { tipo: 'texto', requerido: true, recortar: false, min: 8, max: 128 };
const token = { tipo: 'texto', requerido: true, max: 100 };
const texto = (max, extra = {}) => ({ tipo: 'texto', max, ...extra });
const opcional = (max) => texto(max, { nulo: true });
const id = { params: { id: { tipo: 'entero', requerido: true, min: 1 } } };

const perfil = { nombre: opcional(100), apellido: opcional(100), telefono: opcional(40), acepta_novedades: { tipo: 'booleano' } };

const domicilio = {
  alias: opcional(60),
  destinatario: texto(150, { requerido: true }),
  telefono: opcional(40),
  calle: texto(150, { requerido: true }),
  numero: texto(20, { requerido: true }),
  piso: opcional(20),
  depto: opcional(20),
  codigo_postal: texto(10, { requerido: true }),
  localidad: texto(100, { requerido: true }),
  provincia: texto(100, { requerido: true }),
  referencias: opcional(255),
  predeterminado: { tipo: 'booleano' },
};

const facturacion = {
  alias: opcional(60),
  tipo_persona: texto(16, { requerido: true }),
  razon_social: texto(200, { requerido: true }),
  tipo_documento: texto(8, { requerido: true }),
  numero_documento: texto(16, { requerido: true }),
  condicion_iva: texto(32, { requerido: true }),
  domicilio_fiscal: opcional(255),
  codigo_postal: opcional(10),
  localidad: opcional(100),
  provincia: opcional(100),
  email: opcional(191),
  predeterminado: { tipo: 'booleano' },
};

function prepararDomicilio(datos) {
  const codigo_postal = normalizarCodigoPostal(datos.codigo_postal);
  if (codigo_postal === null) throw errorValidacion({ codigo_postal: 'Código postal inválido' });
  return { ...datos, codigo_postal };
}

function prepararPerfil({ alias, predeterminado, ...fiscales }) {
  const { datos, errores } = validarDatosFiscales(fiscales);
  if (Object.keys(errores).length > 0) throw errorValidacion(errores);
  return { ...datos, alias, predeterminado };
}

const booleanos = (fila) => ({ ...fila, predeterminado: Boolean(fila.predeterminado) });

function publico({ cliente_id, creado_en, actualizado_en, ...fila }) {
  return booleanos(fila);
}

function abm(cliente, ruta, campos, preparar, servicio) {
  cliente.get(ruta, async (req, res) => ok(res, (await servicio().listar({ usuario_id: req.user.id })).map(publico)));
  cliente.post(ruta, validar({ body: campos }), async (req, res) => {
    const fila = await servicio().crear({ usuario_id: req.user.id, datos: preparar(req.datos.body) });
    ok(res, publico(fila), 201);
  });
  cliente.get(`${ruta}/:id`, validar(id), async (req, res) => {
    const filas = await servicio().listar({ usuario_id: req.user.id });
    const fila = filas.find((f) => f.id === req.datos.params.id);
    if (!fila) throw noEncontrado();
    ok(res, publico(fila));
  });
  cliente.put(`${ruta}/:id`, validar({ ...id, body: campos }), async (req, res) => {
    const fila = await servicio().editar({ usuario_id: req.user.id, id: req.datos.params.id, datos: preparar(req.datos.body) });
    ok(res, publico(fila));
  });
  cliente.delete(`${ruta}/:id`, validar(id), async (req, res) => {
    await servicio().eliminar({ usuario_id: req.user.id, id: req.datos.params.id });
    ok(res, { id: req.datos.params.id });
  });
}

/** Listado del panel (sin notas internas ni datos de la cuenta); lo comparte la exportación CSV. */
export const consultaClientes = (knex) => knex('tienda_clientes as c')
  .join('user as u', 'u.id', 'c.usuario_id')
  .select('c.id', 'u.email', 'c.nombre', 'c.apellido', 'c.telefono', 'c.lista_precio_id',
    'c.email_verificado_en', 'c.anonimizado_en', 'c.creado_en');

export function filtrarClientes(consulta, { q }) {
  if (q) {
    consulta.where((b) => b.where('u.email', 'like', `%${q}%`)
      .orWhere('c.nombre', 'like', `%${q}%`).orWhere('c.apellido', 'like', `%${q}%`));
  }
  return consulta;
}

export function registrarClientes({ publica, cliente, admin }, ctx) {
  const clientes = () => ctx.servicios.clientes;

  if (ctx.config.clientes.registroLocal) {
    publica.post(
      '/cuenta/registro',
      ctx.limite('registro'),
      validar({ body: { email, password, nombre: texto(100, { requerido: true }), apellido: opcional(100), telefono: opcional(40) } }),
      async (req, res) => {
        await clientes().registrar(req.datos.body);
        ok(res, { mensaje: 'Revisá tu email para continuar' });
      },
    );
    publica.post('/cuenta/verificar', ctx.limite('registro'), validar({ body: { token, password } }), async (req, res) => {
      await clientes().verificar(req.datos.body);
      ok(res, { mensaje: 'Cuenta verificada, ya podés ingresar' });
    });
    publica.post('/cuenta/recuperar', ctx.limite('recuperacion'), validar({ body: { email } }), async (req, res) => {
      await clientes().recuperar(req.datos.body);
      ok(res, { mensaje: 'Si hay una cuenta con ese email, vas a recibir un enlace' });
    });
    publica.post('/cuenta/restablecer', ctx.limite('recuperacion'), validar({ body: { token, password } }), async (req, res) => {
      await clientes().restablecer(req.datos.body);
      ok(res, { mensaje: 'Contraseña actualizada, ya podés ingresar' });
    });
  }

  const verPerfil = async (usuario_id) => {
    const fila = await clientes().asegurarCliente({ usuario_id });
    return {
      email: await clientes().emailDeUsuario({ usuario_id }),
      email_verificado: Boolean(fila.email_verificado_en),
      tiene_password: await clientes().tienePassword({ usuario_id }),
      nombre: fila.nombre,
      apellido: fila.apellido,
      telefono: fila.telefono,
      acepta_novedades: Boolean(fila.acepta_novedades_en),
    };
  };
  cliente.get('/mi/perfil', async (req, res) => ok(res, await verPerfil(req.user.id)));
  cliente.put('/mi/perfil', validar({ body: perfil }), async (req, res) => {
    await clientes().actualizarPerfil({ ...req.datos.body, usuario_id: req.user.id });
    ok(res, await verPerfil(req.user.id));
  });

  // Fuera de `registroLocal`: las cuentas de administración también tienen contraseña.
  // El límite es por usuario, así una sesión robada no suma intentos cambiando de IP.
  cliente.post(
    '/mi/password',
    ctx.limite('cambioPassword', { clave: (req) => req.user.id }),
    validar({ body: { password_actual: { ...password, min: 1 }, password } }),
    async (req, res) => {
      const token = req.get('authorization').replace(/^Bearer\s+/i, '').trim();
      await clientes().cambiarPassword({ ...req.datos.body, usuario_id: req.user.id, token });
      ok(res, { mensaje: 'Contraseña actualizada' });
    },
  );

  abm(cliente, '/mi/domicilios', domicilio, prepararDomicilio, () => clientes().domicilios);
  abm(cliente, '/mi/facturacion', facturacion, prepararPerfil, () => clientes().perfilesFacturacion);

  cliente.post('/mi/baja', validar({ body: { confirmar: { tipo: 'booleano', requerido: true } } }), async (req, res) => {
    if (!req.datos.body.confirmar) throw errorValidacion({ confirmar: 'Debe ser verdadero' });
    await clientes().darDeBaja({ usuario_id: req.user.id });
    ok(res, { mensaje: 'Tus datos fueron anonimizados' });
  });

  const listado = () => consultaClientes(ctx.knex);

  admin.get(
    '/clientes',
    'tienda_clientes.ver',
    validar({ query: { q: texto(100), ...reglasPaginacion() } }),
    async (req, res) => {
      const { q, ...pagina } = req.datos.query;
      ok(res, await paginar(filtrarClientes(listado().orderBy('c.id', 'desc'), { q }), pagina));
    },
  );

  const detalle = async (clienteId) => {
    const fila = await listado().select('c.notas_internas', 'c.usuario_id').where('c.id', clienteId).first();
    if (!fila) throw noEncontrado();
    const { usuario_id, ...datos } = fila;
    const domicilios = await clientes().domicilios.listar({ usuario_id });
    const pedidos = await ctx.knex('tienda_pedidos').where({ usuario_id }).orderBy('id', 'desc').limit(20)
      .select('id', 'codigo', 'estado', 'estado_pago', 'total_cent', 'creado_en');
    return { ...datos, domicilios: domicilios.map(publico), pedidos };
  };

  admin.get('/clientes/:id', 'tienda_clientes.ver', validar(id), async (req, res) => ok(res, await detalle(req.datos.params.id)));

  admin.put(
    '/clientes/:id',
    'tienda_clientes.editar',
    validar({
      ...id,
      body: {
        nombre: opcional(100),
        apellido: opcional(100),
        telefono: opcional(40),
        lista_precio_id: { tipo: 'entero', nulo: true, min: 1 },
        notas_internas: opcional(2000),
      },
    }),
    async (req, res) => {
      await ctx.knex.transaction(async (trx) => {
        await clientes().actualizarDesdePanel({ id: req.datos.params.id, datos: req.datos.body }, { trx });
        // Solo los nombres de los campos: la auditoría no guarda datos personales.
        await ctx.servicios.auditoria.desdeReq(req, {
          accion: 'editar', recurso: 'clientes', recurso_id: req.datos.params.id, cambios: { campos: Object.keys(req.datos.body) },
        }, { trx });
      });
      ok(res, await detalle(req.datos.params.id));
    },
  );
}
