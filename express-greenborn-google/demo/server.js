// GOOGLE_CLIENT_JSON=./client.json GOOGLE_ENCRYPTION_KEY=<32+ caracteres> npm run demo
// En Google Cloud registrar la redirect URI http://localhost:5175/google/callback
import { readFileSync } from 'node:fs';
import express from 'express';
import { createGoogle } from '../src/index.js';

const { GOOGLE_CLIENT_JSON, GOOGLE_ENCRYPTION_KEY } = process.env;
if (!GOOGLE_CLIENT_JSON || !GOOGLE_ENCRYPTION_KEY) throw new Error('Definir GOOGLE_CLIENT_JSON y GOOGLE_ENCRYPTION_KEY');

const google = createGoogle({
  mode: 'multi',
  encryptionKey: GOOGLE_ENCRYPTION_KEY,
  clientJson: readFileSync(GOOGLE_CLIENT_JSON, 'utf8'),
});

const app = express();
// Usuario fijo SOLO para la demo; en un proyecto real va el middleware de autenticación.
const authMiddleware = (req, _res, next) => { req.user = { id: 'demo' }; next(); };
app.use('/google', google.createRouter({ authMiddleware, redirectUri: 'http://localhost:5175/google/callback', successRedirect: '/' }));

app.get('/', async (_req, res) => {
  const status = await google.getStatus('demo');
  res.send(status.connected
    ? 'Conectado. <a href="/probar">Probar Sheets</a>'
    : `<button onclick="fetch('/google/auth-url').then(r=>r.json()).then(d=>location.href=d.url)">Iniciar sesión con Google</button>`);
});

app.get('/probar', async (_req, res) => {
  try {
    const { sheets } = google.forUser('demo');
    const hoja = await sheets.create('Demo greenborn-google');
    await sheets.write(hoja.spreadsheetId, 'A1', [['Hola', 'mundo']]);
    res.json({ url: hoja.spreadsheetUrl });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

app.listen(5175, '127.0.0.1', () => console.log('http://localhost:5175'));
