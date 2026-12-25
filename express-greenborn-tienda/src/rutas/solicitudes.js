/** Textos legales y solicitudes: públicas y del panel (3.23). */
import { ok } from '../respuesta.js';
import { validar, validarDatos } from '../middlewares/validar.js';
import { reglasPaginacion } from '../util/comun.js';
import { DERECHOS, ESTADOS_SOLICITUD, TIPOS_SOLICITUD, normalizarEmail } from '../servicios/solicitudes.js';

const codigo = { codigo: { tipo: 'texto', requerido: true, max: 24 } };
const email = { tipo: 'email', requerido: true };
/** Sin mayúsculas ni sufijo `+etiqueta`: un mismo titular cuenta una sola vez. */
const claveEmail = (req) => normalizarEmail(req.datos.body.email).replace(/\+[^@]*@/, '@');

export function registrarSolicitudes({ publica, admin }, ctx) {
  const solicitudes = () => ctx.servicios.solicitudes;

  publica.get('/legal', async (req, res) => ok(res, await ctx.servicios.legal.listar()));
  publica.get('/legal/:documento', validar({ params: { documento: { tipo: 'texto', requerido: true, max: 40 } } }), async (req, res) => {
    ok(res, await ctx.servicios.legal.documento(req.datos.params));
  });

  publica.post(
    '/solicitudes',
    ctx.limite('solicitud'),
    validar({
      body: {
        tipo: { tipo: 'opcion', valores: DERECHOS, requerido: true },
        pedido_codigo: { tipo: 'texto', nulo: true, max: 24 },
        nombre: { tipo: 'texto', requerido: true, max: 150 },
        email,
        mensaje: { tipo: 'texto', nulo: true, max: 2000 },
      },
    }),
    ctx.limite('solicitud', { clave: claveEmail }),
    async (req, res) => ok(res, await solicitudes().crear(req.datos.body), 201),
  );
  // El email va en una cabecera para que no quede en las URL de los registros.
  publica.get('/solicitudes/:codigo', ctx.limite('consultaSolicitud'), validar({ params: codigo }), async (req, res) => {
    const cabecera = validarDatos({ 'X-Solicitud-Email': email }, { 'X-Solicitud-Email': req.get('X-Solicitud-Email') });
    res.set('Cache-Control', 'no-store');
    ok(res, await solicitudes().seguimiento({ ...req.datos.params, email: cabecera['X-Solicitud-Email'] }));
  });
  publica.post(
    '/solicitudes/:codigo/verificar',
    ctx.limite('consultaSolicitud'),
    validar({ params: codigo, body: { email, codigo_verificacion: { tipo: 'texto', requerido: true, patron: /^\d{6}$/ } } }),
    async (req, res) => ok(res, await solicitudes().verificar({ ...req.datos.body, ...req.datos.params })),
  );
  publica.post(
    '/solicitudes/:codigo/reenviar',
    ctx.limite('solicitud'),
    validar({ params: codigo, body: { email } }),
    ctx.limite('solicitud', { clave: claveEmail }),
    async (req, res) => ok(res, await solicitudes().reenviarCodigo({ ...req.datos.body, ...req.datos.params })),
  );

  const id = { id: { tipo: 'entero', requerido: true, min: 1 } };
  admin.get(
    '/solicitudes',
    'tienda_solicitudes.listar',
    validar({
      query: {
        estado: { tipo: 'opcion', valores: ESTADOS_SOLICITUD },
        tipo: { tipo: 'opcion', valores: TIPOS_SOLICITUD },
        derecho: { tipo: 'opcion', valores: DERECHOS },
        ...reglasPaginacion(),
      },
    }),
    async (req, res) => ok(res, await solicitudes().listar(req.datos.query)),
  );
  admin.get('/solicitudes/:id', 'tienda_solicitudes.ver', validar({ params: id }), async (req, res) => {
    ok(res, await solicitudes().detalle(req.datos.params));
  });
  admin.put(
    '/solicitudes/:id',
    'tienda_solicitudes.editar',
    validar({
      params: id,
      body: {
        estado: { tipo: 'opcion', valores: ESTADOS_SOLICITUD, requerido: true },
        respuesta_resumen: { tipo: 'texto', nulo: true, max: 1000 },
        verificada_manualmente: { tipo: 'booleano' },
      },
    }),
    async (req, res) => {
      ok(res, await solicitudes().cambiarEstado({ ...req.datos.body, ...req.datos.params, usuario_id: req.user.id, ip: req.ip }));
    },
  );
}
