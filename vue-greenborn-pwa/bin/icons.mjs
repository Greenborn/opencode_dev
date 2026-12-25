#!/usr/bin/env node
// Uso: npx greenborn-pwa-icons <icono.svg|png> [dirSalida=public] [--bg=#ffffff]
// Requiere `sharp` instalado en el proyecto (npm i -D sharp). Genera pwa-192x192.png, pwa-512x512.png y
// variantes -maskable (ícono al 80% sobre fondo sólido, zona segura).
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { guardarIconos } from '../dist/iconos.js'

const argv = process.argv.slice(2)
const args = argv.filter((a) => !a.startsWith('--'))
let fondo = '#ffffff'
const argFondo = argv.find((a) => a.startsWith('--bg='))
if (argFondo) fondo = argFondo.slice(5)
if (!args[0]) { console.error('Uso: greenborn-pwa-icons <icono.svg> [dirSalida] [--bg=#hex]'); process.exit(1) }

async function cargarSharp() {
  try {
    return (await import(pathToFileURL(resolve(process.cwd(), 'node_modules/sharp/lib/index.js')).href)).default
  } catch (e) {
    // Esperado si el sharp del proyecto no está en esa ruta: se prueba la resolución normal.
    console.log('sharp no encontrado en node_modules del proyecto:', e.code)
  }
  try {
    return (await import('sharp')).default
  } catch (e) {
    console.error('Falta sharp: npm i -D sharp', e.message)
    process.exit(1)
  }
}

let dirSalida = 'public'
if (args[1]) dirSalida = args[1]
const salida = resolve(dirSalida)
await guardarIconos({ entrada: args[0], salida, fondo, sharp: await cargarSharp() })
console.log('Íconos generados en', salida)
