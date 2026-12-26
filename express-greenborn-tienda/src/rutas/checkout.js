// Dueño: agente 4A. Cotización y alta del pedido.
import { identidad } from '../compra/comun.js';
import { validar } from '../middlewares/validar.js';
import { ok } from '../respuesta.js';

const texto = (max, extra = {}) => ({ tipo: 'texto', max, ...extra });
const opcional = (max) => texto(max, { nulo: true });
const entero = { tipo: 'entero', min: 1 };

const comprador = {
  tipo: 'objeto',
  requerido: true,
  campos: { email: { tipo: 'email' }, nombre: texto(100, { requerido: true }), apellido: opcional(100), telefono: opcional(40) },
};

const envio = {
  tipo: 'objeto',
  campos: {
    metodo_codigo: texto(60, { requerido: true }),
    codigo_postal: opcional(10),
    destinatario: opcional(150),
    telefono: opcional(40),
    calle: opcional(150),
    numero: opcional(20),
    piso: opcional(20),
    depto: opcional(20),
    localidad: opcional(100),
    provincia: opcional(100),
    referencias: opcional(255),
  },
};

const facturacion = {
  tipo: 'objeto',
  nulo: true,
  campos: {
    tipo_persona: opcional(16),
    razon_social: opcional(200),
    tipo_documento: opcional(8),
    numero_documento: opcional(16),
    condicion_iva: opcional(32),
    domicilio_fiscal: opcional(255),
    codigo_postal: opcional(10),
    localidad: opcional(100),
    provincia: opcional(100),
    email: opcional(191),
  },
};

export function registrarCheckout({ publica }, ctx) {
  const checkout = () => ctx.servicios.checkout;

  publica.post('/checkout/cotizar', ctx.limite('cotizacion'), validar({
    body: {
      medio_pago_codigo: texto(60),
      envio: { tipo: 'objeto', campos: { metodo_codigo: texto(60, { requerido: true }), codigo_postal: opcional(10) } },
    },
  }), async (req, res) => ok(res, await checkout().cotizar({ ...identidad(req), ...req.datos.body })));

  publica.post(
    '/checkout',
    ctx.limite('checkout'),
    // El token del pedido no se persiste con la respuesta: se vuelve a derivar al repetir.
    ctx.idempotencia('checkout', {
      paraGuardar: (body) => {
        delete body.data.token;
        return body;
      },
      restaurar: (body) => {
        body.data.token = ctx.tokens.derivarPedido(body.data.pedido.codigo);
        return body;
      },
    }),
    validar({
      body: {
        comprador,
        medio_pago_codigo: texto(60, { requerido: true }),
        total_esperado_cent: { tipo: 'entero', requerido: true, min: 0 },
        envio,
        domicilio_id: entero,
        facturacion,
        perfil_facturacion_id: entero,
        notas: opcional(1000),
      },
    }),
    async (req, res) => {
      ok(res, await checkout().confirmar({ ...req.datos.body, ...identidad(req), clave_idempotencia: req.idempotencia.clave }), 201);
    },
  );
}
