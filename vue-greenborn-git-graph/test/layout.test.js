import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeLayout } from '../src/layout.js'

test('un merge abre un segundo carril que se cierra en el ancestro común', () => {
  const { rows, laneCount } = computeLayout([
    { hash: 'm', parents: ['a', 'b'] },
    { hash: 'b', parents: ['a'] },
    { hash: 'a', parents: [] },
  ])
  assert.equal(laneCount, 2)
  assert.deepEqual(rows.map((r) => r.lane), [0, 1, 0])
  assert.equal(rows[0].outEdges.length, 2)
})

test('historial vacío', () => {
  assert.deepEqual(computeLayout([]), { rows: [], laneCount: 1 })
})
