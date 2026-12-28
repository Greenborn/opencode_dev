// App Express de la demo. La levanta el servidor de Vite de la demo de
// vue-greenborn-transcripcion (mismo puerto, 5175).
import express from 'express'
import { crearRouterTranscripcion } from '../src/index.js'

export function crearAppDemo({ directorioDatos } = {}) {
  const app = express()
  app.use('/transcripcion', crearRouterTranscripcion({ directorioDatos }))
  return app
}
