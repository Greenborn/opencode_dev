// Demo CLI del paquete. Desde la raíz del paquete:
//   npm run demo
// Por defecto usa ./client.json (JSON de cliente OAuth, ignorado por git) y genera la clave de cifrado
// en data/encryption.key si no existe (data/ también está ignorado). Se pueden sobreescribir con
// GOOGLE_CLIENT_JSON y GOOGLE_ENCRYPTION_KEY.
// En Google Cloud registrar la redirect URI http://localhost:5555/auth/google/callback
// La sesión queda en data/google.db: al reiniciar la demo sigue iniciada (salvo que se cierre sesión).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createGoogle, DEFAULT_SCOPES } from '../src/index.js';
import { PRUEBAS, SCOPES } from './pruebas.js';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const DATA_DIR = join(RAIZ, 'data');
mkdirSync(DATA_DIR, { recursive: true });

const clientJsonPath = process.env.GOOGLE_CLIENT_JSON ?? join(RAIZ, 'client.json');
if (!existsSync(clientJsonPath)) {
  throw new Error(`No existe el JSON de cliente: ${clientJsonPath}. Copialo ahí o definí GOOGLE_CLIENT_JSON.`);
}

// Clave de cifrado: la de la variable de entorno si existe; si no, la guardada en data/encryption.key (se crea la primera vez).
function obtenerClaveCifrado() {
  if (process.env.GOOGLE_ENCRYPTION_KEY !== undefined) {
    if (process.env.GOOGLE_ENCRYPTION_KEY.length < 32) throw new Error('GOOGLE_ENCRYPTION_KEY debe tener 32 caracteres o más');
    return process.env.GOOGLE_ENCRYPTION_KEY;
  }
  const archivo = join(DATA_DIR, 'encryption.key');
  if (existsSync(archivo)) return readFileSync(archivo, 'utf8').trim();
  const clave = randomBytes(32).toString('base64');
  writeFileSync(archivo, `${clave}\n`, { mode: 0o600 });
  console.log(`[demo] Clave de cifrado generada en ${archivo}`);
  return clave;
}

const PUERTO = 5555;
const HOST = '127.0.0.1';
const REDIRECT_URI = `http://localhost:${PUERTO}/auth/google/callback`;
// Usuario fijo SOLO para la demo; en un proyecto real va el middleware de autenticación.
const USUARIO = 'demo';

// Se piden los scopes por defecto más Sheets, para poder probar los tres servicios.
const google = createGoogle({
  mode: 'multi',
  encryptionKey: obtenerClaveCifrado(),
  clientJson: readFileSync(clientJsonPath, 'utf8'),
  sqlitePath: join(DATA_DIR, 'google.db'),
  scopes: [...DEFAULT_SCOPES, SCOPES.sheets],
});

const escapar = (texto) => String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pagina = (titulo, detalle) => `<!doctype html><meta charset="utf-8"><title>${escapar(titulo)}</title><h1>${escapar(titulo)}</h1><p>${escapar(detalle)}</p>`;

const app = express();

// Callback propio de la demo: la CLI inicia el login sin pasar por el navegador que pidió la URL,
// así que no se valida la cookie del router (sí se valida el state, que es de un solo uso).
app.get('/auth/google/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error) {
    console.log(`\n[demo] Google no concedió el acceso: ${error}`);
    return res.status(400).send(pagina('Acceso no concedido', String(error)));
  }
  try {
    const resultado = await google.handleCallback({ code, state, userId: USUARIO });
    console.log(`\n[demo] Sesión iniciada como ${resultado.email}. Permisos: ${resultado.scopes.join(', ')}`);
    return res.send(pagina('Sesión iniciada', 'Ya podés cerrar esta pestaña y volver a la consola.'));
  } catch (err) {
    console.log(`\n[demo] Error en el callback: ${err.code ?? ''} ${err.message}`);
    return res.status(400).send(pagina('Error al iniciar sesión', err.message));
  }
});

app.use('/google', google.createRouter({
  authMiddleware: (req, _res, next) => { req.user = { id: USUARIO }; next(); },
  redirectUri: REDIRECT_URI,
}));

const servidor = app.listen(PUERTO, HOST, () => console.log(`Servidor en http://localhost:${PUERTO} (callback: ${REDIRECT_URI})`));
servidor.on('error', (error) => {
  console.log(`[demo] No se pudo escuchar en ${HOST}:${PUERTO}: ${error.message}`);
  process.exit(1);
});

