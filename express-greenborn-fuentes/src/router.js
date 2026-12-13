import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import express from 'express';
import multer from 'multer';
import { createCrudRouter } from '@greenborn/express-greenborn-crud';
import { ErrorFuentes } from './errores.js';
import { extraerFuentes } from './zip.js';

const MIME = { ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff' };

const CAMPOS = [
  { field: 'nombre', headerName: 'Nombre', type: 'text', required: true, maxLength: 200, sortable: true, filterable: true, searchable: true },
  { field: 'autor', headerName: 'Autor', type: 'text', maxLength: 200, sortable: true, filterable: true, searchable: true },
  { field: 'licencia', headerName: 'Licencia', type: 'text', maxLength: 255, filterable: true },
  { field: 'categoria', headerName: 'Categoría', type: 'text', maxLength: 150, sortable: true, filterable: true },
  { field: 'etiquetas', headerName: 'Etiquetas', type: 'text', maxLength: 500, filterable: true, searchable: true },
  { field: 'activa', headerName: 'Activa', type: 'boolean', filterable: true },
  { field: 'cantidad_variantes', headerName: 'Variantes', type: 'number', sortable: true, writable: false },
  { field: 'vista', headerName: 'Vista previa', type: 'text', writable: false },
  { field: 'origen', headerName: 'Origen', type: 'text', filterable: true, writable: false },
  { field: 'creada_en', headerName: 'Creada', type: 'date', sortable: true, writable: false },
];

/**
 * Listado y edición salen de `createCrudRouter`. Alta, detalle y borrado tienen ruta propia porque
 * además manejan archivos: se registran antes y por eso tienen prioridad sobre las genéricas.
 */
export function crearRouter({ knex, sso, recurso, tablas, catalogo, importaciones, limites, activityLog, logger }) {
  // Primero el CRUD: valida knex, sso y recurso.
  const crud = createCrudRouter({
    knex, sso, recurso, tabla: tablas.fuentes, campos: CAMPOS, activityLog, logger,
    hooks: { antesEditar: (_req, datos) => ({ ...datos, actualizada_en: knex.fn.now() }) },
  });
  const router = express.Router();
  const permiso = (accion) => sso.requirePermission(`${recurso}.${accion}`);

  function responderError(res, error) {
    if (error instanceof multer.MulterError) {
      logger.warn(`[fuentes] Subida rechazada: ${error.code}`);
      const http = error.code === 'LIMIT_UNEXPECTED_FILE' ? 400 : 413;
      const message = http === 413 ? 'La subida supera el tamaño o la cantidad de archivos permitidos' : 'Campo de archivo inesperado';
      return res.status(http).json({ status: false, message, codigo: error.code });
    }
    if (error instanceof ErrorFuentes) {
      return res.status(error.http).json({ status: false, message: error.message, codigo: error.codigo });
    }
    logger.error('[fuentes] Error inesperado:', error);
    return res.status(500).json({ status: false, message: 'Error interno', codigo: 'ERROR_INTERNO' });
  }
  const ruta = (manejador) => async (req, res) => {
    try {
      await manejador(req, res);
    } catch (error) {
      responderError(res, error);
    }
  };
  const subida = (middleware) => (req, res, next) =>
    middleware(req, res, (error) => (error ? responderError(res, error) : next()));

  const registrar = async (req, accion, id) => {
    if (!activityLog) return;
    try {
      await activityLog(req, { accion, recurso, id });
    } catch (error) {
      // La operación ya se hizo: un fallo del registro no la invalida.
      logger.error(`[fuentes] activityLog falló: ${error.message}`);
    }
  };

  // Equivale a `/:id(\d+)`, sintaxis que Express 5 ya no admite.
  const numericos = (req, _res, next) => {
    const { id, varianteId = '0' } = req.params;
    return /^\d+$/.test(id) && /^\d+$/.test(varianteId) ? next() : next('route');
  };

  const usuario = (req) => String(req.user.id); // requirePermission ya garantizó req.user

  const subirFuentes = subida(multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: limites.archivo, files: limites.archivosPorSubida },
  }).array('archivos'));

  /** Analiza lo subido: archivos sueltos y ZIP con fuentes adentro. */
  async function analizarSubida(req) {
    if (!req.files?.length) throw new ErrorFuentes('ARCHIVO_REQUERIDO', 'Falta el campo "archivos" (multipart/form-data)');
    const archivos = [];
    for (const f of req.files) {
      // multer entrega el nombre en latin1; los navegadores lo envían en UTF-8.
      const nombre = Buffer.from(f.originalname, 'latin1').toString('utf8');
      if (/\.zip$/i.test(nombre)) {
        archivos.push(...await extraerFuentes(f.buffer, { maxArchivo: limites.archivo, maxVariantes: limites.variantes }));
      } else {
        archivos.push({ nombre, buffer: f.buffer });
      }
    }
    return catalogo.analizar(archivos);
  }

  function enviarArchivo(res, archivo, { tipo, etag }) {
    res.set({
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      ETag: `"${etag}"`,
    });
    if (tipo) res.type(tipo);
    res.sendFile(archivo, { cacheControl: false, dotfiles: 'allow' }, (error) => {
      if (!error) return;
      logger.warn(`[fuentes] Envío incompleto de ${archivo}: ${error.message}`);
      if (!res.headersSent) responderError(res, new ErrorFuentes('ARCHIVO_NO_DISPONIBLE', 'El archivo no está disponible', 404));
    });
  }

  // --- Lectura ---------------------------------------------------------------------------------

  router.get('/categorias', permiso('listar'), ruta(async (_req, res) => {
    res.json({ status: true, data: await catalogo.categorias() });
  }));

  // ?fuentes=1,2,3 (página del listado) o ?familia=A&familia=B (documento que las usa)
  router.get('/variantes', permiso('listar'), ruta(async (req, res) => {
    const { fuentes } = req.query;
    if (typeof fuentes === 'string' && /^\d+(,\d+){0,499}$/.test(fuentes)) {
      return res.json({ status: true, data: await catalogo.variantesDe(fuentes.split(',').map(Number)) });
    }
    // Sin req.query: qs convierte las listas largas de claves repetidas en objetos.
    const familias = new URL(req.originalUrl, 'http://localhost').searchParams.getAll('familia');
    if (familias.length > 0 && familias.length <= 100) {
      return res.json({ status: true, data: await catalogo.variantesDeFamilias(familias) });
    }
    throw new ErrorFuentes('PARAMETRO_INVALIDO', 'Se requiere "fuentes" (ids separados por coma) o "familia"');
  }));

  router.get('/variantes/:id/archivo', numericos, permiso('ver'), ruta(async (req, res) => {
    const { ruta: archivo, variante } = await catalogo.rutaVariante(req.params.id);
    enviarArchivo(res, archivo, { tipo: MIME[variante.formato], etag: variante.hash });
  }));

  router.get('/:id/vista', numericos, permiso('listar'), ruta(async (req, res) => {
    const archivo = await catalogo.rutaVista(req.params.id);
    enviarArchivo(res, archivo, { etag: archivo.split('/').pop() });
  }));

  router.get('/:id', numericos, permiso('ver'), ruta(async (req, res) => {
    res.json({ status: true, data: await catalogo.obtener(req.params.id) });
  }));

  // --- Importación del exportable de DaFont ----------------------------------------------------

  const subirExportable = subida(multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => importaciones.preparar().then(() => cb(null, importaciones.temporales), cb),
      filename: (_req, _file, cb) => cb(null, `${randomUUID()}.zip`),
    }),
    limits: { fileSize: limites.exportable, files: 1 },
  }).single('archivo'));

  router.post('/importaciones', permiso('crear'), subirExportable, ruta(async (req, res) => {
    if (!req.file) throw new ErrorFuentes('ARCHIVO_REQUERIDO', 'Falta el campo "archivo" (multipart/form-data)');
    try {
      res.status(201).json({ status: true, data: await importaciones.analizar(req.file.path, usuario(req)) });
    } catch (error) {
      await rm(req.file.path, { force: true });
      throw error;
    }
  }));

  // Reemplazar modifica fuentes existentes: además de `crear` exige `editar`.
  const permisoReemplazar = (req, res, next) =>
    (req.body?.existentes === 'reemplazar' ? permiso('editar')(req, res, next) : next());

  router.post('/importaciones/:id/confirmar', permiso('crear'), express.json(), permisoReemplazar, ruta(async (req, res) => {
    const data = importaciones.confirmar(req.params.id, usuario(req), req.body ?? {}, req);
    res.status(202).json({ status: true, data });
  }));

  router.get('/importaciones/:id', permiso('crear'), ruta(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ status: true, data: importaciones.consultar(req.params.id, usuario(req)) });
  }));

  router.delete('/importaciones/:id', permiso('crear'), ruta(async (req, res) => {
    res.json({ status: true, data: await importaciones.cancelar(req.params.id, usuario(req)) });
  }));

  // --- Escritura -------------------------------------------------------------------------------

  router.post('/', permiso('crear'), subirFuentes, ruta(async (req, res) => {
    const { variantes, errores } = await analizarSubida(req);
    const { nombre, autor, licencia, categoria, etiquetas } = req.body;
    const id = await catalogo.crear({ nombre, autor, licencia, categoria, etiquetas }, variantes, null);
    await registrar(req, 'crear', id);
    res.status(201).json({ status: true, data: await catalogo.obtener(id), errores });
  }));

  router.post('/:id/variantes', numericos, permiso('editar'), subirFuentes, ruta(async (req, res) => {
    const { variantes, errores } = await analizarSubida(req);
    await catalogo.agregarVariantes(Number(req.params.id), variantes);
    await registrar(req, 'editar', Number(req.params.id));
    res.status(201).json({ status: true, data: await catalogo.obtener(req.params.id), errores });
  }));

  router.delete('/:id/variantes/:varianteId', numericos, permiso('editar'), ruta(async (req, res) => {
    await catalogo.quitarVariante(req.params.id, req.params.varianteId);
    await registrar(req, 'editar', Number(req.params.id));
    res.json({ status: true, data: await catalogo.obtener(req.params.id) });
  }));

  router.delete('/:id', numericos, permiso('eliminar'), ruta(async (req, res) => {
    const { id } = await catalogo.eliminar(req.params.id);
    await registrar(req, 'eliminar', id);
    res.json({ status: true, data: { id } });
  }));

  router.use(express.json(), crud); // GET /list y PUT /:id
  return router;
}
