// Permisos de avisos fallidos para bases que ya habían corrido la migración de RBAC.
const PERMISOS = ['tienda_avisos.ver', 'tienda_avisos.reintentar'];

async function asegurar(knex, nombre) {
  const existente = await knex('permisos').where({ nombre }).first();
  if (existente) return existente.id;
  const [insertado] = await knex('permisos').insert({ nombre }).returning('id');
  return insertado?.id ?? insertado;
}

export async function up(knex) {
  const rol = await knex('roles').where({ nombre: 'TIENDA_ADMIN' }).first();
  for (const nombre of PERMISOS) {
    const permiso_id = await asegurar(knex, nombre);
    if (!rol) continue;
    const fila = { rol_id: rol.id, permiso_id };
    if (!(await knex('roles_permisos').where(fila).first())) await knex('roles_permisos').insert(fila);
  }
}

// Las tablas RBAC pueden ser compartidas con el proyecto: no se borra nada.
export async function down() {
  console.warn('[tienda] down de permisos de avisos omitido: las tablas RBAC pueden ser del proyecto.');
}
