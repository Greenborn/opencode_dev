import { chromium } from 'playwright-core';
import paginaJs from 'paquete:pagina'; // src/pagina/escena.js empaquetado por build.mjs
import { ErrorMiniatura } from './errores.js';
import { recursosGltf } from './gltf.js';

export { ErrorMiniatura };

// Origen ficticio: todo se entrega interceptando la red, sin abrir un puerto.
const ORIGEN = 'https://miniatura.invalid';
const FORMATOS = ['glb', 'gltf', 'fbx'];
const TAMANO_MAXIMO = 256 * 1024 * 1024;
const CSP = "default-src 'none'; script-src 'self'; connect-src 'self' blob: data:; "
  + "img-src blob: data:; base-uri 'none'; form-action 'none'";
const HTML = '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><script src="/pagina.js"></script>';

const ARGUMENTOS = [
  // WebGL por software: no necesita GPU ni compite por VRAM.
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  // Segunda barrera además de la intercepción: cubre WebSockets, DNS y WebRTC.
  '--host-resolver-rules=MAP * ~NOTFOUND',
  '--webrtc-ip-handling-policy=disable_non_proxied_udp',
  '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
];

function validar({ contenido, formato, recursos, lado, navegador, timeoutMs }) {
  if (!Buffer.isBuffer(contenido)) throw new TypeError('`contenido` debe ser un Buffer');
  if (!FORMATOS.includes(formato)) throw new TypeError(`\`formato\` debe ser ${FORMATOS.join(', ')}`);
  if (recursos !== undefined && !(recursos instanceof Map)) throw new TypeError('`recursos` debe ser un Map');
  if (!Number.isInteger(lado) || lado < 16 || lado > 2048) throw new TypeError('`lado` debe ser un entero de 16 a 2048');
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new TypeError('`timeoutMs` debe ser un número positivo');
  if (!navegador?.executablePath) {
    throw new ErrorMiniatura('NAVEGADOR_NO_DISPONIBLE', 'Falta `navegador.executablePath`');
  }
}

async function iniciar(executablePath, timeout) {
  try {
    return await chromium.launch({
      executablePath,
      timeout,
      headless: true,
      // Playwright agrega --no-sandbox salvo que se pida lo contrario.
      chromiumSandbox: true,
      handleSIGINT: false,
      handleSIGTERM: false,
      handleSIGHUP: false,
      args: ARGUMENTOS,
    });
  } catch (error) {
    // Si venció el plazo, quien llama lo informa como TIEMPO_AGOTADO.
    if (error.name === 'TimeoutError') throw error;
    throw new ErrorMiniatura('NAVEGADOR_NO_DISPONIBLE', `No se pudo iniciar Chromium: ${error.message}`, { cause: error });
  }
}

async function dibujar(navegador, { contenido, formato, lado }, pares) {
  const contexto = await navegador.newContext({
    viewport: { width: lado, height: lado },
    serviceWorkers: 'block',
    acceptDownloads: false,
  });
  const respuestas = new Map([
    ['/', { contentType: 'text/html', headers: { 'content-security-policy': CSP }, body: HTML }],
    ['/pagina.js', { contentType: 'text/javascript', body: paginaJs }],
    ['/modelo', { contentType: 'application/octet-stream', body: contenido }],
    ...pares.map(([, datos], i) => [`/recurso/${i}`, { contentType: 'application/octet-stream', body: datos }]),
  ]);
  await contexto.route('**/*', async (intercepcion) => {
    try {
      const url = new URL(intercepcion.request().url());
      const respuesta = url.origin === ORIGEN && respuestas.get(url.pathname);
      if (respuesta) await intercepcion.fulfill({ status: 200, ...respuesta });
      else await intercepcion.abort('blockedbyclient');
    } catch (error) {
      // Al cerrar el navegador quedan intercepciones a medio responder.
      if (navegador.isConnected()) console.warn(`[miniaturas-3d] No se pudo atender un pedido: ${error.message}`);
    }
  });

  const pagina = await contexto.newPage();
  const caida = new Promise((_, rechazar) => {
    pagina.once('crash', () => rechazar(new ErrorMiniatura('MODELO_INVALIDO', 'El modelo hizo fallar al navegador')));
  });
  await pagina.goto(`${ORIGEN}/`);
  const resultado = await Promise.race([
    pagina.evaluate((datos) => window.renderizar(datos), { formato, lado, uris: pares.map(([uri]) => uri) }),
    caida,
  ]);
  if (resultado.codigo) throw new ErrorMiniatura(resultado.codigo, resultado.mensaje);
  return Buffer.from(resultado.png.slice(resultado.png.indexOf(',') + 1), 'base64');
}

/**
 * Devuelve un PNG cuadrado con un fotograma del modelo. Abre un navegador por
 * llamada y lo cierra siempre. Si se cancela con `signal`, rechaza con `signal.reason`.
 */
export async function renderizarModelo(opciones) {
  const { contenido, formato, recursos, lado = 512, navegador: config, timeoutMs = 60_000, signal } = opciones;
  validar({ contenido, formato, recursos, lado, navegador: config, timeoutMs });
  signal?.throwIfAborted();

  const pares = formato === 'fbx' ? [] : recursosGltf(contenido, formato, recursos);
  const total = pares.reduce((suma, [, datos]) => suma + datos.length, contenido.length);
  if (total > TAMANO_MAXIMO) throw new ErrorMiniatura('MODELO_INVALIDO', 'El modelo supera el tamaño máximo');

  const control = new AbortController();
  const agotado = () => new ErrorMiniatura('TIEMPO_AGOTADO', `El render superó los ${timeoutMs} ms`);
  const reloj = setTimeout(() => control.abort(agotado()), timeoutMs);
  const alCancelar = () => control.abort(signal.reason);
  signal?.addEventListener('abort', alCancelar, { once: true });

  let navegador = null;
  try {
    // El lanzamiento no se compite contra el corte: hay que tener el navegador para cerrarlo.
    navegador = await iniciar(config.executablePath, Math.ceil(timeoutMs));
    control.signal.throwIfAborted();
    const corte = new Promise((_, rechazar) => {
      control.signal.addEventListener('abort', () => rechazar(control.signal.reason), { once: true });
    });
    return await Promise.race([dibujar(navegador, { contenido, formato, lado }, pares), corte]);
  } catch (error) {
    if (control.signal.aborted) throw control.signal.reason;
    if (error instanceof ErrorMiniatura) throw error;
    // Playwright también informa así sus propios plazos (carga de la página).
    if (error.name === 'TimeoutError') throw agotado();
    throw new ErrorMiniatura('NAVEGADOR_NO_DISPONIBLE', `Falló Chromium: ${error.message}`, { cause: error });
  } finally {
    clearTimeout(reloj);
    signal?.removeEventListener('abort', alCancelar);
    try {
      await navegador?.close();
    } catch (error) {
      console.error('[miniaturas-3d] Error al cerrar Chromium:', error);
    }
  }
}
