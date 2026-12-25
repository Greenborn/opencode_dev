/** Solicitudes ARCO, de arrepentimiento y de contacto (3.23). Contrato en CONTRATO.md. */
import { randomBytes } from 'node:crypto';
import { conflicto, errorValidacion, noEncontrado } from '../errores.js';
import { diasRestantes, sumarCorridos, vencimientoSolicitud } from '../legal/plazos.js';
import { ahoraIso, compararSeguro, paginar, sellar } from '../util/comun.js';
import { crearAvisosSolicitud } from './avisos.js';

export const DERECHOS_ARCO = Object.freeze(['acceso', 'rectificacion', 'cancelacion', 'oposicion']);
export const DERECHOS = Object.freeze([...DERECHOS_ARCO, 'arrepentimiento', 'contacto']);
export const TIPOS_SOLICITUD = Object.freeze(['arco', 'arrepentimiento', 'contacto']);
export const ESTADOS_SOLICITUD = Object.freeze(['recibida', 'en_verificacion', 'en_proceso', 'respondida', 'rechazada', 'vencida']);

const ABIERTAS = ['recibida', 'en_verificacion', 'en_proceso'];
const TRANSICIONES = {
  recibida: ['en_verificacion', 'en_proceso', 'rechazada'],
  en_verificacion: ['en_proceso', 'rechazada'],
  en_proceso: ['respondida', 'rechazada'],
  vencida: ['respondida', 'rechazada'],
  respondida: [],
  rechazada: [],
};
/** Sin verificar no se pasa de `en_verificacion`. */
const EXIGEN_VERIFICACION = ['en_proceso', 'respondida', 'rechazada'];
const VIGENCIA_CODIGO_MS = 24 * 60 * 60 * 1000;
const MAXIMO_INTENTOS = 5;

const PANEL = ['id', 'codigo', 'tipo', 'derecho', 'estado', 'nombre', 'email', 'pedido_codigo', 'pedido_id', 'mensaje',
  'creado_en', 'actualizado_en', 'vence_en', 'verificada_en', 'cerrada_en', 'respuesta_resumen', 'version_politica'];
const SEGUIMIENTO = ['codigo', 'tipo', 'derecho', 'estado', 'creado_en', 'vence_en', 'cerrada_en', 'respuesta_resumen'];

const elegir = (fila, campos) => Object.fromEntries(campos.map((c) => [c, fila[c]]));
export const normalizarEmail = (email) => String(email).trim().toLowerCase();

