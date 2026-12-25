/** Estado y regeneración del HTML estático desde el panel. */
import { ErrorTienda } from '../errores.js';
import { ok } from '../respuesta.js';

export function registrarEstatico({ admin }, ctx) {
  admin.get('/estatico', 'tienda_configuracion.ver', async (req, res) => {
    if (!ctx.estatico) return ok(res, { disponible: false });
    return ok(res, { disponible: true, ...await ctx.estatico.estado() });
  });

  admin.post('/estatico/regenerar', 'tienda_configuracion.editar', async (req, res) => {
    if (!ctx.estatico) throw new ErrorTienda('ESTATICO_NO_DISPONIBLE', 'La tienda no genera HTML estático', { http: 501 });
    // No se espera: la pasada nunca rechaza y su resultado se consulta con el GET.
    ctx.estatico.regenerar();
    ok(res, { encolado: true }, 202);
  });
}
