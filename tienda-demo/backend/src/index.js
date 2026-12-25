/** Servidor de la demo: `npm start` o `npm run dev`. */
import { join } from 'node:path';
import { crearDemo } from './app.js';
import { carpetasDe, cargarEnv, DIST, perfilDe, puerto, requerida } from './entorno.js';

const env = cargarEnv();
const perfil = perfilDe(env);
const demo = crearDemo({ perfil, env, carpetas: carpetasDe(perfil), swFile: join(DIST, 'sw.js') });
await demo.tienda.listo;
if (!(await demo.knex.schema.hasTable('tienda_productos'))) {
  throw new Error(`La base del perfil "${perfil}" no existe: ejecutá "npm run seed"`);
}

const escucha = puerto(env, 'PORT');
demo.app.listen(escucha, requerida(env, 'HOST'), () => {
  console.log(`[demo] perfil "${perfil}" en http://localhost:${escucha}`);
  demo.avisos.servidorIniciado({ modo_venta: demo.tienda.config.venta.modo, entorno: 'demo', puerto: escucha });
  demo.tienda.tareas.iniciar(); // incluye la pasada completa del HTML estático
});
