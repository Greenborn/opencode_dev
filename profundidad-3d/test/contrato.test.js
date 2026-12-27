import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTRATO, importar, tareaPendiente } from './ayudas/contrato.js';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(raiz + 'package.json', 'utf8'));
const fuentes = readdirSync(raiz + 'src', { recursive: true }).filter(f => f.endsWith('.js')).map(f => f.replaceAll('\\', '/'));
const leer = f => readFileSync(`${raiz}src/${f}`, 'utf8');
// Orígenes de import/export estáticos, `import 'x'` e import() con literal. Los tipos de JSDoc no cuentan.
const origenes = f => {
  const codigo = leer(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  return [...codigo.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm)].map(m => m[1]);
};

test('el contrato cubre todos los subpaths de package.json', () => {
  assert.deepEqual(Object.keys(pkg.exports).filter(s => s !== './package.json').sort(), Object.keys(CONTRATO).sort());
});

for (const [subpath, nombres] of Object.entries(CONTRATO)) {
  test(`${subpath}: se importa en Node sin DOM y exporta lo acordado`, async () => {
    assert.equal(typeof globalThis.document, 'undefined');
    const modulo = await importar(subpath);
    assert.deepEqual(Object.keys(modulo).sort(), [...nombres].sort());
  });
}

test('lo no implementado lanza un error claro, no finge funcionar', async () => {
  for (const subpath of Object.keys(CONTRATO)) {
    const modulo = await importar(subpath);
    for (const [nombre, valor] of Object.entries(modulo)) {
      const tarea = tareaPendiente(valor);
      if (!tarea) continue;
      // async: también captura los rechazos de las funciones asíncronas.
      await assert.rejects(async () => valor({}, {}), e => e.codigo === 'NO_IMPLEMENTADO' && e.message.includes(tarea), `${subpath} ${nombre}`);
    }
  }
});

test('sin dependencias en runtime; three no se importa nunca', () => {
  assert.equal(pkg.dependencies, undefined);
  for (const f of fuentes) {
    for (const origen of origenes(f)) {
      if (origen.startsWith('.')) continue;
      assert.ok(f.startsWith('visor/') && /^@greenborn\/controles-juego(\/three)?$/.test(origen), `${f} importa ${origen}`);
    }
  }
});

test('cada módulo importa solo lo permitido', () => {
  // PLAN_PROFUNDIDAD_3D.md, sección 4. Zona: la carpeta, o el nombre del archivo en la raíz de src/.
  const zona = f => (f.includes('/') ? f.split('/')[0] : f);
  const puras = ['nucleo', 'bordes', 'sintetico', 'registro', 'estereo', 'malla', 'exportar'];
  const permitidas = {
    'index.js': ['nucleo', 'procesar.js'],
    'procesar.js': puras,
    nucleo: [],
    worker: ['nucleo', 'procesar.js'],
    visor: ['nucleo', 'three'],
  };
  for (const f of fuentes) {
    const propia = zona(f);
    const admitidas = Object.hasOwn(permitidas, propia) ? permitidas[propia] : ['nucleo'];
    for (const origen of origenes(f).filter(o => o.startsWith('.'))) {
      const destino = posix.join(posix.dirname(f), origen);
      assert.ok(zona(destino) === propia || admitidas.includes(zona(destino)), `${f} no puede importar ${origen}`);
    }
  }
});

test('nada de Math.random, alert ni catch sin variable en src/', () => {
  for (const f of fuentes) assert.doesNotMatch(leer(f), /Math\.random|\balert\s*\(|\bcatch\s*\{/, f);
});
