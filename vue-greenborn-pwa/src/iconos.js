// Generación de íconos PWA desde Node (la usa también la CLI greenborn-pwa-icons). `sharp` es peer opcional.

const TRANSPARENTE = { r: 0, g: 0, b: 0, alpha: 0 }
const DEFINICIONES = {
  '192': { archivo: 'pwa-192x192.png', tamano: 192, proposito: 'any' },
  '512': { archivo: 'pwa-512x512.png', tamano: 512, proposito: 'any' },
  '192-maskable': { archivo: 'pwa-192x192-maskable.png', tamano: 192, proposito: 'maskable' },
  '512-maskable': { archivo: 'pwa-512x512-maskable.png', tamano: 512, proposito: 'maskable' },
  'apple-180': { archivo: 'apple-touch-icon.png', tamano: 180, proposito: 'apple' },
}

/** Los 4 íconos que espera el manifest por defecto (los que genera la CLI). */
export const TIPOS_ICONO_BASE = Object.freeze(['192', '512', '192-maskable', '512-maskable'])
/** Todos los tipos, incluido el ícono opaco de 180 px para iOS. */
export const TIPOS_ICONO = Object.freeze([...TIPOS_ICONO_BASE, 'apple-180'])

async function cargarSharp(sharp) {
  if (sharp) return sharp
  return (await import('sharp')).default
}

/**
 * Genera un ícono. entrada: ruta o Buffer (svg, png, ...). fondo: color de los maskable y del de iOS.
 * Devuelve { tipo, archivo, tamano, proposito, buffer } (PNG).
 */
export async function generarIcono({ entrada, tipo, fondo = '#ffffff', sharp } = {}) {
  if (!entrada) throw new Error('generarIcono: falta "entrada" (ruta o Buffer de la imagen)')
  if (!Object.hasOwn(DEFINICIONES, tipo)) {
    throw new Error(`generarIcono: tipo de ícono desconocido "${tipo}" (válidos: ${TIPOS_ICONO.join(', ')})`)
  }
  const procesar = await cargarSharp(sharp)
  const def = DEFINICIONES[tipo]
  const s = def.tamano
  const ajustar = (lado) => procesar(entrada, { density: 384 })
    .resize(lado, lado, { fit: 'contain', background: TRANSPARENTE })
    .png()

  let buffer
  if (def.proposito === 'any') {
    buffer = await ajustar(s).toBuffer()
  } else if (def.proposito === 'maskable') {
    // Ícono al 80% sobre fondo sólido (zona segura).
    const interior = await ajustar(Math.round(s * 0.8)).toBuffer()
    buffer = await procesar({ create: { width: s, height: s, channels: 4, background: fondo } })
      .composite([{ input: interior, gravity: 'center' }]).png().toBuffer()
  } else {
    // iOS no admite transparencia: se aplana sobre el fondo.
    buffer = await procesar(await ajustar(s).toBuffer()).flatten({ background: fondo }).png().toBuffer()
  }
  return { tipo, ...def, buffer }
}

/** Genera varios íconos (por defecto los 4 base). Mismas opciones que generarIcono, con `tipos`. */
export async function generarIconos({ tipos = TIPOS_ICONO_BASE, ...opciones } = {}) {
  const resultado = []
  for (const tipo of tipos) resultado.push(await generarIcono({ ...opciones, tipo }))
  return resultado
}

/** Genera y escribe los íconos en `salida` (la crea si falta). Devuelve las rutas escritas. */
export async function guardarIconos({ salida, ...opciones } = {}) {
  if (!salida) throw new Error('guardarIconos: falta "salida" (carpeta de destino)')
  const { mkdir, writeFile } = await import('node:fs/promises')
  const { join } = await import('node:path')
  const iconos = await generarIconos(opciones)
  await mkdir(salida, { recursive: true })
  const rutas = []
  for (const icono of iconos) {
    const ruta = join(salida, icono.archivo)
    await writeFile(ruta, icono.buffer)
    rutas.push(ruta)
  }
  return rutas
}
