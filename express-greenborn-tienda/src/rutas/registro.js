import { createCrudRouter } from '@greenborn/express-greenborn-crud';
import { PERMISOS } from '../permisos.js';
import { envolver } from '../middlewares/errores.js';

const METODOS = ['get', 'post', 'put', 'patch', 'delete'];
const permisosValidos = new Set(PERMISOS);

/**
 * Registrador de rutas por dominio. Garantiza la autenticación de cada grupo y
 * que toda ruta de administración declare un permiso existente.
 * `lista` guarda `{ grupo, metodo, ruta, permiso }` de todo lo montado.
 */
export function crearRegistro(ctx, router) {
  const lista = [];
  const exigirPermiso = (permiso) => {
    if (!permisosValidos.has(permiso)) throw new Error(`[tienda] permiso no declarado en permisos.js: ${permiso}`);
  };
  const grupo = (nombre, auth) => Object.fromEntries(METODOS.map((metodo) => [metodo, (ruta, ...handlers) => {
    lista.push({ grupo: nombre, metodo, ruta, permiso: null });
    router[metodo](ruta, auth, ...handlers.map(envolver));
  }]));

  const admin = Object.fromEntries(METODOS.map((metodo) => [metodo, (ruta, permiso, ...handlers) => {
    exigirPermiso(permiso);
    lista.push({ grupo: 'admin', metodo, ruta: `/admin${ruta}`, permiso });
    router[metodo](`/admin${ruta}`, ctx.auth.requerido, ctx.sso.requirePermission(permiso), ...handlers.map(envolver));
  }]));

  /** Monta un ABM de express-greenborn-crud en `/admin<ruta>` (GET /list, GET /:id, POST, PUT, DELETE). */
  admin.crud = (ruta, opciones) => {
    const acciones = [['get', '/list', 'listar'], ['get', '/:id', 'ver']];
    if (!opciones.soloLectura) acciones.push(['post', '', 'crear'], ['put', '/:id', 'editar'], ['delete', '/:id', 'eliminar']);
    for (const [metodo, sufijo, accion] of acciones) {
      const permiso = `${opciones.recurso}.${accion}`;
      exigirPermiso(permiso);
      lista.push({ grupo: 'admin', metodo, ruta: `/admin${ruta}${sufijo}`, permiso });
    }
    const crud = createCrudRouter({ knex: ctx.knex, sso: ctx.sso, logger: ctx.logger, ...opciones });
    router.use(`/admin${ruta}`, ctx.auth.requerido, crud);
  };

  return {
    publica: grupo('publica', ctx.auth.opcional),
    cliente: grupo('cliente', ctx.auth.requerido),
    admin,
    lista,
  };
}
