import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const BACK = resolve(import.meta.dirname, '../../../express-greenborn-imagenes')

// Imita el contrato de createSsoAuth con un único token válido.
const ssoDemo = {
  authMiddleware(req, res, next) {
    if (req.headers.authorization !== 'Bearer demo') {
      return res.status(401).json({ success: false, message: 'Token de autenticación requerido' })
    }
    req.user = { id: 1, permisos: ['legajos.ver'] }
    return next()
  },
  requirePermission: (...permisos) => (req, res, next) =>
    permisos.every((permiso) => req.user.permisos.includes(permiso))
      ? next()
      : res.status(403).json({ success: false, message: 'Acceso denegado: permisos insuficientes' }),
}

const dibujo = (color, texto) => `<svg xmlns="http://www.w3.org/2000/svg" width="3000" height="2000">
  <defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${color}"/><stop offset="1" stop-color="#111"/></linearGradient></defs>
  <rect width="3000" height="2000" fill="url(#g)"/><circle cx="2200" cy="700" r="380" fill="#fff" opacity=".35"/>
  <text x="200" y="1750" font-size="260" font-family="sans-serif" fill="#fff">${texto}</text></svg>`

export async function crearBackendDemo() {
  const { createImagenes } = await import(`${BACK}/src/index.js`)
  const requerir = createRequire(`${BACK}/package.json`)
  const express = requerir('express')
  const sharp = requerir('sharp')

  const directorio = await mkdtemp(join(tmpdir(), 'gb-imagenes-demo-'))
  const imagenes = createImagenes({ directorio, guardado: { ancho: 2400, alto: 2400, ppp: 150 }, sso: ssoDemo })

  const guardar = async (color, texto, acceso) =>
    imagenes.guardar(await sharp(Buffer.from(dibujo(color, texto))).png().toBuffer(), { nombre: texto, acceso })
  const guardadas = [
    await guardar('#2a9d8f', 'Pública', 'publico'),
    await guardar('#e76f51', 'Con permiso', { permisos: ['legajos.ver'] }),
    await guardar('#6a4c93', 'Sin permiso', { permisos: ['otro.ver'] }),
  ]

  const app = express()
  app.get('/demo', (_req, res) => res.json(guardadas.map(({ permisos: _permisos, ...datos }) => datos)))
  app.use('/imagenes', imagenes.router)
  return { app, cerrar: () => rm(directorio, { recursive: true, force: true }) }
}
