export const TABLAS = { fuentes: 'fuentes', variantes: 'fuentes_variantes' };

/**
 * Factory de migración Knex idempotente. El nombre y el timestamp del archivo los decide el proyecto.
 * Con `recurso` también agrega sus cinco permisos a la tabla de permisos del RBAC (ver README).
 */
export function createFuentesMigration({ tablas = {}, recurso, permisosTabla = 'permisos' } = {}) {
  const t = { ...TABLAS, ...tablas };
  const permisos = recurso === undefined ? [] : permisosDe(recurso);
  return {
    async up(knex) {
      if (!(await knex.schema.hasTable(t.fuentes))) {
        await knex.schema.createTable(t.fuentes, (c) => {
          c.increments('id').primary();
          c.string('nombre', 200).notNullable().index();
          c.string('autor', 200).nullable();
          c.string('licencia', 255).nullable();
          c.string('categoria', 150).nullable().index();
          c.string('etiquetas', 500).nullable();
          c.boolean('activa').notNullable().defaultTo(true);
          c.integer('cantidad_variantes').notNullable().defaultTo(0);
          c.string('vista', 60).nullable(); // archivo de imagen dentro de la carpeta de la fuente
          c.string('origen', 30).notNullable(); // 'manual' | 'dafont'
          c.string('origen_id', 150).nullable();
          c.text('metadatos', 'mediumtext').nullable(); // registro original del catálogo importado
          c.timestamp('creada_en').notNullable().defaultTo(knex.fn.now());
          c.timestamp('actualizada_en').notNullable().defaultTo(knex.fn.now());
          c.unique(['origen', 'origen_id']);
        });
      }
      if (!(await knex.schema.hasTable(t.variantes))) {
        await knex.schema.createTable(t.variantes, (c) => {
          c.increments('id').primary();
          c.integer('fuente_id').unsigned().notNullable().references('id').inTable(t.fuentes).index();
          c.string('familia', 190).notNullable(); // nombre CSS: único junto con peso y estilo
          c.integer('peso').notNullable();
          c.string('estilo', 10).notNullable();
          c.string('variante', 120).notNullable();
          c.string('familia_original', 120).notNullable();
          c.string('formato', 5).notNullable();
          c.string('archivo', 80).notNullable();
          c.string('nombre_original', 255).notNullable();
          c.integer('bytes').notNullable();
          c.string('hash', 64).notNullable();
          c.unique(['familia', 'peso', 'estilo']);
        });
      }
      for (const nombre of permisos) {
        if (!(await knex(permisosTabla).where({ nombre }).first())) await knex(permisosTabla).insert({ nombre });
      }
    },
    // No borra los permisos: pueden estar asignados a roles.
    async down(knex) {
      await knex.schema.dropTableIfExists(t.variantes);
      await knex.schema.dropTableIfExists(t.fuentes);
    },
  };
}

/** Nombres de permiso que exige el router: `<recurso>.<accion>`, la convención de docs/CRUD_RBAC.md. */
export const permisosDe = (recurso) => ['listar', 'ver', 'crear', 'editar', 'eliminar'].map((a) => `${recurso}.${a}`);
