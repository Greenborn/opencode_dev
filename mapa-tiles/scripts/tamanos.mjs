// Tamaño minificado y gzip de cada subpath empaquetado por separado, contra scripts/tamanos.json (bytes gzip).
// Sale con código 1 si alguno supera su presupuesto o si el tree-shaking no funciona.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(raiz + 'package.json', 'utf8'));
const presupuestos = JSON.parse(readFileSync(raiz + 'scripts/tamanos.json', 'utf8'));
const N = '@greenborn/mapa-tiles';

async function empaquetar(codigo) {
  const VIRTUAL = '\0entrada';
  const salida = await build({
    root: raiz, configFile: false, logLevel: 'error',
    plugins: [{
      name: 'entrada', enforce: 'pre',
      resolveId(id) {
        if (id === 'entrada-virtual') return VIRTUAL;
        // Los subpaths salen de `exports`, como en un proyecto consumidor.
        if (id === N || id.startsWith(N + '/')) return raiz + pkg.exports['.' + id.slice(N.length)].slice(2);
      },
      load(id) { if (id === VIRTUAL) return codigo; },
    }],
    build: { write: false, minify: true, target: 'es2022', rollupOptions: { input: 'entrada-virtual', output: { format: 'es' }, preserveEntrySignatures: 'strict' } },
  });
  const texto = salida.output.filter(o => o.type === 'chunk').map(o => o.code).join('');
  return { min: Buffer.byteLength(texto), gzip: gzipSync(texto, { level: 9 }).length };
}

const casos = Object.keys(pkg.exports).filter(s => s !== './package.json').map(s => {
  const origen = N + s.slice(1);
  return [s, s.endsWith('/worker') ? `import '${origen}';` : `export * from '${origen}';`];
});
casos.push(['uso mínimo ortogonal',
  `export { crearMapa, crearCamara } from '${N}'; export { ortogonal } from '${N}/proyecciones'; export { cargarAtlas } from '${N}/atlas'; export { crearRenderizadorWebGL2 } from '${N}/webgl2';`]);

let fallas = 0;
for (const [nombre, codigo] of casos) {
  const { min, gzip } = await empaquetar(codigo);
  const tope = presupuestos[nombre];
  if (tope === undefined) throw new Error(`Falta el presupuesto de "${nombre}" en scripts/tamanos.json`);
  const bien = gzip <= tope;
  if (!bien) fallas++;
  console.log(`${bien ? 'ok   ' : 'FALLA'} ${nombre.padEnd(22)} min ${String(min).padStart(6)}  gzip ${String(gzip).padStart(6)} / ${tope}`);
}
// Importar sin usar nada tiene que dejar un paquete vacío (salvo los workers).
const { min } = await empaquetar(casos.filter(([s]) => s.startsWith('.') && !s.endsWith('/worker')).map(([s]) => `import '${N + s.slice(1)}';`).join(''));
console.log(`${min <= 1 ? 'ok   ' : 'FALLA'} imports sin uso: ${min} bytes`);
if (min > 1) fallas++;
if (fallas) process.exitCode = 1;
