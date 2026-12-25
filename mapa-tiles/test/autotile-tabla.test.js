import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOB_47 } from '@greenborn/mapa-tiles/autotile';

test('BLOB_47 tiene las 47 máscaras canónicas', () => {
  assert.equal(BLOB_47.length, 47);
  assert.equal(BLOB_47[0], 0);
  assert.equal(BLOB_47[46], 255);
});
