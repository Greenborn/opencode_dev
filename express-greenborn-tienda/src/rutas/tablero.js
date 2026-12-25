// Dueño: agente 4A.
import { ok } from '../respuesta.js';

export function registrarTablero({ admin }, ctx) {
  admin.get('/tablero', 'tienda_tablero.ver', async (req, res) => ok(res, await ctx.servicios.tablero.resumen()));
}
