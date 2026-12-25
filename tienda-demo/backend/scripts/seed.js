/** Migra y carga el perfil. `--reiniciar` borra antes los datos y el HTML de ese perfil. */
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { carpetasDe, cargarEnv, DIST, perfilDe, requerida } from '../src/entorno.js';
import { crearKnex, migrar } from '../src/base.js';
import { crearDemo } from '../src/app.js';
import { sembrar } from '../src/sembrar.js';

const env = cargarEnv();
const perfil = perfilDe(env);
const carpetas = carpetasDe(perfil);
if (process.argv.includes('--reiniciar')) {
  await rm(carpetas.datos, { recursive: true, force: true });
  await rm(carpetas.publico, { recursive: true, force: true });
}

const knex = crearKnex(carpetas.base);
try {
  await migrar(knex);
} finally {
  await knex.destroy();
}
const demo = crearDemo({ perfil, env, carpetas, swFile: join(DIST, 'sw.js') });
try {
  await demo.tienda.listo;
  const admin = { email: requerida(env, 'ADMIN_EMAIL'), password: requerida(env, 'ADMIN_PASSWORD') };
  const cargado = await sembrar({ demo, perfil, admin });
  console.log(cargado
    ? `[demo] ${perfil}: datos cargados. Administrador: ${admin.email} (contraseña en backend/.env)`
    : `[demo] ${perfil}: la base ya tiene productos; usá "npm run seed -- --reiniciar"`);
} finally {
  await demo.cerrar();
}
