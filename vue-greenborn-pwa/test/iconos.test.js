import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { generarIcono, generarIconos, TIPOS_ICONO } from '@greenborn/vue-greenborn-pwa/iconos'

const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="30" fill="#f00"/></svg>')
const pixel = async (buffer) => [...(await sharp(buffer).ensureAlpha().raw().toBuffer()).subarray(0, 4)]

test('genera todos los tipos con su tamaño y fondo', async () => {
  const iconos = await generarIconos({ entrada: svg, fondo: '#0000ff', tipos: TIPOS_ICONO })
  assert.equal(iconos.length, 5)
  for (const i of iconos) {
    const meta = await sharp(i.buffer).metadata()
    assert.deepEqual([meta.width, meta.height, meta.format], [i.tamano, i.tamano, 'png'])
    const [r, g, b, a] = await pixel(i.buffer)
    if (i.proposito === 'any') assert.equal(a, 0)
    else assert.deepEqual([r, g, b, a], [0, 0, 255, 255])
  }
  assert.equal((await sharp(iconos[4].buffer).metadata()).hasAlpha, false)
})

test('valida entrada y tipo', async () => {
  await assert.rejects(generarIcono({ tipo: '192' }), /entrada/)
  await assert.rejects(generarIcono({ entrada: svg, tipo: '999' }), /desconocido/)
})

test('la CLI sigue generando los 4 íconos', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pwa-'))
  try {
    const { writeFile } = await import('node:fs/promises')
    await writeFile(join(dir, 'i.svg'), svg)
    const cli = fileURLToPath(new URL('../bin/icons.mjs', import.meta.url))
    await promisify(execFile)(process.execPath, [cli, join(dir, 'i.svg'), join(dir, 'out'), '--bg=#00ff00'], { cwd: fileURLToPath(new URL('..', import.meta.url)) })
    assert.deepEqual((await readdir(join(dir, 'out'))).sort(), ['pwa-192x192-maskable.png', 'pwa-192x192.png', 'pwa-512x512-maskable.png', 'pwa-512x512.png'])
    assert.deepEqual(await pixel(await readFile(join(dir, 'out', 'pwa-192x192-maskable.png'))), [0, 255, 0, 255])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
