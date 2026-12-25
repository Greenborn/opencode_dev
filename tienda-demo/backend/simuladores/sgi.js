/** Simulador local del SGI: `POST /eventos` (con x-api-key) y `GET /eventos`. Guarda en memoria. */
import { pathToFileURL } from 'node:url';
import express from 'express';
import { cargarEnv, puerto, requerida } from '../src/entorno.js';

export function crearSimuladorSgi({ apiKey, logger = console }) {
  if (typeof apiKey !== 'string' || apiKey === '') throw new Error('crearSimuladorSgi requiere apiKey');
  const eventos = [];
  const app = express();
  app.use(express.json());
  app.post('/eventos', (req, res) => {
    if (req.get('x-api-key') !== apiKey) {
      logger.warn('[simulador SGI] clave inválida');
      return res.status(401).json({ status: false });
    }
    eventos.push(req.body);
    logger.log(`[simulador SGI] ${req.body.tipo}: ${req.body.mensaje}`);
    return res.status(201).json({ status: true });
  });
  app.get('/eventos', (_req, res) => res.json(eventos));
  app.eventos = eventos;
  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = cargarEnv();
  const escucha = puerto(env, 'SIMULADOR_SGI_PUERTO');
  crearSimuladorSgi({ apiKey: requerida(env, 'SGI_EVENTOS_API_KEY') })
    .listen(escucha, '127.0.0.1', () => console.log(`Simulador del SGI en http://127.0.0.1:${escucha}/eventos`));
}
