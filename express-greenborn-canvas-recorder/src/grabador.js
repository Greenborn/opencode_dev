import { randomUUID } from 'node:crypto';
import { rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright-core';
import { resolverArchivo, separarPath } from './archivos.js';
import { ErrorGrabacion } from './errores.js';
import { ARGUMENTOS_CAPTURA, instalarCaptura, recibirGrabacion, restaurarTamano } from './captura.js';
import { abrirCodificador, convertirCaptura } from './ffmpeg.js';
import { instalarReloj } from './reloj.js';

// Origen ficticio: los archivos se entregan interceptando la red, sin abrir un
// puerto. Con file:// fallarían los módulos ES y las imágenes contaminarían el canvas.
const ORIGEN = 'https://animacion.invalid';
const MAX_AVISOS = 20;
const ESPERA_RED_MS = 5000;

function conLimite(promesa, ms, crearError) {
  let temporizador;
  const limite = new Promise((_, rechazar) => {
    temporizador = setTimeout(() => rechazar(crearError()), ms);
  });
  return Promise.race([promesa, limite]).finally(() => clearTimeout(temporizador));
}

async function iniciarNavegador(navegador, hostsPermitidos, captura, tiempoTotalMs) {
  const { args = [], ignoreDefaultArgs, timeout = 30_000, ...resto } = navegador;
  // Playwright silencia Chromium por defecto, y eso deja muda la captura.
  const omitidos = captura && ignoreDefaultArgs !== true
    ? [...(ignoreDefaultArgs || []), '--mute-audio']
    : ignoreDefaultArgs;
  // Segunda barrera además de la intercepción: cubre WebSockets y redirecciones.
  const reglas = ['MAP * ~NOTFOUND', ...hostsPermitidos.map((host) => `EXCLUDE ${host}`)].join(', ');
  try {
    return await chromium.launch({
      // Las señales del proceso son de la aplicación anfitriona; se pueden reactivar con `navegador`.
      handleSIGINT: false,
      handleSIGTERM: false,
      handleSIGHUP: false,
      // El headless shell de Playwright no tiene getDisplayMedia. Si se indicó un ejecutable o canal, se respeta.
      ...(captura && !resto.executablePath && !resto.channel ? { channel: 'chromium' } : {}),
      ...resto,
      timeout: timeout === 0 ? tiempoTotalMs : Math.min(timeout, tiempoTotalMs),
      headless: true,
      ...(omitidos ? { ignoreDefaultArgs: omitidos } : {}),
      args: [
        '--enable-unsafe-swiftshader', `--host-resolver-rules=${reglas}`,
        // Sin esto WebRTC envía UDP por fuera de la intercepción. Chromium atiende la
        // primera forma y el headless shell de Playwright, la segunda.
        '--webrtc-ip-handling-policy=disable_non_proxied_udp',
        '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
        ...(captura ? ARGUMENTOS_CAPTURA : []), ...args,
      ],
    });
  } catch (error) {
    throw new ErrorGrabacion('NAVEGADOR_NO_DISPONIBLE', `No se pudo iniciar Chromium: ${error.message}`);
  }
}

function traducirError(error) {
  if (error instanceof ErrorGrabacion) return error;
  if (/SecurityError|[Tt]ainted/.test(error.message)) {
    return new ErrorGrabacion(
      'CANVAS_CONTAMINADO',
      'El canvas usa imágenes de otro origen sin CORS y el navegador no permite leerlo. Usar archivos locales o crossOrigin="anonymous".',
      422
    );
  }
  return new ErrorGrabacion('GRABACION_ERROR', error.message);
}

/**
 * Graba una animación en `archivo`. `opciones` ya debe venir normalizada.
 * Cada grabación usa su propio navegador, por lo que un script colgado no
 * afecta a las demás. El video se escribe en un temporal y reemplaza a
 * `archivo` solo si terminó bien.
 */
export async function grabarAnimacion(config, opciones, { archivo, alProgresar, signal }) {
  const { directorio, hostsPermitidos, navegador: opcionesNavegador, ffmpegPath, limites, logger } = config;
  const { duracion, fps, formato, selector, ancho, alto, refresco, esperarSenal, fondo, modo } = opciones;
  const captura = modo === 'captura';
  const id = randomUUID();
  const parcial = join(dirname(archivo), `.${id}.parcial.${formato}`);
  const crudo = join(dirname(archivo), `.${id}.captura.webm`);
  const { ruta, sufijo } = separarPath(opciones.path);

  // Reúne los motivos para cortar la grabación: cancelación, tiempo total y navegación.
  const control = new AbortController();
  const cancelada = () => new ErrorGrabacion('CANCELADA', 'La grabación fue cancelada', 409);
  const verificarCancelacion = () => {
    if (signal?.aborted) control.abort(cancelada());
    if (control.signal.aborted) throw control.signal.reason;
  };

  // El oyente se quita en cada llamada: una promesa compartida retendría cada cuadro hasta el final.
  const conAborto = (promesa) => new Promise((resolver, rechazar) => {
    const alCortar = () => rechazar(control.signal.reason);
    if (control.signal.aborted) {
      // Ya cortada: se informa el motivo del corte y el rechazo propio solo se registra.
      promesa.catch((error) => logger.warn(`[canvas-recorder] Operación descartada: ${error.message}`));
      alCortar();
      return;
    }
    control.signal.addEventListener('abort', alCortar, { once: true });
    promesa.then(resolver, rechazar).finally(() => control.signal.removeEventListener('abort', alCortar));
  });
  const esperar = (promesa, ms, codigo, mensaje) =>
    conAborto(conLimite(promesa, ms, () => new ErrorGrabacion(codigo, mensaje, 422)));

  if (!(await resolverArchivo(directorio, ruta))) {
    throw new ErrorGrabacion('ANIMACION_NO_ENCONTRADA', `No existe la animación "${ruta}"`, 404);
  }
  verificarCancelacion();

  const avisos = [];
  const avisar = (texto) => {
    logger.warn(`[canvas-recorder] ${ruta}: ${texto}`);
    if (avisos.length < MAX_AVISOS && !avisos.includes(texto)) avisos.push(texto);
  };

  const alAbortar = () => control.abort(cancelada());
  signal?.addEventListener('abort', alAbortar, { once: true });
  const total = setTimeout(() => control.abort(new ErrorGrabacion(
    'TIEMPO_AGOTADO', `La grabación superó el tiempo total de ${limites.tiempoTotalMs} ms`, 422
  )), limites.tiempoTotalMs);

  let navegador = null;
  let codificador = null;
  let conversion = null;
  let destino = null;
  let completa = false;

  try {
    navegador = await iniciarNavegador(opcionesNavegador, hostsPermitidos, captura, limites.tiempoTotalMs);
    verificarCancelacion();
    const contexto = await conAborto(navegador.newContext({
      viewport: { width: ancho, height: alto },
      serviceWorkers: 'block',
    }));

    await conAborto(contexto.route('**/*', async (intercepcion) => {
      let url;
      try {
        url = new URL(intercepcion.request().url());
        if (url.origin === ORIGEN) {
          let pedido = null;
          try {
            pedido = decodeURIComponent(url.pathname);
          } catch (error) {
            avisar(`URL mal codificada (${error.name}): ${url.pathname}`);
          }
          const local = pedido === null ? null : await resolverArchivo(directorio, pedido);
          if (local) return await intercepcion.fulfill({ path: local });
          if (pedido !== null && url.pathname !== '/favicon.ico') avisar(`Recurso no encontrado: ${url.pathname}`);
          return await intercepcion.fulfill({ status: 404, body: '' });
        }
        if (hostsPermitidos.includes(url.hostname)) return await intercepcion.continue();
        avisar(`Recurso externo bloqueado: ${url.host} (ver hostsPermitidos)`);
        return await intercepcion.abort('blockedbyclient');
      } catch (error) {
        // Al cerrar el navegador quedan intercepciones a medio responder.
        logger.warn(`[canvas-recorder] No se pudo atender ${url?.href}: ${error.message}`);
        // Sin respuesta, la página esperaría el recurso hasta agotar la carga.
        return intercepcion.abort().catch((fallo) =>
          logger.warn(`[canvas-recorder] No se pudo descartar ${url?.href}: ${fallo.message}`));
      }
    }));

    const pagina = await conAborto(contexto.newPage());
    pagina.on('pageerror', (error) => avisar(`Error en la animación: ${error.message}`));
    pagina.on('dialog', (dialogo) => {
      dialogo.dismiss().catch((error) => avisar(`No se pudo cerrar un diálogo: ${error.message}`));
    });
    await conAborto(pagina.addInitScript(instalarReloj, { refresco, audio: captura }));
    if (captura) {
      await conAborto(pagina.addInitScript(instalarCaptura));
      destino = await recibirGrabacion(pagina, crudo);
    }

    const vencimiento = Date.now() + limites.tiempoCargaMs;
    const restante = () => Math.max(1, vencimiento - Date.now());
    const cargarFuentes = async () => {
      const fallos = await esperar(
        pagina.evaluate(() => window.__grabadorCanvasControl.cargarFuentes()),
        restante(), 'CARGA_AGOTADA', 'Las fuentes no terminaron de cargar a tiempo'
      );
      for (const fallo of fallos) avisar(`No se pudo cargar la fuente ${fallo}`);
    };

    // 1. Carga completa del HTML y sus recursos.
    const rutaUrl = ruta.split('/').map(encodeURIComponent).join('/');
    await esperar(
      pagina.goto(`${ORIGEN}/${rutaUrl}${sufijo}`, { waitUntil: 'load', timeout: 0 }),
      restante(), 'CARGA_AGOTADA', 'La animación no terminó de cargar a tiempo'
    );
    // Los cambios de hash y history.pushState no piden un documento, así que no pasan por acá.
    pagina.on('request', (pedido) => {
      if (pedido.isNavigationRequest() && pedido.frame() === pagina.mainFrame()) {
        control.abort(new ErrorGrabacion('ANIMACION_NAVEGO', 'La animación navegó a otra página durante la grabación', 422));
      }
    });
    try {
      // Recursos pedidos desde JS después de `load` (texturas, JSON, etc.).
      await conAborto(pagina.waitForLoadState('networkidle', { timeout: Math.min(ESPERA_RED_MS, restante()) }));
    } catch (error) {
      verificarCancelacion();
      avisar(`La red siguió activa tras la carga; se graba igual (${error.name})`);
    }

    // Antes del primer tick: si no, los primeros cuadros usarían otra tipografía.
    await cargarFuentes();

    // 2. Canvas presente y, si se pidió, señal listo(). Si ya está todo, el reloj
    //    no avanza y el video empieza en el primer cuadro de la animación.
    //    El plazo se controla entre consultas, para informar qué faltó y no un corte genérico.
    for (;;) {
      const estado = await esperar(
        pagina.evaluate((datos) => window.__grabadorCanvasControl.estado(datos), {
          selector, fondo: captura ? null : fondo,
        }),
        limites.tiempoCuadroMs, 'CARGA_AGOTADA', 'La animación no respondió al terminar de cargar'
      );
      if (estado.invalido) throw new ErrorGrabacion('OPCION_INVALIDA', estado.invalido, 400);
      if (estado.hayCanvas && (!esperarSenal || estado.listo)) break;
      if (Date.now() >= vencimiento) {
        const detalle = avisos.length ? ` Avisos: ${avisos.join(' | ')}` : '';
        throw estado.hayCanvas
          ? new ErrorGrabacion('SENAL_NO_RECIBIDA', `La animación no llamó a __grabadorCanvas.listo().${detalle}`, 422)
          : new ErrorGrabacion('CANVAS_NO_ENCONTRADO', `No apareció un canvas con el selector "${selector}".${detalle}`, 422);
      }
      await esperar(
        pagina.evaluate(() => window.__grabadorCanvasControl.avanzarUnTick()),
        limites.tiempoCuadroMs, 'CARGA_AGOTADA', 'La animación no respondió al terminar de cargar'
      );
    }

    // Las fuentes declaradas por la animación mientras se esperaba el canvas.
    await cargarFuentes();

    if (captura) {
      // Se graba la ventana: se reduce en proporción si supera el máximo, con lados pares.
      const escala = Math.min(1, limites.ladoMaximo / Math.max(ancho, alto));
      const par = (n) => Math.max(2, Math.round((n * escala) / 2) * 2);
      const tamano = { ancho: par(ancho), alto: par(alto) };

      try {
        await esperar(
          pagina.evaluate(() => window.__grabadorCaptura.compartir()),
          limites.tiempoCuadroMs, 'GRABACION_ERROR', 'El navegador no pudo capturar la pestaña'
        );
        await conAborto(restaurarTamano(pagina, { ancho, alto }, logger));
        await esperar(
          pagina.evaluate(() => window.__grabadorCaptura.iniciar()),
          limites.tiempoCuadroMs, 'GRABACION_ERROR', 'El navegador no pudo capturar la pestaña'
        );
      } catch (error) {
        if (!/NotSupportedError/.test(error.message)) throw error;
        throw new ErrorGrabacion('GRABACION_ERROR',
          `Este Chromium no permite capturar la pestaña (el headless shell no sirve; usar channel: 'chromium' o un Chromium completo): ${error.message}`);
      }
      const comienzo = Date.now();
      const avance = setInterval(() => {
        alProgresar?.(Math.min(0.9, (0.9 * (Date.now() - comienzo)) / (duracion * 1000)));
      }, 500);
      let segundos;
      try {
        segundos = (await esperar(
          pagina.evaluate((ms) => window.__grabadorCanvasControl.reproducir(ms), duracion * 1000),
          duracion * 1000 + limites.tiempoCuadroMs, 'CUADRO_AGOTADO', 'La animación dejó de responder'
        )) / 1000;
      } finally {
        clearInterval(avance);
      }
      await esperar(
        pagina.evaluate(() => window.__grabadorCaptura.detener()),
        limites.tiempoCuadroMs, 'GRABACION_ERROR', 'No se pudo cerrar la captura'
      );
      await destino.close();
      destino = null;

      verificarCancelacion();
      conversion = convertirCaptura({
        ffmpegPath, formato, entrada: crudo, archivo: parcial, duracion: segundos, ...tamano, signal: control.signal,
      });
      const cuadros = await conAborto(conversion);
      await rename(parcial, archivo);
      completa = true;
      alProgresar?.(1);
      return {
        archivo, formato, ...tamano, fps: Math.round(cuadros / segundos), cuadros, duracion: segundos, avisos,
      };
    }

    const lienzo = await esperar(
      pagina.evaluate((datos) => window.__grabadorCanvasControl.preparar(datos), {
        selector, fondo, ladoMaximo: limites.ladoMaximo,
      }),
      limites.tiempoCuadroMs, 'CUADRO_AGOTADO', 'La animación tardó demasiado en dibujar el primer cuadro'
    );
    if (!lienzo) {
      throw new ErrorGrabacion('CANVAS_NO_ENCONTRADO', 'El canvas desapareció al iniciar la animación', 422);
    }

    // 3. Captura cuadro a cuadro.
    codificador = abrirCodificador({ ffmpegPath, formato, fps, archivo: parcial });
    const maximo = Math.max(1, Math.round(duracion * fps));
    let cuadros = 0;
    let terminada = false;
    while (cuadros < maximo && !terminada) {
      const cuadro = await esperar(
        pagina.evaluate((datos) => window.__grabadorCanvasControl.capturar(datos), {
          instante: lienzo.inicio + (cuadros * 1000) / fps,
          selector,
          fondo: lienzo.fondo,
        }),
        limites.tiempoCuadroMs, 'CUADRO_AGOTADO', `El cuadro ${cuadros + 1} tardó demasiado`
      );
      await conAborto(codificador.escribir(Buffer.from(cuadro.png, 'base64')));
      cuadros += 1;
      terminada = cuadro.terminada;
      // El último tramo corresponde al cierre del archivo de video.
      alProgresar?.(Math.min(0.99, cuadros / maximo));
    }

    await conAborto(codificador.finalizar());
    await rename(parcial, archivo);
    completa = true;
    alProgresar?.(1);
    return { archivo, formato, ancho: lienzo.ancho, alto: lienzo.alto, fps, cuadros, duracion: cuadros / fps, avisos };
  } catch (error) {
    // Lo que falle a raíz de un corte se informa con el motivo del corte.
    throw control.signal.aborted ? control.signal.reason : traducirError(error);
  } finally {
    clearTimeout(total);
    signal?.removeEventListener('abort', alAbortar);
    // Cada paso se ejecuta aunque falle el anterior.
    const limpiar = async (que, accion) => {
      try {
        await accion();
      } catch (error) {
        logger.error(`[canvas-recorder] Error al ${que}:`, error);
      }
    };
    if (!completa) {
      control.abort(cancelada());
      await limpiar('terminar ffmpeg', () => codificador?.abortar());
      // El motivo ya se informa con el error principal; se espera para borrar sin que ffmpeg siga escribiendo.
      await conversion?.catch((error) => logger.warn(`[canvas-recorder] Conversión interrumpida: ${error.message}`));
    }
    await limpiar('cerrar la captura', () => destino?.close());
    await limpiar('cerrar Chromium', () => navegador?.close());
    if (!completa) await limpiar(`borrar ${parcial}`, () => rm(parcial, { force: true }));
    if (captura) await limpiar(`borrar ${crudo}`, () => rm(crudo, { force: true }));
  }
}
