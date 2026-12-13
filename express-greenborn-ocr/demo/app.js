// App Express de la demo. La levanta el servidor de Vite de la demo de
// vue-greenborn-ocr (mismo puerto, 5175).
import express from 'express'
import { createOcrRouter, modelosDeCarpeta } from '../src/index.js'

export function crearAppDemo({ carpetaModelos }) {
  const app = express()
  app.use(express.json({ limit: '30mb' }))
  app.use('/image-ocr', createOcrRouter({ ...modelosDeCarpeta(carpetaModelos), tiles: true }))
  return app
}
