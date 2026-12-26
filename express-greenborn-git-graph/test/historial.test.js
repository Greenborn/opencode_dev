import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { createGitGraphRouter, leerHistorial, raizRepositorio } from '../src/index.js'

let dir
const git = (...args) => execFileSync('git', ['-c', 'user.name=Prueba', '-c', 'user.email=prueba@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: dir })

before(() => {
  dir = mkdtempSync(join(tmpdir(), 'git-graph-'))
  git('init', '-q', '-b', 'main')
  git('commit', '-q', '--allow-empty', '-m', 'inicial, con | y "comillas"')
  git('checkout', '-q', '-b', 'feature/x')
  git('commit', '-q', '--allow-empty', '-m', 'rama')
  git('checkout', '-q', 'main')
  git('merge', '-q', '--no-ff', 'feature/x', '-m', 'merge')
  git('tag', 'v1')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main')
})
after(() => rmSync(dir, { recursive: true, force: true }))

test('lee commits, padres y referencias', async () => {
  const h = await leerHistorial(dir, { maxCount: 10 })
  assert.equal(h.total, 3)
  const merge = h.commits[0]
  assert.equal(merge.parents.length, 2)
  assert.equal(merge.isHead, true)
  assert.deepEqual(merge.branches, ['main'])
  assert.deepEqual(merge.remotes, ['origin/main'])
  assert.deepEqual(merge.tags, ['v1'])
  assert.deepEqual(h.remotes, ['origin/main'])
  assert.deepEqual(h.branches.find((b) => b.isCurrent), { name: 'main', isCurrent: true })
  assert.equal(h.commits.at(-1).message, 'inicial, con | y "comillas"')
})

test('valida maxCount y detecta directorios sin repositorio', async () => {
  await assert.rejects(leerHistorial(dir, { maxCount: 0 }), { status: 400 })
  await assert.rejects(leerHistorial(dir), { status: 400 })
  assert.equal(await raizRepositorio(tmpdir()), null)
})

test('router: responde el historial y los errores', async () => {
  const app = express()
  app.use(express.json())
  app.use('/g', createGitGraphRouter({ resolverDirectorio: async () => dir }))
  const server = app.listen(0)
  const pedir = (body) => fetch(`http://127.0.0.1:${server.address().port}/g`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  try {
    const ok = await pedir({ maxCount: 2 })
    assert.equal(ok.status, 200)
    assert.equal((await ok.json()).commits.length, 2)
    const mal = await pedir({})
    assert.equal(mal.status, 400)
    assert.equal((await mal.json()).success, false)
  } finally {
    server.close()
  }
})
