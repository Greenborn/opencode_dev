/** Crea `backend/.env` desde `.env.example` con secretos al azar. No pisa uno existente. */
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { RAIZ_BACK } from '../src/entorno.js';

const azar = (bytes) => randomBytes(bytes).toString('base64url');
const SECRETOS = {
  TIENDA_SECRETO_PEDIDOS: azar(32),
  ADMIN_PASSWORD: azar(12),
  MERCADOPAGO_ACCESS_TOKEN: `TEST-${azar(12)}`,
  MERCADOPAGO_WEBHOOK_SECRET: azar(24),
  SGI_EVENTOS_API_KEY: azar(24),
};

let contenido = await readFile(join(RAIZ_BACK, '.env.example'), 'utf8');
for (const [nombre, valor] of Object.entries(SECRETOS)) contenido = contenido.replace(new RegExp(`^${nombre}=$`, 'm'), `${nombre}=${valor}`);
try {
  await writeFile(join(RAIZ_BACK, '.env'), contenido, { flag: 'wx', mode: 0o600 });
  console.log('backend/.env creado. La contraseña del administrador está en ADMIN_PASSWORD.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('backend/.env ya existe: no se modificó.');
}
