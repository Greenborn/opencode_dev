/** Panel: métodos de envío, zonas con sus rangos de código postal y medios de pago. */
import { errorValidacion, noEncontrado } from '../errores.js';
import { ok } from '../respuesta.js';
import { validar } from '../middlewares/validar.js';
import { sellar } from '../util/comun.js';
import { normalizarCodigoPostal } from '../dominio/envios.js';
import { campo, esEntero, hooksAbm } from '../contenidos/crud.js';

const CODIGO = /^[a-z0-9][a-z0-9_-]{0,59}$/;
const opciones = (...valores) => valores.map((value) => ({ value, label: value }));

function validarCodigo(fila, errores) {
  if (!CODIGO.test(String(fila.codigo))) errores.codigo = 'Solo minúsculas, números, guion y guion bajo';
}

export function registrarMetodos(admin, ctx) {
  admin.crud('/envios/metodos', {
    recurso: 'tienda_envios',
    tabla: 'tienda_envio_metodos',
    campos: [
      campo('id', 'ID', 'number'),
      campo('codigo', 'Código', 'text', { required: true, maxLength: 60, searchable: true }),
      campo('nombre', 'Nombre', 'text', { required: true, maxLength: 100, searchable: true }),
      campo('tipo', 'Tipo', 'select', { required: true, options: opciones('zona', 'retiro', 'convenir'), filterable: true }),
      campo('direccion_retiro', 'Dirección de retiro', 'text', { maxLength: 255 }),
      campo('instrucciones', 'Instrucciones', 'text', { form_type: 'textarea', maxLength: 2000 }),
      campo('orden', 'Orden', 'number'),
      campo('activo', 'Activo', 'boolean'),
    ],
    hooks: hooksAbm(ctx, 'envios_metodos', (fila) => {
      const errores = {};
      validarCodigo(fila, errores);
      if (fila.tipo === 'retiro' && !fila.direccion_retiro) errores.direccion_retiro = 'Es obligatoria para retiro';
      for (const c of ['orden', 'activo']) if (fila[c] === null) errores[c] = 'No puede ser nulo';
      if (fila.orden !== undefined && fila.orden !== null && !esEntero(fila.orden)) errores.orden = 'Debe ser un entero';
      return errores;
    }),
  });
}

const id = { tipo: 'entero', requerido: true, min: 1 };
const zona = {
  metodo_id: id,
  nombre: { tipo: 'texto', requerido: true, max: 100 },
  costo_cent: { tipo: 'entero', requerido: true, min: 0 },
  gratis_desde_cent: { tipo: 'entero', nulo: true, min: 0, porDefecto: null },
  peso_maximo_g: { tipo: 'entero', nulo: true, min: 0, porDefecto: null },
  plazo_texto: { tipo: 'texto', nulo: true, max: 100, porDefecto: null },
  orden: { tipo: 'entero', porDefecto: 0 },
  activa: { tipo: 'booleano', porDefecto: true },
  rangos: {
    tipo: 'lista', requerido: true, min: 1, max: 500,
    elemento: { tipo: 'objeto', campos: { cp_desde: { tipo: 'texto', requerido: true }, cp_hasta: { tipo: 'texto', requerido: true } } },
  },
};

