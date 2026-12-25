// Prueba de imagen en SwiftShader contra una referencia calculada por CPU. Uso: npm run test:visual [-- --mutar]
// --mutar altera un signo del shader de capa (solo en lo servido): la prueba tiene que fallar.
import { abrirChrome, servir, vigilar } from '../../bench/pagina/servidor.mjs';

const mutar = process.argv.includes('--mutar');
const ORIGINAL = 'e.x = 1.0 - e.x;';
const mutacion = {
  name: 'mutar-shader',
  transform(codigo, id) {
    if (!id.split('?')[0].endsWith('/src/webgl2/shaders.js')) return null;
    if (!codigo.includes(ORIGINAL)) throw new Error('--mutar: no se encontró la línea a alterar en shaders.js');
    return codigo.replace(ORIGINAL, 'e.x = 1.0 + e.x;');
  },
};

let servidor = null, navegador = null;
try {
  servidor = await servir('', mutar ? [mutacion] : []);
  navegador = await abrirChrome(['--use-angle=swiftshader', '--enable-unsafe-swiftshader']);
  const pagina = await navegador.newPage();
  const errores = vigilar(pagina);
  await pagina.goto(`${servidor.url}/test/visual/index.html`);
  await pagina.waitForFunction(() => typeof window.probar === 'function', null, { timeout: 30000 });
  const { casos, gpu } = await pagina.evaluate(() => window.probar());
  console.log(`GPU: ${gpu}${mutar ? '  (shader mutado a propósito)' : ''}\n`);
  let fallas = 0;
  for (const c of casos) {
    if (c.falla) fallas++;
    const primero = c.primero === null ? '' : ` primero ${c.primero}`;
    console.log(`${c.falla ? 'FALLA' : 'ok   '} ${c.nombre.padEnd(58)} distintos ${c.distintos}/${c.total} ${c.detalle}${primero}`);
  }
  for (const e of errores) console.log(`error de la página: ${e}`);
  console.log(`\n${casos.length} comprobaciones, ${fallas} fallas, ${errores.length} errores de página`);
  if (fallas || errores.length || casos.length === 0) process.exitCode = 1;
} finally {
  await navegador?.close();
  await servidor?.cerrar();
}
