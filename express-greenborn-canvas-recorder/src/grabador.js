import { rm } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { resolverArchivo, separarPath } from './archivos.js';
import { ErrorGrabacion } from './errores.js';
import { ARGUMENTOS_CAPTURA, instalarCaptura, recibirGrabacion } from './captura.js';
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

async function iniciarNavegador(navegador, hostsPermitidos, captura) {
  const { args = [], ignoreDefaultArgs, ...resto } = navegador;
  // Playwright silencia Chromium por defecto, y eso deja muda la captura.
  const omitidos = captura && ignoreDefaultArgs !== true
    ? [...(ignoreDefaultArgs || []), '--mute-audio']
    : ignoreDefaultArgs;
  // Segunda barrera además de la intercepción: cubre WebSockets y redirecciones.
  const reglas = ['MAP * ~NOTFOUND', ...hostsPermitidos.map((host) => `EXCLUDE ${host}`)].join(', ');
  try {
    return await chromium.launch({
      ...resto,
      headless: true,
      ...(omitidos ? { ignoreDefaultArgs: omitidos } : {}),
      args: [
        '--enable-unsafe-swiftshader', `--host-resolver-rules=${reglas}`,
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
 * afecta a las demás.
 */
export async function grabarAnimacion(config, opciones, { archivo, alProgresar, signal }) {
  const { directorio, hostsPermitidos, navegador: opcionesNavegador, ffmpegPath, limites, logger } = config;
  const { duracion, fps, formato, selector, ancho, alto, refresco, esperarSenal, fondo, modo } = opciones;
  const captura = modo === 'captura';
  const crudo = `${archivo}.captura.webm`;
  const { ruta, sufijo } = separarPath(opciones.path);

  const cancelada = () => new ErrorGrabacion('CANCELADA', 'La grabación fue cancelada', 409);
  const verificarCancelacion = () => {
    if (signal?.aborted) throw cancelada();
  };

  if (!(await resolverArchivo(directorio, ruta))) {
    throw new ErrorGrabacion('ANIMACION_NO_ENCONTRADA', `No existe la animación "${ruta}"`, 404);
  }
  verificarCancelacion();

  const avisos = [];
  const avisar = (texto) => {
    logger.warn(`[canvas-recorder] ${ruta}: ${texto}`);
    if (avisos.length < MAX_AVISOS && !avisos.includes(texto)) avisos.push(texto);
  };

  const navegador = await iniciarNavegador(opcionesNavegador, hostsPermitidos, captura);
  let codificador = null;
  let destino = null;
  let completa = false;
  let alAbortar;
  const aborto = new Promise((_, rechazar) => {
    alAbortar = () => rechazar(cancelada());
    signal?.addEventListener('abort', alAbortar, { once: true });
  });
  // Puede rechazarse cuando ya nadie la espera; la cancelación se informa por las carreras de abajo.
  aborto.catch(() => {});

  const esperar = (promesa, ms, codigo, mensaje) =>
    Promise.race([aborto, conLimite(promesa, ms, () => new ErrorGrabacion(codigo, mensaje, 422))]);

  try {
    verificarCancelacion();
    const contexto = await navegador.newContext({
      viewport: { width: ancho, height: alto },
      serviceWorkers: 'block',
    });

    await contexto.route('**/*', async (intercepcion) => {
      const url = new URL(intercepcion.request().url());
      try {
        if (url.origin === ORIGEN) {
          const local = await resolverArchivo(directorio, decodeURIComponent(url.pathname));
          if (local) return await intercepcion.fulfill({ path: local });
          if (url.pathname !== '/favicon.ico') avisar(`Recurso no encontrado: ${url.pathname}`);
          return await intercepcion.fulfill({ status: 404, body: '' });
        }
        if (hostsPermitidos.includes(url.hostname)) return await intercepcion.continue();
        avisar(`Recurso externo bloqueado: ${url.host} (ver hostsPermitidos)`);
        return await intercepcion.abort('blockedbyclient');
      } catch (error) {
        // Al cerrar el navegador quedan intercepciones a medio responder.
        logger.warn(`[canvas-recorder] No se pudo atender ${url.href}: ${error.message}`);
        return undefined;
      }
    });

    const pagina = await contexto.newPage();
    pagina.on('pageerror', (error) => avisar(`Error en la animación: ${error.message}`));
    pagina.on('dialog', (dialogo) => {
      dialogo.dismiss().catch((error) => avisar(`No se pudo cerrar un diálogo: ${error.message}`));
    });
    await pagina.addInitScript(instalarReloj, { refresco, audio: captura });
    if (captura) {
      await pagina.addInitScript(instalarCaptura);
      destino = await recibirGrabacion(pagina, crudo);
    }

    const vencimiento = Date.now() + limites.tiempoCargaMs;
    const restante = () => Math.max(1, vencimiento - Date.now());

    // 1. Carga completa del HTML y sus recursos.
    const rutaUrl = ruta.split('/').map(encodeURIComponent).join('/');
    await esperar(
      pagina.goto(`${ORIGEN}/${rutaUrl}${sufijo}`, { waitUntil: 'load', timeout: 0 }),
      restante(), 'CARGA_AGOTADA', 'La animación no terminó de cargar a tiempo'
    );
    try {
      // Recursos pedidos desde JS después de `load` (texturas, JSON, etc.).
      await Promise.race([
        aborto,
        pagina.waitForLoadState('networkidle', { timeout: Math.min(ESPERA_RED_MS, restante()) }),
      ]);
    } catch (error) {
      verificarCancelacion();
      avisar(`La red siguió activa tras la carga; se graba igual (${error.name})`);
    }

    // 2. Canvas presente y, si se pidió, señal listo(). Si ya está todo, el reloj
    //    no avanza y el video empieza en el primer cuadro de la animación.
    //    El plazo se controla entre consultas, para informar qué faltó y no un corte genérico.
    for (;;) {
      const estado = await esperar(
        pagina.evaluate((s) => window.__grabadorCanvasControl.estado(s), selector),
        limites.tiempoCuadroMs, 'CARGA_AGOTADA', 'La animación no respondió al terminar de cargar'
      );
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

    if (captura) {
      // Se graba la ventana: se reduce en proporción si supera el máximo, con lados pares.
      const escala = Math.min(1, limites.ladoMaximo / Math.max(ancho, alto));
      const par = (n) => Math.max(2, Math.round((n * escala) / 2) * 2);
      const tamano = { ancho: par(ancho), alto: par(alto) };

      await esperar(
        pagina.evaluate(() => window.__grabadorCaptura.iniciar()),
        limites.tiempoCuadroMs, 'GRABACION_ERROR', 'El navegador no pudo capturar la pestaña'
      );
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

      const control = new AbortController();
      const conversion = convertirCaptura({
        ffmpegPath, formato, entrada: crudo, archivo, duracion: segundos, ...tamano, signal: control.signal,
      });
      let cuadros;
      try {
        cuadros = await Promise.race([aborto, conversion]);
      } catch (error) {
        control.abort();
        await conversion.catch(() => {}); // el motivo ya se informa con `error`
        await rm(archivo, { force: true });
        throw error;
      }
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
    codificador = abrirCodificador({ ffmpegPath, formato, fps, archivo });
    const total = Math.max(1, Math.round(duracion * fps));
    let cuadros = 0;
    let terminada = false;
    while (cuadros < total && !terminada) {
      const captura = await esperar(
        pagina.evaluate((datos) => window.__grabadorCanvasControl.capturar(datos), {
          instante: lienzo.inicio + (cuadros * 1000) / fps,
          selector,
          fondo: lienzo.fondo,
        }),
        limites.tiempoCuadroMs, 'CUADRO_AGOTADO', `El cuadro ${cuadros + 1} tardó demasiado`
      );
      await Promise.race([aborto, codificador.escribir(Buffer.from(captura.png, 'base64'))]);
      cuadros += 1;
      terminada = captura.terminada;
      // El último tramo corresponde al cierre del archivo de video.
      alProgresar?.(Math.min(0.99, cuadros / total));
    }

    await Promise.race([aborto, codificador.finalizar()]);
    completa = true;
    alProgresar?.(1);
    return { archivo, formato, ancho: lienzo.ancho, alto: lienzo.alto, fps, cuadros, duracion: cuadros / fps, avisos };
  } catch (error) {
    throw traducirError(error);
  } finally {
    signal?.removeEventListener('abort', alAbortar);
    if (!completa && codificador) {
      await codificador.abortar();
      await rm(archivo, { force: true });
    }
    await destino?.close();
    await navegador.close().catch((error) => logger.error('[canvas-recorder] Error al cerrar Chromium:', error));
    if (captura) await rm(crudo, { force: true });
  }
}
