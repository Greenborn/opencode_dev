// Catálogo de modelos para los nodos de agente. Opencode informa sus modelos con `opencode models`.
// Claude Code no tiene un comando para listar modelos: se ofrecen sus alias oficiales (`--model sonnet`, etc.).
import { execFile } from 'node:child_process';
import { ErrorFlujos } from './errores.js';

const TTL_CACHE_MS = 5 * 60 * 1000;
const TIMEOUT_LISTADO_MS = 20000;
const PATRON_MODELO_OPENCODE = /^[A-Za-z0-9][A-Za-z0-9._-]*\/\S+$/;

export const MODELOS_CLAUDE = [
  { valor: 'sonnet', etiqueta: 'sonnet (alias al último Sonnet)' },
  { valor: 'opus', etiqueta: 'opus (alias al último Opus)' },
  { valor: 'haiku', etiqueta: 'haiku (alias al último Haiku)' },
];

function ejecutarListado(ejecutable, argumentos) {
  return new Promise((resolve, reject) => {
    execFile(ejecutable, argumentos, { timeout: TIMEOUT_LISTADO_MS, shell: false }, (err, stdout) => {
      if (err) reject(err);
      else resolve(stdout);
    });
  });
}

/**
 * @param {object} [opciones]
 * @param {(ejecutable: string, argumentos: string[]) => Promise<string>} [opciones.ejecutar] inyectable para pruebas
 * @param {() => number} [opciones.ahora]
 */
export function crearCatalogoAgentes({ ejecutar = ejecutarListado, ahora = Date.now } = {}) {
  const cache = new Map();

  async function listarOpencode() {
    const salida = await ejecutar('opencode', ['models']);
    return salida
      .split('\n')
      .map((linea) => linea.trim())
      .filter((linea) => PATRON_MODELO_OPENCODE.test(linea))
      .map((valor) => ({ valor, etiqueta: valor }));
  }

  async function listarModelos(proveedor) {
    if (proveedor === 'claude') return MODELOS_CLAUDE;
    if (proveedor !== 'opencode') throw new ErrorFlujos(404, 'Proveedor de agente no soportado');
    const previo = cache.get(proveedor);
    if (previo && previo.hasta > ahora()) return previo.modelos;
    let modelos;
    try {
      modelos = await listarOpencode();
    } catch {
      throw new ErrorFlujos(503, 'No se pudo obtener la lista de modelos de opencode');
    }
    if (modelos.length === 0) throw new ErrorFlujos(503, 'opencode no devolvió modelos');
    cache.set(proveedor, { modelos, hasta: ahora() + TTL_CACHE_MS });
    return modelos;
  }

  return { listarModelos };
}
