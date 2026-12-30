import test from 'node:test'
import assert from 'node:assert/strict'
import { archivosSoltados, traeArchivos } from '../src/soltar.js'

const item = (archivo, carpeta = false) => ({ kind: 'file', getAsFile: () => archivo, webkitGetAsEntry: () => ({ isDirectory: carpeta }) })

test('solo cuenta un arrastre con archivos', () => {
  assert.equal(traeArchivos({ types: ['Files'] }), true)
  assert.equal(traeArchivos({ types: ['text/plain', 'text/uri-list'] }), false)
  assert.equal(traeArchivos(null), false)
})

test('descarta carpetas y texto', () => {
  const dt = { items: [item('a'), item('dir', true), { kind: 'string' }, item('b')] }
  assert.deepEqual(archivosSoltados(dt), ['a', 'b'])
  assert.deepEqual(archivosSoltados({ files: ['c'] }), ['c'])
})

test('admite navegadores sin webkitGetAsEntry e ignora archivos nulos', () => {
  const dt = { items: [{ kind: 'file', getAsFile: () => 'a' }, { kind: 'file', getAsFile: () => null }] }
  assert.deepEqual(archivosSoltados(dt), ['a'])
  assert.deepEqual(archivosSoltados({}), [])
})
