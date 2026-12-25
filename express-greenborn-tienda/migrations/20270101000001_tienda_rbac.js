import { PERMISOS, ROLES } from '../src/permisos.js';

async function crearSiFalta(knex, tabla, definir) {
  if (!(await knex.schema.hasTable(tabla))) await knex.schema.createTable(tabla, definir);
}

/** Inserta por nombre si falta y devuelve el id. */
async function asegurar(knex, tabla, fila) {
  const existente = await knex(tabla).where({ nombre: fila.nombre }).first();
  if (existente) return existente.id;
  const datos = (await knex.schema.hasColumn(tabla, 'descripcion')) ? fila : { nombre: fila.nombre };
  const [insertado] = await knex(tabla).insert(datos).returning('id');
  return insertado?.id ?? insertado;
}

export async function up(knex) {
  const catalogo = (t) => {
    t.increments('id').primary();
    t.string('nombre', 100).notNullable().unique();
    t.string('descripcion', 255).nullable();
  };
  await crearSiFalta(knex, 'roles', catalogo);
  await crearSiFalta(knex, 'permisos', catalogo);
  await crearSiFalta(knex, 'usuarios_roles', (t) => {
    t.integer('usuario_id').notNullable();
    t.integer('rol_id').notNullable().references('id').inTable('roles').onDelete('CASCADE');
    t.primary(['usuario_id', 'rol_id']);
  });
  await crearSiFalta(knex, 'roles_permisos', (t) => {
    t.integer('rol_id').notNullable().references('id').inTable('roles').onDelete('CASCADE');
    t.integer('permiso_id').notNullable().references('id').inTable('permisos').onDelete('CASCADE');
    t.primary(['rol_id', 'permiso_id']);
  });

  const roles = new Map();
  for (const { nombre, descripcion } of ROLES) roles.set(nombre, await asegurar(knex, 'roles', { nombre, descripcion }));
  const permisos = new Map();
  for (const nombre of PERMISOS) permisos.set(nombre, await asegurar(knex, 'permisos', { nombre }));

  for (const rol of ROLES) {
    for (const permiso of rol.permisos) {
      const fila = { rol_id: roles.get(rol.nombre), permiso_id: permisos.get(permiso) };
      if (!(await knex('roles_permisos').where(fila).first())) await knex('roles_permisos').insert(fila);
    }
  }
}

// Las tablas RBAC pueden ser compartidas con el proyecto: nunca se borran.
export async function down() {
  console.warn('[tienda] down de RBAC omitido: las tablas roles/permisos pueden ser del proyecto.');
}