const rl = createInterface({ input: process.stdin, output: process.stdout });
const ctx = {
  ops: google.forUser(USUARIO),
  preguntar: (texto) => rl.question(texto),
  confirmar: async (texto) => (await rl.question(`${texto} [s/N] `)).trim().toLowerCase() === 's',
};

const tiene = (estado, scope) => estado.scopes.includes(scope);

function abrirNavegador(url) {
  const proceso = spawn('xdg-open', [url], { stdio: 'ignore', detached: true });
  proceso.on('error', (error) => console.log(`[demo] No se pudo abrir el navegador (${error.message}). Abrí la URL manualmente.`));
  proceso.unref();
}

async function iniciarSesion() {
  const estado = await google.getStatus(USUARIO);
  if (estado.connected) return console.log(`Ya hay una sesión iniciada como ${estado.email}.`);
  const { url } = await google.getAuthUrl({ redirectUri: REDIRECT_URI, userId: USUARIO });
  console.log('Abrí esta URL y aceptá la pantalla de consentimiento de Google:');
  console.log(url);
  abrirNavegador(url);
  console.log('Esperando el callback... cuando Google redirija, la sesión quedará guardada.');
}

async function verEstado() {
  const estado = await google.getStatus(USUARIO);
  if (!estado.connected) return console.log('No hay sesión iniciada.');
  console.log(`Sesión: ${estado.email}`);
  for (const [nombre, scope] of Object.entries(SCOPES)) {
    console.log(`  ${nombre.padEnd(7)} ${tiene(estado, scope) ? 'concedido' : 'NO concedido'}  (${scope})`);
  }
  console.log(`Todos los scopes: ${estado.scopes.join(', ')}`);
}

async function cerrarSesion() {
  if (!(await ctx.confirmar('¿Cerrar sesión y revocar el acceso en Google?'))) return console.log('Cancelado.');
  const { revoked } = await google.logout(USUARIO);
  console.log(revoked ? 'Sesión cerrada y acceso revocado.' : 'Sesión local borrada; Google no confirmó la revocación.');
}

async function ejecutarPrueba(indice) {
  const prueba = PRUEBAS[indice];
  const estado = await google.getStatus(USUARIO);
  if (!estado.connected) return console.log('Primero iniciá sesión (opción i).');
  if (!tiene(estado, prueba.scope)) {
    return console.log(`Falta el permiso ${prueba.scope}. Cerrá sesión e iniciala de nuevo para volver a ver el consentimiento.`);
  }
  console.log(`\n-- ${prueba.grupo}: ${prueba.titulo} --`);
  await prueba.ejecutar(ctx);
}

async function mostrarMenu() {
  const estado = await google.getStatus(USUARIO);
  console.log('\n=== Demo express-greenborn-google ===');
  console.log(estado.connected ? `Sesión: ${estado.email}` : 'Sesión: no iniciada');
  console.log('  i) Iniciar sesión (pantalla de consentimiento)');
  console.log('  s) Ver estado y permisos');
  console.log('  x) Cerrar sesión (revoca el acceso)');
  PRUEBAS.forEach((prueba, i) => {
    const sinPermiso = tiene(estado, prueba.scope) ? '' : ' [sin permiso]';
    console.log(`  ${String(i + 1).padStart(2)}) ${prueba.grupo}: ${prueba.titulo}${sinPermiso}`);
  });
  console.log('  q) Salir');
}

async function ejecutarOpcion(opcion) {
  if (opcion === 'i') return iniciarSesion();
  if (opcion === 's') return verEstado();
  if (opcion === 'x') return cerrarSesion();
  const indice = Number(opcion) - 1;
  if (!Number.isInteger(indice) || indice < 0 || indice >= PRUEBAS.length) return console.log('Opción no válida.');
  return ejecutarPrueba(indice);
}

async function bucle() {
  for (;;) {
    await mostrarMenu();
    const opcion = (await rl.question('> ')).trim().toLowerCase();
    if (opcion === 'q') break;
    try {
      await ejecutarOpcion(opcion);
    } catch (error) {
      console.log(`[demo] Error: ${error.code ?? ''} ${error.message}`);
    }
  }
}

bucle()
  .then(() => {
    console.log('Hasta luego.');
  })
  .catch((error) => {
    console.log(`[demo] Error fatal: ${error.message}`);
  })
  .finally(() => {
    rl.close();
    servidor.close();
    google.close();
  });
