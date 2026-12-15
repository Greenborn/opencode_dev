import { validarCamposExtra } from './bots.js';

/**
 * Crea la factory de migración de la tabla de bots. El timestamp y el nombre
 * del archivo los decide cada proyecto; el paquete solo expone `up` y `down`.
 *
 * Idempotente: si la tabla existe, `up` no hace nada (salvo agregar columnas
 * extra que falten, para que un proyecto pueda sumar flags sin recrear la tabla).
 *
 * @param {Object} [opciones]
 * @param {string} [opciones.tabla='telegram_bot']
 * @param {string} [opciones.columnaId='id']
 * @param {Array<{name: string, default?: boolean}>} [opciones.camposExtra=[]]
 * @returns {{ up: (knex: any) => Promise<void>, down: (knex: any) => Promise<void> }}
 */
export function createTelegramBotsMigration({ tabla = 'telegram_bot', columnaId = 'id', camposExtra = [] } = {}) {
  if (typeof tabla !== 'string' || !tabla.trim()) throw new Error('createTelegramBotsMigration: tabla inválida');
  const extras = validarCamposExtra(camposExtra);

  return {
    async up(knex) {
      const existe = await knex.schema.hasTable(tabla);
      if (!existe) {
        await knex.schema.createTable(tabla, (table) => {
          table.increments(columnaId).primary();
          table.string('nombre', 100).notNullable();
          table.string('bot_token', 512).notNullable();
          // IDs de chat separados por coma. Ej: 123456789,-1001234567890
          table.text('chat_ids').nullable();
          table.string('api_base', 255).notNullable().defaultTo('https://api.telegram.org');
          table.boolean('activo').notNullable().defaultTo(true);
          table.datetime('creado_el').notNullable().defaultTo(knex.fn.now());
          table.datetime('modificado_el').notNullable().defaultTo(knex.fn.now());
          table.index('activo');
          for (const campo of extras) {
            table.boolean(campo.name).notNullable().defaultTo(campo.default);
          }
        });
        return;
      }

      // La tabla ya existe: agregar solo las columnas extra que falten.
      for (const campo of extras) {
        const tiene = await knex.schema.hasColumn(tabla, campo.name);
        if (!tiene) {
          await knex.schema.alterTable(tabla, (table) => {
            table.boolean(campo.name).notNullable().defaultTo(campo.default);
          });
        }
      }
    },

    async down(knex) {
      await knex.schema.dropTableIfExists(tabla);
    },
  };
}
