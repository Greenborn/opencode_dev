#!/usr/bin/env node
// Uso: npx greenborn-pwa-icons <icono.svg|png> [dirSalida=public] [--bg=#ffffff]
// Requiere `sharp` instalado en el proyecto (npm i -D sharp). Genera pwa-192x192.png, pwa-512x512.png y
// variantes -maskable (ícono al 80% sobre fondo sólido, zona segura).
import { resolve } from 'node:path'
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const bg = (process.argv.find((a) => a.startsWith('--bg=')) || '--bg=#ffffff').slice(5)
if (!args[0]) { console.error('Uso: greenborn-pwa-icons <icono.svg> [dirSalida] [--bg=#hex]'); process.exit(1) }
let sharp
try { sharp = (await import(resolve(process.cwd(), 'node_modules/sharp/lib/index.js'))).default } catch {
  try { sharp = (await import('sharp')).default } catch { console.error('Falta sharp: npm i -D sharp'); process.exit(1) }
}
const out = resolve(args[1] || 'public')
for (const s of [192, 512]) {
  await sharp(args[0], { density: 384 }).resize(s, s, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(`${out}/pwa-${s}x${s}.png`)
  const i = Math.round(s * 0.8)
  const inner = await sharp(args[0], { density: 384 }).resize(i, i, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
  await sharp({ create: { width: s, height: s, channels: 4, background: bg } }).composite([{ input: inner, gravity: 'center' }]).png().toFile(`${out}/pwa-${s}x${s}-maskable.png`)
}
console.log('Íconos generados en', out)
