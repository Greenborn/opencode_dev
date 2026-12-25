// Dueño: agente 3D. Páginas y banners.
import { ok } from '../respuesta.js';
import { validar } from '../middlewares/validar.js';
import { registrarBanners, registrarPaginas } from '../contenidos/admin.js';

export function registrarContenidos({ publica, admin }, ctx) {
  const contenidos = () => ctx.servicios.contenidos;

  if (ctx.config.modulos.paginas) {
    publica.get('/paginas', async (req, res) => ok(res, await contenidos().listarPaginas()));
    publica.get('/paginas/:slug', validar({ params: { slug: { tipo: 'texto', requerido: true, max: 160 } } }), async (req, res) => {
      ok(res, await contenidos().obtenerPagina(req.datos.params));
    });
    registrarPaginas(admin, ctx);
  }
  if (ctx.config.modulos.banners) {
    publica.get('/banners', async (req, res) => ok(res, await contenidos().listarBanners()));
    registrarBanners(admin, ctx);
  }
}
