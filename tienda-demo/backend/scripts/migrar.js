import { carpetasDe, cargarEnv, perfilDe } from '../src/entorno.js';
import { crearKnex, migrar } from '../src/base.js';

const perfil = perfilDe(cargarEnv());
const knex = crearKnex(carpetasDe(perfil).base);
try {
  const [, aplicadas] = await migrar(knex);
  console.log(`[demo] ${perfil}: ${aplicadas.length} migraciones aplicadas`);
} finally {
  await knex.destroy();
}
