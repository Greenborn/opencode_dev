// Dueño: agente 3C. Firmas y contrato en CONTRATO.md.
import { ErrorTienda, errorValidacion, noEncontrado } from '../errores.js';
import { ahoraIso, enTransaccion, generarToken, hashToken, sellar } from '../util/comun.js';
import { hashPassword, verificarPassword } from '../util/password.js';
import {
  anularTokensCuenta, asignarRol, cerrarSesiones, crearUsuario, insertarCliente, marcarVerificado,
  normalizarEmail, usuarioPorEmail,
} from '../clientes/cuentas.js';

const HORAS_TOKEN = { verificar: 24, recuperar: 1 };
const MAXIMO_POR_CLIENTE = 20;

export function crearServicioClientes(ctx) {
  const db = (trx) => trx ?? ctx.knex;

  const porUsuario = async (usuario_id, trx) => {
    const fila = await db(trx)('tienda_clientes').where({ usuario_id }).first();
    return fila ?? null;
  };

  /** Fila de una tabla hija del cliente; lo ajeno responde 404. */
  async function propio(tabla, { usuario_id, id }, trx) {
    const fila = await db(trx)(`${tabla} as t`)
      .join('tienda_clientes as c', 'c.id', 't.cliente_id')
      .where({ 't.id': id, 'c.usuario_id': usuario_id })
      .first('t.*');
    if (!fila) throw noEncontrado();
    return fila;
  }

  async function emitirToken(trx, usuario_id, tipo) {
    await anularTokensCuenta(trx, usuario_id, tipo);
    const token = generarToken(32);
    await trx('tienda_tokens_cuenta').insert({
      usuario_id,
      tipo,
      token_hash: hashToken(token),
      vence_en: new Date(ctx.reloj().getTime() + HORAS_TOKEN[tipo] * 60 * 60 * 1000).toISOString(),
      creado_en: ahoraIso(ctx),
    });
    return token;
  }

  async function tokenVigente(trx, token, tipo) {
    const fila = await trx('tienda_tokens_cuenta')
      .where({ token_hash: hashToken(token), tipo }).whereNull('usado_en').andWhere('vence_en', '>', ahoraIso(ctx))
      .first();
    if (!fila) throw new ErrorTienda('TOKEN_INVALIDO', 'El enlace no es válido o venció');
    return fila;
  }

  const enlace = (ruta, token) => `${ctx.config.marca.urlPublica.replace(/\/+$/, '')}${ruta}#t=${token}`;

  // El email sale sin esperar: la demora no debe delatar si la cuenta existe.
  function enviar(para, asunto, texto) {
    Promise.resolve()
      .then(() => ctx.servicios.configuracion.vigente())
      .then(({ marca }) => ctx.enviarEmail({ para, asunto: `${asunto} - ${marca.nombre}`, texto }))
      .catch((error) => ctx.logger.error(`[tienda] no se pudo enviar el email de cuenta: ${error.message}`));
  }

  /** ABM de domicilios y perfiles de facturación del propio cliente. */
  function hijos(tabla) {
    async function marcarPredeterminado(trx, cliente_id, id) {
      await trx(tabla).where({ cliente_id }).whereNot({ id }).update({ predeterminado: false });
      await trx(tabla).where({ id }).update({ predeterminado: true });
    }
    return {
      async listar({ usuario_id }) {
        return ctx.knex(`${tabla} as t`).join('tienda_clientes as c', 'c.id', 't.cliente_id')
          .where({ 'c.usuario_id': usuario_id }).select('t.*')
          .orderBy('t.predeterminado', 'desc').orderBy('t.id');
      },
      async crear({ usuario_id, datos }) {
        return ctx.knex.transaction(async (trx) => {
          const cliente = await insertarCliente(trx, usuario_id, { email_verificado_en: ahoraIso(ctx) }, ahoraIso(ctx));
          const [{ total }] = await trx(tabla).where({ cliente_id: cliente.id }).count({ total: '*' });
          if (Number(total) >= MAXIMO_POR_CLIENTE) {
            throw new ErrorTienda('LIMITE_ALCANZADO', `Máximo ${MAXIMO_POR_CLIENTE} registros`, { http: 409 });
          }
          const { predeterminado, ...resto } = datos;
          const [{ id }] = await trx(tabla)
            .insert(sellar(ctx, { ...resto, cliente_id: cliente.id, predeterminado: false }, { nuevo: true }))
            .returning('id');
          if (predeterminado === true || Number(total) === 0) await marcarPredeterminado(trx, cliente.id, id);
          return trx(tabla).where({ id }).first();
        });
      },
      async editar({ usuario_id, id, datos }) {
        return ctx.knex.transaction(async (trx) => {
          const actual = await propio(tabla, { usuario_id, id }, trx);
          const { predeterminado, ...resto } = datos;
          await trx(tabla).where({ id }).update(sellar(ctx, resto));
          if (predeterminado === true) await marcarPredeterminado(trx, actual.cliente_id, id);
          else if (predeterminado === false) await trx(tabla).where({ id }).update({ predeterminado: false });
          return trx(tabla).where({ id }).first();
        });
      },
      async eliminar({ usuario_id, id }) {
        await ctx.knex.transaction(async (trx) => {
          await propio(tabla, { usuario_id, id }, trx);
          await trx(tabla).where({ id }).del();
        });
      },
    };
  }

  return {
    domicilios: hijos('tienda_domicilios'),
    perfilesFacturacion: hijos('tienda_perfiles_facturacion'),

    async obtenerPorUsuario({ usuario_id }, { trx } = {}) {
      return porUsuario(usuario_id, trx);
    },

    /** Solo para usuarios ya autenticados: la sesión implica que el email está verificado. */
    async asegurarCliente({ usuario_id, nombre = null, apellido = null, telefono = null }, { trx } = {}) {
      const existente = await porUsuario(usuario_id, trx);
      if (existente) return existente;
      const fecha = ahoraIso(ctx);
      return insertarCliente(db(trx), usuario_id, { nombre, apellido, telefono, email_verificado_en: fecha }, fecha);
    },

    async listaPrecioDe({ usuario_id }, { trx } = {}) {
      if (usuario_id === undefined || usuario_id === null) return null;
      const fila = await db(trx)('tienda_clientes as c')
        .join('tienda_listas_precios as l', 'l.id', 'c.lista_precio_id')
        .where({ 'c.usuario_id': usuario_id, 'l.activa': true })
        .first('l.id');
      return fila ? fila.id : null;
    },

    async obtenerDomicilio({ usuario_id, id }, { trx } = {}) {
      return propio('tienda_domicilios', { usuario_id, id }, trx);
    },

    async obtenerPerfilFacturacion({ usuario_id, id }, { trx } = {}) {
      return propio('tienda_perfiles_facturacion', { usuario_id, id }, trx);
    },

    async estaVerificado({ usuario_id }, { trx } = {}) {
      const cliente = await porUsuario(usuario_id, trx);
      return Boolean(cliente?.email_verificado_en);
    },

    async emailDeUsuario({ usuario_id }, { trx } = {}) {
      const usuario = await db(trx)('user').where({ id: usuario_id }).first('email');
      return usuario?.email ?? null;
    },

    /**
     * Misma respuesta exista o no la cuenta. Solo se modifica una cuenta creada
     * por este registro y todavía sin verificar.
     */
    async registrar({ email, password, nombre, apellido = null, telefono = null }) {
      const correo = normalizarEmail(email);
      const password_hash = await hashPassword(password);
      const resultado = await ctx.knex.transaction(async (trx) => {
        const existente = await usuarioPorEmail(trx, correo);
        const cliente = existente ? await trx('tienda_clientes').where({ usuario_id: existente.id }).first() : null;
        if (existente && (!cliente || cliente.email_verificado_en)) return { aviso: true };
        const datos = {
          nombre, apellido, telefono,
          version_politica: await ctx.servicios.legal.versionPolitica({ trx }),
          aceptado_en: ahoraIso(ctx),
        };
        let usuario_id;
        if (existente) {
          usuario_id = existente.id;
          await trx('user').where({ id: usuario_id }).update({ password_hash });
          await trx('tienda_clientes').where({ id: cliente.id }).update(sellar(ctx, datos));
        } else {
          usuario_id = await crearUsuario(trx, { email: correo, nombre, password_hash });
          await insertarCliente(trx, usuario_id, datos, ahoraIso(ctx));
          await asignarRol(trx, usuario_id, 'CLIENTE');
        }
        return { usuario_id, nuevo: !existente, token: await emitirToken(trx, usuario_id, 'verificar') };
      });

      if (resultado.aviso) {
        enviar(correo, 'Ya tenés una cuenta', `Alguien intentó registrar este email, que ya tiene una cuenta. Si fuiste vos, ingresá o recuperá tu contraseña en ${ctx.config.marca.urlPublica}. Si no, ignorá este mensaje.`);
        return;
      }
      enviar(correo, 'Verificá tu cuenta', `Para activar tu cuenta abrí este enlace (vence en ${HORAS_TOKEN.verificar} horas) e ingresá tu contraseña:\n${enlace('/cuenta/verificar', resultado.token)}\nSi no creaste la cuenta, ignorá este mensaje.`);
      if (resultado.nuevo) await ctx.eventos.emitir('cuenta.registrada', { usuario_id: resultado.usuario_id });
    },

    /**
     * Exige el enlace y la contraseña: si otra persona registró el email, ni el
     * dueño activa la contraseña ajena ni quien registró puede abrir el enlace.
     */
    async verificar({ token, password }) {
      const fila = await tokenVigente(ctx.knex, token, 'verificar');
      const usuario = await ctx.knex('user').where({ id: fila.usuario_id }).first();
      if (!usuario || !(await verificarPassword(password, usuario.password_hash))) {
        throw new ErrorTienda('PASSWORD_INCORRECTA', 'La contraseña no es la de la cuenta. Podés restablecerla.');
      }
      await ctx.knex.transaction(async (trx) => {
        await tokenVigente(trx, token, 'verificar');
        // La contraseña pudo cambiar mientras se verificaba (nuevo registro).
        const actual = await trx('user').where({ id: usuario.id }).first('password_hash');
        if (actual.password_hash !== usuario.password_hash) throw new ErrorTienda('TOKEN_INVALIDO', 'El enlace no es válido o venció');
        await anularTokensCuenta(trx, usuario.id, 'verificar');
        await marcarVerificado(trx, usuario.id, usuario.email, ahoraIso(ctx));
      });
      await ctx.eventos.emitir('cuenta.verificada', { usuario_id: usuario.id });
    },

    async tienePassword({ usuario_id }) {
      const usuario = await ctx.knex('user').where({ id: usuario_id }).first('password_hash');
      return typeof usuario?.password_hash === 'string';
    },

    /**
     * Cambio con la sesión iniciada. `token` es el bearer de la petición: es la
     * única sesión local que sigue abierta. Una cuenta sin contraseña (creada
     * con Google) no la define acá, sino con el enlace de recuperación.
     */
    async cambiarPassword({ usuario_id, token, password_actual, password }) {
      const usuario = await ctx.knex('user').where({ id: usuario_id }).first('email', 'password_hash');
      if (typeof usuario?.password_hash !== 'string') {
        throw new ErrorTienda('SIN_PASSWORD', 'La cuenta no tiene contraseña', { http: 409 });
      }
      // No se responde 401: el front daría por vencida la sesión.
      if (!(await verificarPassword(password_actual, usuario.password_hash))) {
        throw new ErrorTienda('PASSWORD_INCORRECTA', 'La contraseña actual no es correcta', {
          errores: { password_actual: 'La contraseña actual no es correcta' },
        });
      }
      if (password === password_actual) throw errorValidacion({ password: 'Tiene que ser distinta de la actual' });
      const password_hash = await hashPassword(password);
      const cerradas = await ctx.knex.transaction(async (trx) => {
        // La contraseña pudo cambiar mientras se verificaba.
        const filas = await trx('user').where({ id: usuario_id, password_hash: usuario.password_hash })
          .update({ password_hash, access_token: null });
        if (filas !== 1) throw new ErrorTienda('PASSWORD_INCORRECTA', 'La contraseña actual no es correcta');
        const otras = () => trx('user_tokens').where({ user_id: usuario_id, is_active: true }).whereNot({ token });
        const tokens = (await otras().select('token')).map((fila) => fila.token);
        await otras().update({ is_active: false });
        await anularTokensCuenta(trx, usuario_id, 'recuperar');
        return tokens;
      });
      for (const cerrado of cerradas) {
        ctx.sso.disconnectToken?.(cerrado, { code: 'SESSION_REVOKED', message: 'La sesión ya no es válida' });
      }
      if (ctx.enviarEmail) {
        enviar(usuario.email, 'Cambiaste tu contraseña', `La contraseña de tu cuenta se cambió y se cerraron las demás sesiones.\nSi no fuiste vos, restablecela cuanto antes desde ${ctx.config.marca.urlPublica} y escribinos.`);
      }
    },

    async recuperar({ email }) {
      const correo = normalizarEmail(email);
      const token = await ctx.knex.transaction(async (trx) => {
        const usuario = await usuarioPorEmail(trx, correo);
        return usuario && usuario.status === 1 ? emitirToken(trx, usuario.id, 'recuperar') : null;
      });
      if (token === null) return;
      enviar(correo, 'Restablecé tu contraseña', `Para elegir una contraseña nueva abrí este enlace (vence en ${HORAS_TOKEN.recuperar} hora):\n${enlace('/cuenta/restablecer', token)}\nSi no lo pediste, ignorá este mensaje.`);
    },

    async restablecer({ token, password }) {
      await tokenVigente(ctx.knex, token, 'recuperar');
      const password_hash = await hashPassword(password);
      const { usuario_id, verificada } = await ctx.knex.transaction(async (trx) => {
        const fila = await tokenVigente(trx, token, 'recuperar');
        const usuario = await trx('user').where({ id: fila.usuario_id }).first();
        const cliente = await trx('tienda_clientes').where({ usuario_id: usuario.id }).first();
        await trx('user').where({ id: usuario.id }).update({ password_hash, access_token: null });
        await cerrarSesiones(trx, usuario.id);
        await anularTokensCuenta(trx, usuario.id);
        // Usar el enlace prueba que el email es suyo.
        await marcarVerificado(trx, usuario.id, usuario.email, ahoraIso(ctx));
        return { usuario_id: usuario.id, verificada: !cliente?.email_verificado_en };
      });
      ctx.sso.disconnectUser?.(usuario_id, { code: 'SESSION_REVOKED', message: 'La sesión ya no es válida' });
      if (verificada) await ctx.eventos.emitir('cuenta.verificada', { usuario_id });
    },

    /** Anonimiza la cuenta. Los pedidos conservan sus copias (obligaciones fiscales). */
    async darDeBaja({ usuario_id }, { trx } = {}) {
      await enTransaccion(ctx, trx, async (t) => {
        const conRol = await t('usuarios_roles as ur').join('roles as r', 'r.id', 'ur.rol_id')
          .where('ur.usuario_id', usuario_id).whereNot('r.nombre', 'CLIENTE').first('r.id');
        if (conRol) throw new ErrorTienda('BAJA_NO_PERMITIDA', 'Una cuenta con roles de administración no se puede dar de baja', { http: 409 });
        const fecha = ahoraIso(ctx);
        const cliente = await insertarCliente(t, usuario_id, {}, fecha);
        await t('tienda_domicilios').where({ cliente_id: cliente.id }).del();
        await t('tienda_perfiles_facturacion').where({ cliente_id: cliente.id }).del();
        await t('tienda_clientes').where({ id: cliente.id }).update({
          nombre: null, apellido: null, telefono: null, lista_precio_id: null, notas_internas: null,
          acepta_novedades_en: null, email_verificado_en: null, anonimizado_en: fecha, actualizado_en: fecha,
        });
        await t('tienda_tokens_cuenta').where({ usuario_id }).del();
        await t('tienda_carritos').where({ usuario_id, estado: 'activo' }).update({ estado: 'abandonado', actualizado_en: fecha });
        await cerrarSesiones(t, usuario_id);
        await t('usuarios_roles').where({ usuario_id }).del();
        const usuario = await t('user').where({ id: usuario_id }).first('profile_id');
        if (usuario?.profile_id) await t('profile').where({ id: usuario.profile_id }).update({ name: null, last_name: null });
        await t('user').where({ id: usuario_id }).update({
          email: null, username: `anonimizado-${usuario_id}`, password_hash: null, access_token: null, status: 0,
        });
      });
      ctx.sso.disconnectUser?.(usuario_id, { code: 'ACCOUNT_DELETED', message: 'Cuenta dada de baja' });
    },

    async actualizarPerfil({ usuario_id, acepta_novedades, ...datos }) {
      const cliente = await this.asegurarCliente({ usuario_id });
      const cambios = { ...datos };
      if (acepta_novedades === false) cambios.acepta_novedades_en = null;
      else if (acepta_novedades === true && !cliente.acepta_novedades_en) cambios.acepta_novedades_en = ahoraIso(ctx);
      await ctx.knex('tienda_clientes').where({ id: cliente.id }).update(sellar(ctx, cambios));
      return porUsuario(usuario_id);
    },

    async actualizarDesdePanel({ id, datos }, { trx } = {}) {
      const t = db(trx);
      if (!(await t('tienda_clientes').where({ id }).first('id'))) throw noEncontrado();
      if (datos.lista_precio_id !== undefined && datos.lista_precio_id !== null
        && !(await t('tienda_listas_precios').where({ id: datos.lista_precio_id }).first('id'))) {
        throw errorValidacion({ lista_precio_id: 'La lista no existe' });
      }
      await t('tienda_clientes').where({ id }).update(sellar(ctx, datos));
      return t('tienda_clientes').where({ id }).first();
    },
  };
}
