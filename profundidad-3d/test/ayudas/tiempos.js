// Topes de tiempo de las pruebas. Son absolutos y dependen del equipo: el workflow de publicación los omite con
// PROFUNDIDAD_SIN_TOPES_DE_TIEMPO=1 (la prueba corre igual y la medida queda informada). Sin la variable se exigen.
import assert from 'node:assert/strict';

const VARIABLE = 'PROFUNDIDAD_SIN_TOPES_DE_TIEMPO';

/** Falla si `ms` no es menor que `tope`; con la variable en '1' solo informa que no se exigió. */
export function exigirTiempo(t, ms, tope) {
  assert.ok(Number.isFinite(ms) && ms >= 0, `tiempo inválido: ${ms}`);
  const medida = `${ms.toFixed(1)} ms, tope ${tope} ms`;
  if (process.env[VARIABLE] === '1') {
    t.diagnostic(`tope de tiempo NO exigido (${VARIABLE}=1): ${medida}`);
    return;
  }
  assert.ok(ms < tope, medida);
}
