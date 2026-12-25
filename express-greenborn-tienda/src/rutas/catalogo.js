// Dueño: agente 3A. Registrar acá las rutas del dominio (ver CONTRATO.md, "Rutas").
import express from 'express';
import { ErrorCrud } from '@greenborn/express-greenborn-crud';
import { ok } from '../respuesta.js';
import { validar } from '../middlewares/validar.js';
import { reglasPaginacion, sellar, slugificar } from '../util/comun.js';
import { crearAdminCatalogo } from '../catalogo/admin.js';
import { armarArbol, conAncestras, mapaPadres, slugLibre } from '../catalogo/comun.js';
import { cuerpoImagen, leerRecorte, reglasRecorte } from '../imagenes/subida.js';

const id = { tipo: 'entero', requerido: true, min: 1 };
const referencia = { tipo: 'entero', min: 1, nulo: true };
const ids = { tipo: 'lista', elemento: { tipo: 'entero', requerido: true, min: 1 }, max: 100 };
const medida = { tipo: 'entero', min: 0, nulo: true };
const impuesto = { tipo: 'entero', min: 0, max: 10000 };

const camposVariante = {
  sku: { tipo: 'texto', max: 80, min: 1 },
  codigo_barras: { tipo: 'texto', max: 80, nulo: true },
  activa: { tipo: 'booleano' },
  stock_minimo: { tipo: 'entero', min: 0 },
  peso_g: medida,
  valor_ids: ids,
};
const variante = { ...camposVariante, sku: { ...camposVariante.sku, requerido: true } };

const camposProducto = {
  nombre: { tipo: 'texto', max: 200, min: 1 },
  slug: { tipo: 'texto', max: 150 },
  descripcion_md: { tipo: 'texto', max: 20000, nulo: true },
  marca_id: referencia,
  categoria_principal_id: referencia,
  categoria_ids: ids,
  atributo_ids: { ...ids, max: 5 },
  estado: { tipo: 'opcion', valores: ['borrador', 'publicado', 'archivado'] },
  modo_venta: { tipo: 'opcion', valores: ['online', 'consulta'] },
  destacado: { tipo: 'booleano' },
  controla_stock: { tipo: 'booleano' },
  permite_sin_stock: { tipo: 'booleano' },
  cantidad_minima: { tipo: 'entero', min: 1 },
  cantidad_maxima: { tipo: 'entero', min: 1, nulo: true },
  multiplo: { tipo: 'entero', min: 1 },
  iva_bp: impuesto,
  otros_impuestos_bp: impuesto,
  peso_g: medida,
  alto_mm: medida,
  ancho_mm: medida,
  largo_mm: medida,
  seo_titulo: { tipo: 'texto', max: 200, nulo: true },
  seo_descripcion: { tipo: 'texto', max: 320, nulo: true },
};

const conId = { params: { id } };

