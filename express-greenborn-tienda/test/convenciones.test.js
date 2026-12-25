import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const archivos = ['src', 'migrations'].flatMap((d) => readdirSync(join(raiz, d), { recursive: true }).map((f) => join(d, f)));

test('sin TypeScript, alert, catch vacío, v-html ni NOW()', () => {
  assert.deepEqual(archivos.filter((a) => a.endsWith('.ts')), []);
  const prohibido = [/\balert\(/, /catch\s*(\([^)]*\))?\s*\{\s*(\/\*[\s\S]*?\*\/\s*|\/\/[^\n]*\n\s*)*\}/, /v-html/, /\bNOW\(\)/i, /\.catch\(\(\)\s*=>\s*(\{\s*\}|null|undefined)\)/];
  for (const archivo of archivos.filter((a) => a.endsWith('.js'))) {
    // Se ignoran los comentarios de línea y de bloque para NOW() en la documentación.
    const codigo = readFileSync(join(raiz, archivo), 'utf8').replace(/\/\*\*?[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const patron of prohibido) assert.doesNotMatch(codigo, patron, `${archivo}: ${patron}`);
  }
});
