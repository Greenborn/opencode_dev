// Dueño: agente 3C. Funciones que el proyecto usa ANTES de crear la tienda (ver CONTRATO.md).
import { attachRolesPermissions, normalizeRbacConfig } from '@greenborn/express-greenborn-sso-back';
import { hashPassword, verificarPassword } from '../util/password.js';
import {
  anularTokensCuenta, asignarRol, cerrarSesiones, crearUsuario, marcarVerificado, normalizarEmail, usuarioPorEmail,
} from '../clientes/cuentas.js';

const LARGO_MINIMO_ADMIN = 10;

// Hash de relleno: un email inexistente tarda lo mismo que una contraseña errónea.
let relleno = null;
const hashRelleno = () => {
  if (relleno === null) relleno = hashPassword('contraseña-de-relleno');
  return relleno;
};

async function ingresar(email, password, { knex }) {
  if (typeof email !== 'string' || typeof password !== 'string') return null;
  const usuario = await usuarioPorEmail(knex, email);
  const hash = usuario?.password_hash;
  const coincide = await verificarPassword(password, typeof hash === 'string' ? hash : await hashRelleno());
  if (!usuario || typeof hash !== 'string' || !coincide || usuario.status !== 1) return null;
  const cliente = await knex('tienda_clientes').where({ usuario_id: usuario.id }).first('email_verificado_en');
  return cliente?.email_verificado_en ? usuario : null;
}

/**
 * Alta o vínculo desde el SSO (corre en cada petición autenticada por SSO, es
 * idempotente). Si la cuenta se registró acá y nunca se verificó, quien la creó
 * pudo no ser el dueño del email: se anulan contraseña, sesiones y datos.
 */
async function desdeSso(ssoUser, ctx) {
  const email = normalizarEmail(ssoUser.email);
  const { usuario, tomada } = await ctx.knex.transaction(async (trx) => {
    const existente = await usuarioPorEmail(trx, email);
    if (!existente) {
      const nombre = typeof ssoUser.name === 'string' && ssoUser.name !== '' ? ssoUser.name.slice(0, 100) : email.split('@')[0];
      const id = await crearUsuario(trx, { email, nombre });
      await asignarRol(trx, id, 'CLIENTE');
      await marcarVerificado(trx, id, email);
      return { usuario: await trx('user').where({ id }).first(), tomada: false };
    }
    const cliente = await trx('tienda_clientes').where({ usuario_id: existente.id }).first();
    // Sin fila de cliente es una cuenta del proyecto (no nació del registro público).
    const sinVerificar = Boolean(cliente) && !cliente.email_verificado_en;
    if (sinVerificar) {
      await trx('user').where({ id: existente.id }).update({ password_hash: null, access_token: null });
      await cerrarSesiones(trx, existente.id);
      await anularTokensCuenta(trx, existente.id);
      await trx('tienda_clientes').where({ id: cliente.id }).update({ nombre: null, apellido: null, telefono: null });
    }
    if (sinVerificar || !cliente) {
      await marcarVerificado(trx, existente.id, email);
      await asignarRol(trx, existente.id, 'CLIENTE');
    }
    return { usuario: await trx('user').where({ id: existente.id }).first(), tomada: sinVerificar };
  });
  if (tomada) ctx.socketRegistry?.disconnectUser(usuario.id, { code: 'SESSION_REVOKED', message: 'La sesión ya no es válida' });
  return attachRolesPermissions(ctx.knex, ctx.rbac ?? normalizeRbacConfig(true), usuario);
}

/** Opciones para `createSsoAuth` (login local por email, alta desde SSO sin toma de cuentas). */
export function opcionesSsoTienda({ knex, tokenTtlMs }) {
  if (typeof knex !== 'function') throw new Error('opcionesSsoTienda: knex es obligatorio');
  if (!Number.isSafeInteger(tokenTtlMs) || tokenTtlMs <= 0) {
    throw new Error('opcionesSsoTienda: tokenTtlMs es obligatorio (entero mayor que cero)');
  }
  return {
    knex,
    rbac: true,
    localLogin: { endpoint: '/login', passwordField: 'password_hash', tokenTtlMs, handler: ingresar },
    createUserFromSso: desdeSso,
  };
}

/** Primer administrador, por script y sin credenciales por defecto. */
export async function crearAdministrador({ knex, email, password }) {
  if (typeof knex !== 'function') throw new Error('crearAdministrador: knex es obligatorio');
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new Error('crearAdministrador: email inválido');
  if (typeof password !== 'string' || password.length < LARGO_MINIMO_ADMIN) {
    throw new Error(`crearAdministrador: la contraseña debe tener al menos ${LARGO_MINIMO_ADMIN} caracteres`);
  }
  const password_hash = await hashPassword(password);
  return knex.transaction(async (trx) => {
    const existente = await usuarioPorEmail(trx, email);
    let usuario_id;
    if (existente) {
      usuario_id = existente.id;
      await trx('user').where({ id: usuario_id }).update({ password_hash, status: 1 });
      await cerrarSesiones(trx, usuario_id);
      await anularTokensCuenta(trx, usuario_id);
    } else {
      usuario_id = await crearUsuario(trx, { email, nombre: 'Administrador', password_hash });
    }
    await marcarVerificado(trx, usuario_id, email);
    await asignarRol(trx, usuario_id, 'TIENDA_ADMIN');
    return { usuario_id, email: normalizarEmail(email), creado: !existente };
  });
}
