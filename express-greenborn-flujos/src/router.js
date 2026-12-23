// Router Express del motor. Cada ruta exige su permiso `<recurso>.<accion>` vía requirePermission inyectado.
import express from 'express';
import { ErrorFlujos } from './errores.js';

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

function idValido(valor) {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function exigirId(valor, mensaje) {
  const id = idValido(valor);
  if (id === null) throw new ErrorFlujos(400, mensaje);
  return id;
}

function usuarioDe(req) {
  return req.user?.id ?? null;
}

function cuerpoDeFlujo(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ErrorFlujos(400, 'El cuerpo debe ser un objeto');
  }
  return body;
}

/**
 * @param {object} p
 * @param {object} p.servicio de crearServicio
 * @param {Function} p.requirePermission middleware factory del SSO
 * @param {string} p.recurso prefijo de permisos
 * @param {object} p.logger
 */
export function crearRouter({ servicio, requirePermission, recurso, logger, agentes }) {
  const router = express.Router();
  const permiso = (accion) => requirePermission(`${recurso}.${accion}`);

  // Rutas fijas de ejecuciones antes de /:id para que no las capture el parámetro.
  router.get('/ejecuciones/en-curso', permiso('ver'), asyncHandler(async (req, res) => {
    res.json({ status: true, data: servicio.enCurso() });
  }));

  router.get('/ejecuciones', permiso('historial'), asyncHandler(async (req, res) => {
    const flujoId = req.query.flujo_id === undefined ? undefined : exigirId(req.query.flujo_id, 'flujo_id inválido');
    const resultado = await servicio.listarEjecuciones({
      flujoId, estado: req.query.estado, page: req.query.page, pageSize: req.query.pageSize,
    });
    res.json({ status: true, ...resultado });
  }));

  router.get('/ejecuciones/:ejecucionId', permiso('historial'), asyncHandler(async (req, res) => {
    const id = exigirId(req.params.ejecucionId, 'id de ejecución inválido');
    res.json({ status: true, data: await servicio.obtenerEjecucion(id) });
  }));

  router.post('/ejecuciones/:ejecucionId/cancelar', permiso('ejecutar'), asyncHandler(async (req, res) => {
    const id = exigirId(req.params.ejecucionId, 'id de ejecución inválido');
    res.json({ status: true, data: servicio.cancelarEjecucion(id) });
  }));

  router.get('/', permiso('listar'), asyncHandler(async (req, res) => {
    const resultado = await servicio.listarFlujos({
      page: req.query.page,
      pageSize: req.query.pageSize,
      search: req.query.search,
      sortField: req.query.sortField,
      sortOrder: req.query.sortOrder,
    });
    res.json({ status: true, ...resultado });
  }));

  router.post('/', permiso('crear'), asyncHandler(async (req, res) => {
    res.status(201).json({ status: true, data: await servicio.crearFlujo(cuerpoDeFlujo(req.body)) });
  }));

  router.get('/:id', permiso('ver'), asyncHandler(async (req, res) => {
    res.json({ status: true, data: await servicio.obtenerFlujo(exigirId(req.params.id, 'id inválido')) });
  }));

  router.put('/:id', permiso('editar'), asyncHandler(async (req, res) => {
    const id = exigirId(req.params.id, 'id inválido');
    res.json({ status: true, data: await servicio.editarFlujo(id, cuerpoDeFlujo(req.body)) });
  }));

  router.delete('/:id', permiso('eliminar'), asyncHandler(async (req, res) => {
    await servicio.eliminarFlujo(exigirId(req.params.id, 'id inválido'));
    res.json({ status: true });
  }));

  router.patch('/:id/activo', permiso('activar'), asyncHandler(async (req, res) => {
    const id = exigirId(req.params.id, 'id inválido');
    res.json({ status: true, data: await servicio.cambiarActivo(id, req.body?.activo) });
  }));

  router.post('/:id/ejecuciones', permiso('ejecutar'), asyncHandler(async (req, res) => {
    const id = exigirId(req.params.id, 'id inválido');
    const ejecucionId = await servicio.lanzarEjecucion(id, usuarioDe(req));
    res.status(201).json({ status: true, ejecucion_id: ejecucionId });
  }));

  // Disparo desde un nodo de tipo disparo: ejecuta ese nodo y lo que sigue por sus conexiones.
  router.post('/:id/nodos/:nodoId/disparar', permiso('ejecutar'), asyncHandler(async (req, res) => {
    const id = exigirId(req.params.id, 'id inválido');
    const ejecucionId = await servicio.lanzarEjecucion(id, usuarioDe(req), { nodoId: req.params.nodoId });
    res.status(201).json({ status: true, ejecucion_id: ejecucionId });
  }));

  // Modelos disponibles para los nodos de agente (los informa la propia CLI).
  router.get('/agentes/:proveedor/modelos', permiso('ver'), asyncHandler(async (req, res) => {
    res.json({ status: true, data: await agentes.listarModelos(req.params.proveedor) });
  }));

  router.get('/:id/ejecuciones', permiso('historial'), asyncHandler(async (req, res) => {
    const id = exigirId(req.params.id, 'id inválido');
    const resultado = await servicio.listarEjecuciones({
      flujoId: id, estado: req.query.estado, page: req.query.page, pageSize: req.query.pageSize,
    });
    res.json({ status: true, ...resultado });
  }));

  router.use((err, req, res, next) => {
    if (err instanceof ErrorFlujos) {
      const cuerpo = { status: false, message: err.message };
      if (err.errores) cuerpo.errors = err.errores;
      res.status(err.status).json(cuerpo);
      return;
    }
    if (err && err.type === 'entity.parse.failed') {
      res.status(400).json({ status: false, message: 'El cuerpo no es JSON válido' });
      return;
    }
    logger.error('[flujos] Error en router', err);
    if (res.headersSent) {
      next(err);
      return;
    }
    res.status(500).json({ status: false, message: 'Error interno del servidor' });
  });

  return router;
}