export function registrarCatalogo({ publica, admin }, ctx) {
  const catalogo = ctx.servicios.catalogo;
  const adm = crearAdminCatalogo(ctx);
  const usuario = (req) => (req.user ? req.user.id : null);

  async function registrar(req, accion, recurso, recurso_id, cambios, evento = {}) {
    // El aviso va primero: la escritura ya está confirmada aunque la auditoría falle.
    await ctx.eventos.emitir('catalogo.cambiado', evento);
    await ctx.servicios.auditoria.desdeReq(req, { accion, recurso, recurso_id, cambios });
  }

  /** `producto.actualizado`: solo nombres de campos, nunca sus valores. No anula la operación. */
  async function avisarProducto(producto_id, campos, variante_id) {
    try {
      const { nombre, estado } = await ctx.knex('tienda_productos').where({ id: producto_id }).first('nombre', 'estado');
      await ctx.eventos.emitir('producto.actualizado', { producto_id, nombre, estado, campos, variante_id });
    } catch (error) {
      ctx.logger.error(`[tienda] no se pudo avisar el cambio del producto ${producto_id}:`, error);
    }
  }

  /* Públicas */
  publica.get('/categorias', async (req, res) => ok(res, armarArbol(await catalogo.publico.categorias())));
  publica.get('/marcas', async (req, res) => ok(res, await catalogo.publico.marcas()));
  publica.get('/atributos', async (req, res) => ok(res, await catalogo.publico.atributos()));
  publica.get('/productos', validar({
    query: {
      q: { tipo: 'texto', max: 100 },
      categoria: { tipo: 'texto', max: 160 },
      marca: { tipo: 'texto', max: 500 },
      atributos: { tipo: 'texto', max: 500 },
      precio_min: { tipo: 'entero', min: 0 },
      precio_max: { tipo: 'entero', min: 0 },
      oferta: { tipo: 'booleano' },
      disponible: { tipo: 'booleano' },
      destacado: { tipo: 'booleano' },
      orden: { tipo: 'opcion', valores: ['relevancia', 'destacados', 'nuevos', 'nombre', 'precio_asc', 'precio_desc'] },
      ...reglasPaginacion(60, 24),
    },
  }), async (req, res) => ok(res, await catalogo.publico.listar(req.datos.query, usuario(req))));
  publica.get('/productos/sugerencias', validar({ query: { q: { tipo: 'texto', requerido: true, max: 100 } } }),
    async (req, res) => ok(res, await catalogo.publico.sugerencias(req.datos.query.q)));
  publica.get('/productos/:slug', async (req, res) => ok(res, await catalogo.publico.ficha(req.params.slug, usuario(req))));

  /* Panel: productos */
  admin.get('/productos', 'tienda_productos.listar', validar({
    query: {
      q: { tipo: 'texto', max: 100 },
      estado: { tipo: 'opcion', valores: camposProducto.estado.valores },
      marca_id: { tipo: 'entero', min: 1 },
      categoria_id: { tipo: 'entero', min: 1 },
      ...reglasPaginacion(),
    },
  }), async (req, res) => ok(res, await adm.listar(req.datos.query)));

  admin.get('/productos/:id', 'tienda_productos.ver', validar(conId),
    async (req, res) => ok(res, await adm.obtener(req.datos.params.id)));

  admin.post('/productos', 'tienda_productos.crear', validar({
    body: {
      ...camposProducto,
      nombre: { ...camposProducto.nombre, requerido: true },
      sku: { tipo: 'texto', max: 80, min: 1 },
      variantes: { tipo: 'lista', max: 200, elemento: { tipo: 'objeto', requerido: true, campos: variante } },
    },
  }), async (req, res) => {
    const nuevo = await adm.crear(req.datos.body);
    await registrar(req, 'crear', 'productos', nuevo, req.datos.body, { producto_id: nuevo });
    const creado = await adm.obtener(nuevo);
    await ctx.eventos.emitir('producto.creado', {
      producto_id: nuevo, nombre: creado.nombre, slug: creado.slug, estado: creado.estado, variantes: creado.variantes.length,
    });
    ok(res, creado, 201);
  });

  admin.put('/productos/:id', 'tienda_productos.editar', validar({ ...conId, body: camposProducto }), async (req, res) => {
    const producto_id = req.datos.params.id;
    await adm.editar(producto_id, req.datos.body);
    await registrar(req, 'editar', 'productos', producto_id, req.datos.body, { producto_id });
    await avisarProducto(producto_id, Object.keys(req.datos.body));
    ok(res, await adm.obtener(producto_id));
  });

  admin.delete('/productos/:id', 'tienda_productos.eliminar', validar(conId), async (req, res) => {
    const { imagen_ids, ...resultado } = await adm.eliminar(req.datos.params.id);
    await registrar(req, 'eliminar', 'productos', resultado.id, resultado, { producto_id: resultado.id });
    await adm.descartarImagenes(imagen_ids);
    ok(res, resultado);
  });

  /* Panel: variantes */
  admin.post('/productos/:id/variantes', 'tienda_productos.editar', validar({ ...conId, body: variante }), async (req, res) => {
    const producto_id = req.datos.params.id;
    const fila = await adm.crearVariante(producto_id, req.datos.body);
    await registrar(req, 'crear', 'variantes', fila.id, req.datos.body, { producto_id });
    await avisarProducto(producto_id, Object.keys(req.datos.body), fila.id);
    ok(res, fila, 201);
  });

  const dosIds = (nombre) => ({ params: { id, [nombre]: id } });

  admin.put('/productos/:id/variantes/:variante', 'tienda_productos.editar',
    validar({ ...dosIds('variante'), body: camposVariante }), async (req, res) => {
      const { id: producto_id, variante: variante_id } = req.datos.params;
      const fila = await adm.editarVariante(producto_id, variante_id, req.datos.body);
      await registrar(req, 'editar', 'variantes', variante_id, req.datos.body, { producto_id });
      await avisarProducto(producto_id, Object.keys(req.datos.body), variante_id);
      ok(res, fila);
    });

  admin.delete('/productos/:id/variantes/:variante', 'tienda_productos.editar', validar(dosIds('variante')), async (req, res) => {
    const { id: producto_id, variante: variante_id } = req.datos.params;
    const resultado = await adm.eliminarVariante(producto_id, variante_id);
    await registrar(req, 'eliminar', 'variantes', variante_id, null, { producto_id });
    await avisarProducto(producto_id, [], variante_id);
    ok(res, resultado);
  });

  /* Panel: imágenes */
  const cuerpoBinario = cuerpoImagen('10mb');

  admin.post('/imagenes', 'tienda_productos.editar', cuerpoBinario, validar({ query: { nombre: { tipo: 'texto', max: 200 }, ...reglasRecorte } }),
    async (req, res) => {
      const imagen = await adm.guardarArchivo(req.body, req.datos.query.nombre, leerRecorte(req.datos.query));
      ok(res, { imagen_id: imagen.id }, 201);
    });

  admin.post('/productos/:id/imagenes', 'tienda_productos.editar', cuerpoBinario, validar({
    ...conId,
    query: {
      nombre: { tipo: 'texto', max: 200 },
      variante_id: { tipo: 'entero', min: 1 },
      alt: { tipo: 'texto', max: 200 },
      orden: { tipo: 'entero', min: 0 },
      ...reglasRecorte,
    },
  }), async (req, res) => {
    const producto_id = req.datos.params.id;
    const { nombre, x, y, ancho, alto, ...datos } = req.datos.query;
    const imagen = await adm.guardarArchivo(req.body, nombre, leerRecorte({ x, y, ancho, alto }));
    let fila;
    try {
      fila = await adm.agregarImagen(producto_id, { ...datos, imagen_id: imagen.id });
    } catch (error) {
      ctx.logger.log(`[tienda] no se pudo asociar la imagen al producto ${producto_id}: ${error.message}`);
      await adm.descartarImagenes([imagen.id]);
      throw error;
    }
    await registrar(req, 'crear', 'imagenes', fila.id, datos, { producto_id });
    ok(res, fila, 201);
  });

  admin.put('/productos/:id/imagenes/:imagen', 'tienda_productos.editar', validar({
    ...dosIds('imagen'),
    body: { variante_id: referencia, alt: { tipo: 'texto', max: 200, nulo: true }, orden: { tipo: 'entero', min: 0 } },
  }), async (req, res) => {
    const { id: producto_id, imagen } = req.datos.params;
    const fila = await adm.editarImagen(producto_id, imagen, req.datos.body);
    await registrar(req, 'editar', 'imagenes', imagen, req.datos.body, { producto_id });
    ok(res, fila);
  });

  admin.delete('/productos/:id/imagenes/:imagen', 'tienda_productos.editar', validar(dosIds('imagen')), async (req, res) => {
    const { id: producto_id, imagen } = req.datos.params;
    const quitada = await adm.quitarImagen(producto_id, imagen);
    await registrar(req, 'eliminar', 'imagenes', imagen, null, { producto_id });
    await adm.descartarImagenes([quitada.imagen_id]);
    ok(res, { id: quitada.id });
  });

  /* Panel: ABM de marcas, categorías y atributos (express-greenborn-crud) */
  const trasCambio = (recurso) => (accion) => async (req, fila) => registrar(req, accion, recurso, fila.id, null);
  const invalido = (campo, mensaje) => new ErrorCrud(400, 'Datos inválidos', { [campo]: mensaje });

  function hooksAbm(tabla, recurso, { columna = 'slug', antes = async () => {}, referencias = [] } = {}) {
    const aviso = trasCambio(recurso);
    async function preparar(datos, registro) {
      await antes(datos, registro);
      const nuevo = registro === null;
      // Sin clave propia: se genera a partir del nombre.
      if (nuevo ? !datos[columna] : Object.hasOwn(datos, columna) && !datos[columna]) {
        const nombre = datos.nombre ? datos.nombre : registro.nombre;
        if (!slugificar(nombre)) throw invalido('nombre', 'Debe tener letras o números');
        datos[columna] = await slugLibre(ctx.knex, tabla, nombre, { columna, excluirId: nuevo ? null : registro.id });
      } else if (datos[columna]) {
        datos[columna] = slugificar(datos[columna]);
        if (!datos[columna]) throw invalido(columna, 'Debe tener letras o números');
      }
      return sellar(ctx, datos, { nuevo });
    }
    return {
      antesCrear: async (req, datos) => preparar(datos, null),
      antesEditar: async (req, datos, registro) => preparar(datos, registro),
      // SQLite informa RESTRICT con un código que el CRUD no traduce: se comprueba antes de borrar.
      antesEliminar: async (req, registro) => {
        for (const [referente, campo] of referencias) {
          if (await ctx.knex(referente).where({ [campo]: registro.id }).first(campo)) {
            throw new ErrorCrud(409, 'El registro está en uso: no se puede eliminar');
          }
        }
        return registro;
      },
      despuesCrear: aviso('crear'),
      despuesEditar: aviso('editar'),
      despuesEliminar: aviso('eliminar'),
    };
  }

  const nombre = { field: 'nombre', headerName: 'Nombre', type: 'text', required: true, maxLength: 150, sortable: true, filterable: true, searchable: true };
  const slug = { field: 'slug', headerName: 'Slug', type: 'text', maxLength: 160, sortable: true, searchable: true };
  const imagen = { field: 'imagen_id', headerName: 'Imagen', type: 'text', maxLength: 64 };
  const activa = { field: 'activa', headerName: 'Activa', type: 'boolean', filterable: true };
  const orden = { field: 'orden', headerName: 'Orden', type: 'number', sortable: true };

  admin.crud('/marcas', {
    recurso: 'tienda_marcas',
    tabla: 'tienda_marcas',
    campos: [nombre, slug, imagen, activa],
    hooks: hooksAbm('tienda_marcas', 'marcas', { referencias: [['tienda_productos', 'marca_id']] }),
  });

  admin.get('/categorias/arbol', 'tienda_categorias.listar', async (req, res) => {
    const filas = await ctx.knex('tienda_categorias').orderBy('orden').orderBy('nombre')
      .select('id', 'padre_id', 'nombre', 'slug', 'imagen_id', 'orden', 'activa');
    ok(res, armarArbol(filas.map((f) => ({ ...f, activa: Boolean(f.activa) }))));
  });

  /** Una categoría no puede colgar de sí misma ni de una descendiente. */
  async function sinCiclos(datos, registro) {
    if (registro === null || datos.padre_id === null || datos.padre_id === undefined) return;
    const padres = mapaPadres(await ctx.knex('tienda_categorias').select('id', 'padre_id'));
    if (conAncestras(padres, Number(datos.padre_id)).includes(registro.id)) {
      throw invalido('padre_id', 'Generaría un ciclo en el árbol');
    }
  }

  const hooksCategoria = hooksAbm('tienda_categorias', 'categorias', { antes: sinCiclos, referencias: [['tienda_categorias', 'padre_id']] });
  const avisarCategoria = (hook, evento, datos) => async (req, fila) => {
    await hook(req, fila);
    await ctx.eventos.emitir(evento, { categoria_id: fila.id, nombre: fila.nombre, slug: fila.slug, ...datos(fila) });
  };

  admin.crud('/categorias', {
    recurso: 'tienda_categorias',
    tabla: 'tienda_categorias',
    campos: [
      nombre, slug,
      { field: 'padre_id', headerName: 'Categoría padre', type: 'select', filterable: true, lookup: { tabla: 'tienda_categorias', valor: 'id', etiqueta: 'nombre' } },
      { field: 'descripcion', headerName: 'Descripción', type: 'text', form_type: 'textarea', maxLength: 2000 },
      imagen, orden, activa,
    ],
    hooks: {
      ...hooksCategoria,
      despuesCrear: avisarCategoria(hooksCategoria.despuesCrear, 'categoria.creada', (c) => ({ padre_id: c.padre_id })),
      despuesEditar: avisarCategoria(hooksCategoria.despuesEditar, 'categoria.actualizada', (c) => ({ activa: Boolean(c.activa) })),
    },
  });

  admin.get('/atributos/con-valores', 'tienda_atributos.listar', async (req, res) => {
    const atributos = await ctx.knex('tienda_atributos').orderBy('orden').orderBy('id').select('id', 'nombre', 'codigo', 'tipo', 'orden');
    const valores = await ctx.knex('tienda_atributo_valores').orderBy('orden').orderBy('id').select('id', 'atributo_id', 'valor', 'color_hex', 'orden');
    ok(res, atributos.map((a) => ({ ...a, valores: valores.filter((v) => v.atributo_id === a.id) })));
  });

  admin.crud('/atributos', {
    recurso: 'tienda_atributos',
    tabla: 'tienda_atributos',
    campos: [
      { ...nombre, maxLength: 100 },
      { field: 'codigo', headerName: 'Código', type: 'text', maxLength: 60, sortable: true },
      { field: 'tipo', headerName: 'Tipo', type: 'select', options: [{ value: 'texto', label: 'Texto' }, { value: 'color', label: 'Color' }] },
      orden,
    ],
    hooks: hooksAbm('tienda_atributos', 'atributos', {
      columna: 'codigo',
      referencias: [['tienda_producto_atributos', 'atributo_id'], ['tienda_variante_valores', 'atributo_id']],
    }),
  });

  const camposValor = {
    valor: { tipo: 'texto', max: 100, min: 1 },
    color_hex: { tipo: 'texto', nulo: true, patron: /^#[0-9a-fA-F]{6}$/ },
    orden: { tipo: 'entero', min: 0 },
  };

  admin.get('/atributos/:id/valores', 'tienda_atributos.ver', validar(conId),
    async (req, res) => ok(res, await adm.valores(req.datos.params.id)));
  admin.post('/atributos/:id/valores', 'tienda_atributos.crear',
    validar({ ...conId, body: { ...camposValor, valor: { ...camposValor.valor, requerido: true } } }), async (req, res) => {
      const fila = await adm.guardarValor(req.datos.params.id, null, req.datos.body);
      await registrar(req, 'crear', 'atributo_valores', fila.id, req.datos.body);
      ok(res, fila, 201);
    });
  admin.put('/atributos/:id/valores/:valor', 'tienda_atributos.editar', validar({ ...dosIds('valor'), body: camposValor }), async (req, res) => {
    const fila = await adm.guardarValor(req.datos.params.id, req.datos.params.valor, req.datos.body);
    await registrar(req, 'editar', 'atributo_valores', fila.id, req.datos.body);
    ok(res, fila);
  });
  admin.delete('/atributos/:id/valores/:valor', 'tienda_atributos.eliminar', validar(dosIds('valor')), async (req, res) => {
    const resultado = await adm.eliminarValor(req.datos.params.id, req.datos.params.valor);
    await registrar(req, 'eliminar', 'atributo_valores', resultado.id, null);
    ok(res, resultado);
  });

  /* Panel: importación CSV. El archivo llega como `text/csv` o como JSON `{ csv }`. */
  const texto = express.text({ type: 'text/csv', limit: '2mb' });
  const cuerpoCsv = (req, res, next) => texto(req, res, (error) => {
    if (error) return next(error);
    if (typeof req.body === 'string') req.body = { csv: req.body };
    return next();
  });
  const reglasCsv = validar({ body: { csv: { tipo: 'texto', requerido: true, max: 2 * 1024 * 1024, recortar: false } } });

  admin.post('/importaciones/productos/previsualizar', 'tienda_productos.importar', cuerpoCsv, reglasCsv,
    async (req, res) => ok(res, await ctx.servicios.importacion.previsualizar(req.datos.body)));
  admin.post('/importaciones/productos/aplicar', 'tienda_productos.importar', cuerpoCsv, reglasCsv, async (req, res) => {
    const resultado = await ctx.servicios.importacion.aplicar({ ...req.datos.body, usuario_id: req.user.id });
    await ctx.servicios.auditoria.desdeReq(req, { accion: 'importar', recurso: 'productos', recurso_id: null, cambios: resultado.resumen });
    ok(res, resultado);
  });
}
