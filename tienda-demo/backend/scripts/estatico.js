/** Ejecuta una acción del generador de HTML estático y termina. */
import { join } from 'node:path';
import { crearDemo } from '../src/app.js';
import { carpetasDe, cargarEnv, DIST, perfilDe } from '../src/entorno.js';

export async function conEstatico(accion) {
  const env = cargarEnv();
  const perfil = perfilDe(env);
  const carpetas = carpetasDe(perfil);
  const demo = crearDemo({ perfil, env, carpetas, swFile: join(DIST, 'sw.js') });
  try {
    await demo.tienda.listo;
    const resultado = await accion(demo.estatico);
    console.log(`[demo] ${carpetas.publico}: ${resultado.escritos} archivos escritos, ${resultado.borrados} borrados`);
    if (resultado.errores.length > 0) {
      console.error('[demo] errores del generador:', resultado.errores);
      process.exitCode = 1;
    }
  } finally {
    await demo.cerrar();
  }
}
