/**
 * Operaciones sobre las tablas de `sso-back` (`user`, `profile`, `user_tokens`,
 * `usuarios_roles`) y `tienda_clientes`. Reciben `db` (knex o trx) porque se
 * usan también antes de crear la tienda (`servicios/sso.js`).
 */
export const normalizarEmail = (email) => String(email).trim().toLowerCase();

const ahora = () => new Date().toISOString();

export const usuarioPorEmail = (db, email) => db('user').whereRaw('lower(email) = ?', [normalizarEmail(email)]).first();

export async function asignarRol(db, usuario_id, nombre) {
  const rol = await db('roles').where({ nombre }).first('id');
  if (!rol) throw new Error(`[tienda] falta el rol ${nombre}: ejecutar las migraciones`);
  const fila = { usuario_id, rol_id: rol.id };
  if (!(await db('usuarios_roles').where(fila).first())) await db('usuarios_roles').insert(fila);
}

export async function crearUsuario(db, { email, nombre, password_hash = null }) {
  const correo = normalizarEmail(email);
  const [perfil] = await db('profile').insert({ name: nombre, last_name: '' }).returning('id');
  const [usuario] = await db('user')
    .insert({ email: correo, username: correo, password_hash, profile_id: perfil.id, status: 1, created_at: ahora() })
    .returning('id');
  return usuario.id;
}

export async function insertarCliente(db, usuario_id, datos = {}, fecha = ahora()) {
  await db('tienda_clientes')
    .insert({ usuario_id, ...datos, creado_en: fecha, actualizado_en: fecha })
    .onConflict('usuario_id').ignore();
  return db('tienda_clientes').where({ usuario_id }).first();
}

export const cerrarSesiones = (db, usuario_id) => db('user_tokens').where({ user_id: usuario_id }).update({ is_active: false });

export const anularTokensCuenta = (db, usuario_id, tipo) => {
  const consulta = db('tienda_tokens_cuenta').where({ usuario_id }).whereNull('usado_en');
  if (tipo !== undefined) consulta.where({ tipo });
  return consulta.update({ usado_en: ahora() });
};

/** Marca el email como verificado y recién entonces asocia los pedidos de invitado. */
export async function marcarVerificado(db, usuario_id, email, fecha = ahora()) {
  await insertarCliente(db, usuario_id, {}, fecha);
  await db('tienda_clientes').where({ usuario_id }).whereNull('email_verificado_en')
    .update({ email_verificado_en: fecha, actualizado_en: fecha });
  await db('tienda_pedidos').whereNull('usuario_id').whereRaw('lower(email) = ?', [normalizarEmail(email)])
    .update({ usuario_id, actualizado_en: fecha });
}