export function crearServicioSolicitudes(ctx) {
  const avisos = crearAvisosSolicitud(ctx);
  const zona = () => ({ zonaHoraria: ctx.config.region.zonaHoraria });

  const publica = (fila) => ({ ...elegir(fila, SEGUIMIENTO), verificada: fila.verificada_en !== null });

  const panel = (fila) => ({
    ...elegir(fila, PANEL),
    dias_restantes: fila.vence_en === null || fila.cerrada_en !== null ? null : diasRestantes(ahoraIso(ctx), fila.vence_en, zona()),
  });

  const auditar = (trx, fila, accion, cambios, { usuario_id = null, ip = null } = {}) => ctx.servicios.auditoria.registrar(
    { usuario_id, accion, recurso: 'solicitudes', recurso_id: fila.id, cambios, ip },
    { trx },
  );

  /** Cambia el estado si nadie lo cambió antes; audita y avisa dentro de la misma transacción. */
  async function cambiar(trx, fila, cambios, quien) {
    const datos = sellar(ctx, cambios);
    const tocadas = await trx('tienda_solicitudes').where({ id: fila.id, estado: fila.estado }).update(datos);
    if (tocadas === 0) throw conflicto('CONFLICTO_VERSION', 'La solicitud cambió, volvé a cargarla');
    const nueva = { ...fila, ...datos };
    await auditar(trx, fila, 'estado', { estado_anterior: fila.estado, estado: nueva.estado }, quien);
    if (nueva.estado !== fila.estado) await avisos.estado(nueva, { trx });
    return nueva;
  }

  const anunciar = (fila) => ctx.eventos.emitir('solicitud.cambiada', { solicitud_id: fila.id, codigo: fila.codigo, estado: fila.estado });

  /** La del titular: código y email deben coincidir. Misma respuesta si falla cualquiera. */
  async function delTitular(codigo, email) {
    const fila = await ctx.knex('tienda_solicitudes').where({ codigo: String(codigo).toUpperCase() }).first();
    if (!fila || normalizarEmail(fila.email) !== normalizarEmail(email)) throw noEncontrado('La solicitud no existe');
    return fila;
  }

  async function delPanel(id) {
    const fila = await ctx.knex('tienda_solicitudes').where({ id }).first();
    if (!fila) throw noEncontrado();
    return fila;
  }

  const admiteVerificacion = (fila) => fila.verificada_en === null && fila.derecho !== 'contacto'
    && (ABIERTAS.includes(fila.estado) || fila.estado === 'vencida');

  /** Datos del arrepentimiento para decidir: si el pedido es del titular y si llegó en plazo. */
  async function plazoArrepentimiento(fila) {
    const pedido = fila.pedido_id === null ? null : await ctx.knex('tienda_pedidos').where({ id: fila.pedido_id }).first('id', 'confirmado_en');
    if (!pedido) return { pedido_coincide: false, plazo_hasta: null, dentro_de_plazo: null };
    let desde = pedido.confirmado_en;
    if (ctx.config.legal.arrepentimientoDesde === 'entrega') {
      const entrega = await ctx.knex('tienda_pedido_eventos').where({ pedido_id: pedido.id, estado_nuevo: 'entregado' }).orderBy('id').first('creado_en');
      desde = entrega ? entrega.creado_en : null;
    }
    // Todavía sin entregar (o sin confirmar): el plazo no empezó a correr.
    if (desde === null) return { pedido_coincide: true, plazo_hasta: null, dentro_de_plazo: true };
    const plazo_hasta = sumarCorridos(desde, ctx.config.legal.plazos.arrepentimientoDiasCorridos, zona());
    return { pedido_coincide: true, plazo_hasta, dentro_de_plazo: fila.creado_en <= plazo_hasta };
  }

  return {
    async crear({ tipo, pedido_codigo = null, nombre, email, mensaje = null }) {
      if (!DERECHOS.includes(tipo)) throw errorValidacion({ tipo: `Debe ser uno de: ${DERECHOS.join(', ')}` });
      if (tipo === 'arrepentimiento' && !pedido_codigo) throw errorValidacion({ pedido_codigo: 'Es obligatorio' });
      const codigo = `S${randomBytes(5).toString('hex').toUpperCase()}`;
      const correo = normalizarEmail(email);
      const ahora = ahoraIso(ctx);
      const verificar = tipo !== 'contacto' && ctx.enviarEmail !== null;

      const fila = await ctx.knex.transaction(async (trx) => {
        // El resultado de la búsqueda no cambia la respuesta: delataría qué pedidos existen.
        const pedido = pedido_codigo === null ? null
          : await trx('tienda_pedidos').where({ codigo: pedido_codigo.toUpperCase(), email: correo }).first('id');
        const datos = sellar(ctx, {
          codigo,
          tipo: DERECHOS_ARCO.includes(tipo) ? 'arco' : tipo,
          derecho: tipo,
          estado: verificar ? 'en_verificacion' : 'recibida',
          pedido_codigo,
          pedido_id: pedido ? pedido.id : null,
          nombre,
          email: correo,
          mensaje,
          vence_en: vencimientoSolicitud(tipo, ahora, ctx.config),
          version_politica: await ctx.servicios.legal.versionPolitica({ trx }),
          verificacion_emitida_en: verificar ? ahora : null,
          verificada_en: null,
        }, { nuevo: true });
        const [{ id }] = await trx('tienda_solicitudes').insert(datos).returning('id');
        const nueva = { id, ...datos };
        await auditar(trx, nueva, 'crear', { estado: nueva.estado, derecho: tipo });
        await avisos.alta(nueva, { trx });
        return nueva;
      });

      await ctx.eventos.emitir('solicitud.creada', { codigo, tipo: fila.tipo });
      if (fila.tipo === 'arco') {
        await ctx.eventos.emitir('solicitud.arco', {
          solicitud_id: fila.id, codigo, derecho: tipo, creado_en: fila.creado_en, vence_en: fila.vence_en,
        });
      } else if (fila.tipo === 'arrepentimiento') {
        const pedido = fila.pedido_id === null ? null
          : await ctx.knex('tienda_pedidos').where({ id: fila.pedido_id }).first('total_cent', 'moneda');
        await ctx.eventos.emitir('solicitud.arrepentimiento', {
          solicitud_id: fila.id,
          codigo,
          pedido_id: fila.pedido_id,
          total_cent: pedido ? pedido.total_cent : null,
          moneda: pedido ? pedido.moneda : null,
          creado_en: fila.creado_en,
        });
      }
      return { codigo, estado: fila.estado, vence_en: fila.vence_en, verificacion_requerida: verificar };
    },

    async seguimiento({ codigo, email }) {
      return publica(await delTitular(codigo, email));
    },

    async verificar({ codigo, email, codigo_verificacion }) {
      const fila = await delTitular(codigo, email);
      if (fila.verificada_en !== null) return publica(fila);
      if (!admiteVerificacion(fila) || fila.verificacion_emitida_en === null) {
        throw conflicto('SOLICITUD_NO_ADMITE_VERIFICACION', 'La solicitud no admite verificación');
      }
      // El intento se cuenta antes de comparar, así dos peticiones simultáneas no lo evitan.
      const contado = await ctx.knex('tienda_solicitudes').where({ id: fila.id })
        .where('verificacion_intentos', '<', MAXIMO_INTENTOS).increment('verificacion_intentos', 1);
      if (contado === 0) throw conflicto('CODIGO_BLOQUEADO', 'Demasiados intentos: pedí un código nuevo');
      if (ctx.reloj().getTime() - Date.parse(fila.verificacion_emitida_en) > VIGENCIA_CODIGO_MS) {
        throw conflicto('CODIGO_VENCIDO', 'El código venció: pedí uno nuevo');
      }
      if (!compararSeguro(codigo_verificacion, ctx.tokens.codigoVerificacion(fila.codigo, fila.verificacion_emitida_en))) {
        throw conflicto('CODIGO_INVALIDO', 'El código no es correcto');
      }
      const nueva = await ctx.knex.transaction((trx) => cambiar(trx, fila, {
        verificada_en: ahoraIso(ctx),
        estado: fila.estado === 'vencida' ? 'vencida' : 'en_proceso',
      }, {}));
      await anunciar(nueva);
      return publica(nueva);
    },

    async reenviarCodigo({ codigo, email }) {
      const fila = await delTitular(codigo, email);
      if (ctx.enviarEmail === null) throw conflicto('EMAIL_NO_DISPONIBLE', 'La tienda no puede enviar emails');
      if (!admiteVerificacion(fila)) throw conflicto('SOLICITUD_NO_ADMITE_VERIFICACION', 'La solicitud no admite verificación');
      await ctx.knex.transaction(async (trx) => {
        const cambios = sellar(ctx, { verificacion_emitida_en: ahoraIso(ctx), verificacion_intentos: 0 });
        await trx('tienda_solicitudes').where({ id: fila.id }).update(cambios);
        await avisos.codigo({ ...fila, ...cambios }, { trx });
      });
      return { enviado: true };
    },

    async listar({ estado, tipo, derecho, pagina, por_pagina }) {
      const consulta = ctx.knex('tienda_solicitudes').orderBy('id', 'desc');
      if (estado !== undefined) consulta.where({ estado });
      if (tipo !== undefined) consulta.where({ tipo });
      if (derecho !== undefined) consulta.where({ derecho });
      const resultado = await paginar(consulta, { pagina, por_pagina });
      return { ...resultado, items: resultado.items.map(panel), email_disponible: ctx.enviarEmail !== null };
    },

    async detalle({ id }) {
      const fila = await delPanel(id);
      const sinVerificar = fila.derecho !== 'contacto' && fila.verificada_en === null;
      return {
        ...panel(fila),
        transiciones: TRANSICIONES[fila.estado].filter((e) => !(sinVerificar && EXIGEN_VERIFICACION.includes(e))),
        arrepentimiento: fila.derecho === 'arrepentimiento' ? await plazoArrepentimiento(fila) : null,
        email_disponible: ctx.enviarEmail !== null,
      };
    },

    async cambiarEstado({ id, estado, respuesta_resumen, verificada_manualmente = false, usuario_id, ip }) {
      const fila = await delPanel(id);
      if (!TRANSICIONES[fila.estado].includes(estado)) {
        throw conflicto('TRANSICION_INVALIDA', `No se puede pasar de ${fila.estado} a ${estado}`);
      }
      // Solo sin email: con él, la identidad la prueba el titular con su código.
      if (verificada_manualmente && ctx.enviarEmail !== null) {
        throw errorValidacion({ verificada_manualmente: 'Solo cuando la tienda no puede enviar emails' });
      }
      const verificada = fila.derecho === 'contacto' || fila.verificada_en !== null || verificada_manualmente;
      if (!verificada && EXIGEN_VERIFICACION.includes(estado)) {
        throw conflicto('SOLICITUD_SIN_VERIFICAR', 'El titular todavía no verificó su email');
      }
      const cambios = { estado };
      if (verificada_manualmente && fila.verificada_en === null) cambios.verificada_en = ahoraIso(ctx);
      if (respuesta_resumen !== undefined) cambios.respuesta_resumen = respuesta_resumen;
      if (estado === 'respondida' || estado === 'rechazada') cambios.cerrada_en = ahoraIso(ctx);
      const nueva = await ctx.knex.transaction((trx) => cambiar(trx, fila, cambios, { usuario_id, ip }));
      await anunciar(nueva);
      return this.detalle({ id });
    },

    /** Tarea periódica: las abiertas con el plazo pasado quedan `vencida`. */
    async vencer() {
      const filas = await ctx.knex('tienda_solicitudes').whereIn('estado', ABIERTAS)
        .whereNotNull('vence_en').where('vence_en', '<', ahoraIso(ctx)).orderBy('id').limit(100);
      for (const fila of filas) {
        try {
          const nueva = await ctx.knex.transaction((trx) => cambiar(trx, fila, { estado: 'vencida' }, {}));
          await anunciar(nueva);
        } catch (error) {
          ctx.logger.error(`[tienda] no se pudo vencer la solicitud ${fila.id}: ${error.message}`);
        }
      }
    },
  };
}