export function registrarZonas(admin, ctx) {
  async function conRangos(zonas) {
    const rangos = await ctx.knex('tienda_envio_zona_cp').whereIn('zona_id', zonas.map((z) => z.id)).orderBy('cp_desde');
    return zonas.map((z) => ({
      ...z,
      activa: Boolean(z.activa),
      rangos: rangos.filter((r) => r.zona_id === z.id).map(({ cp_desde, cp_hasta }) => ({ cp_desde, cp_hasta })),
    }));
  }

  async function obtener(zonaId) {
    const fila = await ctx.knex('tienda_envio_zonas').where({ id: zonaId }).first();
    if (!fila) throw noEncontrado();
    return (await conRangos([fila]))[0];
  }

  async function guardar(req, zonaId) {
    const { rangos, ...datos } = req.datos.body;
    const errores = {};
    const limpios = rangos.map((r, i) => {
      const cp_desde = normalizarCodigoPostal(r.cp_desde);
      const cp_hasta = normalizarCodigoPostal(r.cp_hasta);
      if (cp_desde === null || cp_hasta === null || cp_desde > cp_hasta) errores[`rangos.${i}`] = 'Rango de códigos postales inválido';
      return { cp_desde, cp_hasta };
    });
    if (Object.keys(errores).length > 0) throw errorValidacion(errores);
    return ctx.knex.transaction(async (trx) => {
      if (!(await trx('tienda_envio_metodos').where({ id: datos.metodo_id, tipo: 'zona' }).first('id'))) {
        throw errorValidacion({ metodo_id: 'No es un método de envío por zona' });
      }
      let destino = zonaId;
      if (destino === null) {
        [{ id: destino }] = await trx('tienda_envio_zonas').insert(sellar(ctx, datos, { nuevo: true })).returning('id');
      } else {
        if ((await trx('tienda_envio_zonas').where({ id: destino }).update(sellar(ctx, datos))) === 0) throw noEncontrado();
        await trx('tienda_envio_zona_cp').where({ zona_id: destino }).del();
      }
      await trx.batchInsert('tienda_envio_zona_cp', limpios.map((r) => ({ ...r, zona_id: destino })), 100);
      await ctx.servicios.auditoria.desdeReq(
        req,
        { accion: zonaId === null ? 'crear' : 'editar', recurso: 'envios_zonas', recurso_id: destino, cambios: req.datos.body },
        { trx },
      );
      return destino;
    });
  }

  admin.get('/envios/zonas', 'tienda_envios.listar', validar({ query: { metodo_id: { tipo: 'entero', min: 1 } } }), async (req, res) => {
    const consulta = ctx.knex('tienda_envio_zonas').orderBy('metodo_id').orderBy('orden').orderBy('id');
    if (req.datos.query.metodo_id !== undefined) consulta.where({ metodo_id: req.datos.query.metodo_id });
    ok(res, await conRangos(await consulta));
  });
  admin.get('/envios/zonas/:id', 'tienda_envios.ver', validar({ params: { id } }), async (req, res) => ok(res, await obtener(req.datos.params.id)));
  admin.post('/envios/zonas', 'tienda_envios.crear', validar({ body: zona }), async (req, res) => {
    ok(res, await obtener(await guardar(req, null)), 201);
  });
  admin.put('/envios/zonas/:id', 'tienda_envios.editar', validar({ params: { id }, body: zona }), async (req, res) => {
    ok(res, await obtener(await guardar(req, req.datos.params.id)));
  });
  admin.delete('/envios/zonas/:id', 'tienda_envios.eliminar', validar({ params: { id } }), async (req, res) => {
    await ctx.knex.transaction(async (trx) => {
      if ((await trx('tienda_envio_zonas').where({ id: req.datos.params.id }).del()) === 0) throw noEncontrado();
      await ctx.servicios.auditoria.desdeReq(req, { accion: 'eliminar', recurso: 'envios_zonas', recurso_id: req.datos.params.id, cambios: null }, { trx });
    });
    ok(res, { id: req.datos.params.id });
  });
}

export function registrarMediosPago(admin, ctx) {
  admin.crud('/medios-pago', {
    recurso: 'tienda_medios_pago',
    tabla: 'tienda_medios_pago',
    campos: [
      campo('id', 'ID', 'number'),
      campo('codigo', 'Código', 'text', { required: true, maxLength: 60, searchable: true }),
      campo('proveedor', 'Proveedor', 'select', { required: true, options: opciones('mercado_pago', 'manual', 'whatsapp'), filterable: true }),
      campo('nombre', 'Nombre', 'text', { required: true, maxLength: 100, searchable: true }),
      campo('instrucciones_md', 'Instrucciones', 'text', { form_type: 'markdown', maxLength: 5000 }),
      campo('ajuste_bp', 'Ajuste (puntos básicos)', 'number'),
      campo('texto_cuotas', 'Texto de cuotas', 'text', { maxLength: 150 }),
      campo('horas_reserva', 'Horas de reserva', 'number'),
      campo('requiere_pago_previo', 'Requiere pago previo', 'boolean', { required: true }),
      campo('minimo_cent', 'Mínimo (centavos)', 'number'),
      campo('maximo_cent', 'Máximo (centavos)', 'number'),
      campo('orden', 'Orden', 'number'),
      campo('activo', 'Activo', 'boolean'),
    ],
    hooks: hooksAbm(ctx, 'medios_pago', (fila) => {
      const errores = {};
      validarCodigo(fila, errores);
      const previo = Boolean(fila.requiere_pago_previo);
      if (fila.proveedor === 'mercado_pago') {
        if (!ctx.mercadoPago) errores.proveedor = 'Mercado Pago no está configurado en el servidor';
        if (!previo) errores.requiere_pago_previo = 'Mercado Pago exige pago previo';
      }
      if (fila.proveedor === 'whatsapp' && previo) errores.requiere_pago_previo = 'WhatsApp no admite pago previo';
      for (const c of ['ajuste_bp', 'orden', 'activo']) if (fila[c] === null) errores[c] = 'No puede ser nulo';
      for (const [c, min] of [['ajuste_bp', -10000], ['orden', undefined], ['horas_reserva', 1], ['minimo_cent', 0], ['maximo_cent', 0]]) {
        if (fila[c] !== undefined && fila[c] !== null && !esEntero(fila[c], min)) errores[c] = 'Debe ser un entero válido';
      }
      if (fila.ajuste_bp > 10000) errores.ajuste_bp = 'Máximo 10000';
      if (esEntero(fila.minimo_cent) && esEntero(fila.maximo_cent) && fila.minimo_cent > fila.maximo_cent) {
        errores.maximo_cent = 'Debe ser mayor o igual al mínimo';
      }
      return errores;
    }),
  });
}
