// Dueño: agente 4A. Carrito de invitado (X-Carrito-Token) y de usuario.
import { identidad } from '../compra/comun.js';
import { validar } from '../middlewares/validar.js';
import { ok } from '../respuesta.js';

const id = { id: { tipo: 'entero', requerido: true, min: 1 } };
const cantidad = { tipo: 'entero', requerido: true, min: 1, max: 100000 };

export function registrarCarrito({ publica, cliente }, ctx) {
  const carrito = () => ctx.servicios.carrito;

  publica.post('/carrito', ctx.limite('carrito'), async (req, res) => ok(res, await carrito().crear({ usuario_id: identidad(req).usuario_id }), 201));
  publica.get('/carrito', validar({ query: { medio_pago_codigo: { tipo: 'texto', max: 60 } } }), async (req, res) => {
    ok(res, await carrito().obtener({ ...identidad(req), ...req.datos.query }));
  });
  publica.post('/carrito/items', validar({ body: { variante_id: { tipo: 'entero', requerido: true, min: 1 }, cantidad } }), async (req, res) => {
    ok(res, await carrito().agregarItem({ ...identidad(req), ...req.datos.body }));
  });
  publica.put('/carrito/items/:id', validar({ params: id, body: { cantidad } }), async (req, res) => {
    ok(res, await carrito().cambiarItem({ ...identidad(req), ...req.datos.params, ...req.datos.body }));
  });
  publica.delete('/carrito/items/:id', validar({ params: id }), async (req, res) => {
    ok(res, await carrito().quitarItem({ ...identidad(req), ...req.datos.params }));
  });
  if (ctx.config.modulos.cupones) {
    publica.put('/carrito/cupon', ctx.limite('cupon'), validar({ body: { codigo: { tipo: 'texto', requerido: true, max: 40 } } }), async (req, res) => {
      ok(res, await carrito().ponerCupon({ ...identidad(req), ...req.datos.body }));
    });
    publica.delete('/carrito/cupon', async (req, res) => ok(res, await carrito().quitarCupon(identidad(req))));
  }
  cliente.post('/mi/carrito/fusionar', async (req, res) => ok(res, await carrito().fusionar(identidad(req))));
}
