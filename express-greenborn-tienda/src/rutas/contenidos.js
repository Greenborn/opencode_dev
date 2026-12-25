// Dueño: agente 3D. Páginas, banners y solicitudes.
import { ok } from '../respuesta.js';
import { validar } from '../middlewares/validar.js';
import { TIPOS_SOLICITUD } from '../servicios/contenidos.js';
import { registrarBanners, registrarPaginas, registrarSolicitudes } from '../contenidos/admin.js';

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

  publica.post(
    '/solicitudes',
    ctx.limite('solicitud'),
    validar({
      body: {
        tipo: { tipo: 'opcion', valores: TIPOS_SOLICITUD, requerido: true },
        pedido_codigo: { tipo: 'texto', nulo: true, max: 24 },
        nombre: { tipo: 'texto', requerido: true, max: 150 },
        email: { tipo: 'email', requerido: true },
        mensaje: { tipo: 'texto', nulo: true, max: 2000 },
      },
    }),
    async (req, res) => ok(res, await contenidos().crearSolicitud(req.datos.body), 201),
  );
  registrarSolicitudes(admin, ctx);
}
