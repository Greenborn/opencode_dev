import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONTRATO, importar, tareaPendiente } from './ayudas/contrato.js';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(raiz + 'package.json', 'utf8'));
const fuentes = readdirSync(raiz + 'src', { recursive: true }).filter(f => f.endsWith('.js'));

test('el contrato cubre todos los subpaths de package.json', () => {
  assert.deepEqual(Object.keys(pkg.exports).filter(s => s !== './package.json').sort(), Object.keys(CONTRATO).sort());
});

for (const [subpath, nombres] of Object.entries(CONTRATO)) {
  test(`${subpath}: se importa en Node y exporta lo acordado`, async () => {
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

test('sin dependencias en runtime y solo imports relativos', () => {
  assert.equal(pkg.dependencies, undefined);
  for (const f of fuentes) {
    const texto = readFileSync(`${raiz}src/${f}`, 'utf8');
    for (const [, origen] of texto.matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)) assert.match(origen, /^\.\.?\//, `${f} importa ${origen}`);
  }
});

test('cada módulo importa solo lo permitido', () => {
  // Dependencias entre carpetas (PLAN_MAPA_TILES.md, sección 4). El resto se recibe por parámetro.
  const permitidas = { sprites: ['nucleo', 'webgl2'], luz: ['nucleo', 'webgl2'] };
  for (const f of fuentes) {
    const carpeta = f.split(/[\\/]/)[0];
    if (carpeta === 'index.js') continue;
    const texto = readFileSync(`${raiz}src/${f}`, 'utf8');
    for (const [, destino] of texto.matchAll(/'\.\.\/([\w-]+)\//g)) {
      assert.ok((permitidas[carpeta] ?? ['nucleo']).includes(destino), `${f} no puede importar de ${destino}/`);
    }
  }
});
