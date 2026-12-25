// Lado Node compartido por bench/navegador.mjs y test/visual/correr.mjs: servidor Vite en un puerto libre y Chrome.
import { readFileSync } from 'node:fs';
import { createServer as crearPuerto } from 'node:net';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const raiz = fileURLToPath(new URL('../../', import.meta.url));
const PUERTO_DE_DEMOS = 5175;

function puertoLibre() {
  return new Promise((resolver, rechazar) => {
    const sonda = crearPuerto();
    sonda.on('error', rechazar);
    sonda.listen(0, '127.0.0.1', () => {
      const { port } = sonda.address();
      sonda.close(() => resolver(port));
    });
  });
}

/**
 * Sirve `carpeta` (relativa al paquete) dentro de este mismo proceso: al cerrar no queda nada corriendo.
 * @param {string} carpeta
 * @param {Array<Object>} [plugins]  plugins de Vite
 */
export async function servir(carpeta, plugins = []) {
  let puerto = await puertoLibre();
  while (puerto === PUERTO_DE_DEMOS) puerto = await puertoLibre();
  const { exports } = JSON.parse(readFileSync(raiz + 'package.json', 'utf8'));
  const servidor = await createServer({
    configFile: false,
    root: raiz + carpeta,
    logLevel: 'warn',
    plugins,
    cacheDir: raiz + 'node_modules/.vite-pruebas',
    server: {
      port: puerto, strictPort: true, host: '127.0.0.1', hmr: false, fs: { allow: [raiz] },
      // Aislamiento de origen: performance.now() pasa de 100 µs a 5 µs de resolución.
      headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' },
    },
    resolve: {
      alias: Object.entries(exports).map(([subpath, archivo]) => ({
        find: new RegExp(`^@greenborn/mapa-tiles${subpath.slice(1)}$`), replacement: raiz + archivo.slice(2),
      })),
    },
  });
  await servidor.listen();
  return { url: `http://127.0.0.1:${puerto}`, cerrar: () => servidor.close() };
}

/** Chrome del sistema, o el de CHROME_PATH. */
export function abrirChrome(args) {
  const ejecutable = process.env.CHROME_PATH;
  return chromium.launch(ejecutable === undefined ? { channel: 'chrome', args } : { executablePath: ejecutable, args });
}

/** Junta los errores de la página. */
export function vigilar(pagina) {
  const errores = [];
  pagina.on('pageerror', e => errores.push(e.message));
  pagina.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  pagina.on('response', r => { if (r.status() >= 400) errores.push(`${r.status()} ${r.url()}`); });
  return errores;
}
