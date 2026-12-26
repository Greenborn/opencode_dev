// Router Express. Montar detrás del middleware de autenticación del proyecto:
//   app.use('/api/git-graph', auth, createGitGraphRouter({ resolverDirectorio }))
//   POST /   body { maxCount, ... }
import { Router } from 'express'
import { ErrorGitGraph, leerHistorial } from './historial.js'

const VACIO = { commits: [], branches: [], remotes: [], tags: [] }

// resolverDirectorio: async (req) => ruta del repositorio. Decide qué directorios
// puede leer cada usuario; para rechazar, lanzar ErrorGitGraph(status, mensaje).
export function createGitGraphRouter({ resolverDirectorio } = {}) {
  if (typeof resolverDirectorio !== 'function') {
    throw new Error('createGitGraphRouter: resolverDirectorio es requerido')
  }
  const router = Router()

  router.post('/', async (req, res) => {
    try {
      const cwd = await resolverDirectorio(req)
      const historial = await leerHistorial(cwd, { maxCount: req.body?.maxCount })
      res.json({ success: true, ...historial, error: null })
    } catch (err) {
      console.log('[git-graph] Error al leer el historial:', err.message)
      const status = err instanceof ErrorGitGraph ? err.status : 500
      res.status(status).json({ success: false, ...VACIO, error: err.message })
    }
  })

  return router
}
