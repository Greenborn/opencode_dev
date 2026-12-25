// Dueño: agente 3D. Configuración pública y claves editables.
import { errorValidacion } from '../errores.js';
import { ok } from '../respuesta.js';
import { validar } from '../middlewares/validar.js';
import { cuerpoImagen, guardarImagen, leerRecorte, reglasRecorte } from '../imagenes/subida.js';

export function registrarConfiguracion({ publica, admin }, ctx) {
  publica.get('/config', async (req, res) => ok(res, await ctx.servicios.configuracion.publica()));

  admin.get('/configuracion', 'tienda_configuracion.ver', async (req, res) => {
    ok(res, { claves: await ctx.servicios.configuracion.listar() });
  });

  admin.get('/configuracion/pwa', 'tienda_configuracion.ver', async (req, res) => {
    const { disponible, encendida, activa, motivo, mensaje, push } = await ctx.servicios.pwa.estado();
    ok(res, { disponible, encendida, activa, motivo, mensaje, push });
  });

  // Solo sube el archivo: la clave (marca.logoImagenId o pwa.iconoImagenId) se guarda con el PUT.
  admin.post('/configuracion/imagen', 'tienda_configuracion.editar', cuerpoImagen('8mb'),
    validar({ query: reglasRecorte }), async (req, res) => {
      const imagen = await guardarImagen(ctx, req.body, { recorte: leerRecorte(req.datos.query) });
      ok(res, { imagen_id: imagen.id }, 201);
    });

  // `valor` es de tipo libre: lo valida la regla de cada clave editable.
  admin.put('/configuracion/:clave', 'tienda_configuracion.editar', async (req, res) => {
    const cuerpo = req.body;
    if (cuerpo === undefined || cuerpo === null || Object.keys(cuerpo).join() !== 'valor') {
      throw errorValidacion({ valor: 'El cuerpo debe ser { valor }' });
    }
    ok(res, await ctx.servicios.configuracion.guardar({ clave: req.params.clave, valor: cuerpo.valor, usuario_id: req.user.id }));
  });
}
