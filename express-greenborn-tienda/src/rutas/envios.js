// Dueño: agente 3D. Cotizador público y panel de envíos y medios de pago.
import { ok } from '../respuesta.js';
import { validar } from '../middlewares/validar.js';
import { registrarMediosPago, registrarMetodos, registrarZonas } from '../envios/admin.js';

const id = { tipo: 'entero', requerido: true, min: 1 };

export function registrarEnvios({ publica, admin }, ctx) {
  publica.post(
    '/envios/cotizar',
    ctx.limite('cotizacionEnvio'),
    validar({
      body: {
        codigo_postal: { tipo: 'texto', requerido: true, max: 10 },
        items: { tipo: 'lista', porDefecto: [], max: 500, elemento: { tipo: 'objeto', campos: { variante_id: id, cantidad: { ...id, max: 100000 } } } },
      },
    }),
    async (req, res) => {
      const { codigo_postal, items } = req.datos.body;
      let subtotal_cent = 0;
      let peso_g = 0;
      if (items.length > 0) {
        // Los importes salen del servidor: el envío gratis se compara con los productos ya descontados.
        const usuario_id = req.user ? req.user.id : undefined;
        const { lineas } = await ctx.servicios.precios.cotizar({ items, usuario_id, estricto: false });
        subtotal_cent = lineas.reduce((total, l) => total + l.total_cent, 0);
        const variantes = await ctx.servicios.catalogo.obtenerVariantes({ ids: lineas.map((l) => l.variante_id) });
        for (const linea of lineas) {
          const variante = variantes.find((v) => v.variante_id === linea.variante_id);
          // Sin peso cargado, el producto no suma para el máximo de la zona.
          if (variante && variante.peso_g !== null) peso_g += variante.peso_g * linea.cantidad;
        }
      }
      ok(res, await ctx.servicios.envios.cotizar({ codigo_postal, subtotal_cent, peso_g }));
    },
  );

  registrarZonas(admin, ctx);
  registrarMetodos(admin, ctx);
  registrarMediosPago(admin, ctx);
}
