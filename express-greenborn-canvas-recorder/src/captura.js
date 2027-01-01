/**
 * Modo `captura`: graba la pestaña (todo lo visible y su sonido) mientras la
 * animación corre en tiempo real.
 */
import { open } from 'node:fs/promises';

export const ARGUMENTOS_CAPTURA = ['--auto-accept-this-tab-capture', '--autoplay-policy=no-user-gesture-required'];
const ESPERA_BARRA_MS = 500;
const TAMANO_MAXIMO = 500 * 1024 * 1024;

/**
 * Se ejecuta en la página antes que la animación (autocontenida). Guarda las
 * API reales por si la animación las reemplaza.
 */
export function instalarCaptura() {
  const medios = navigator.mediaDevices;
  const Grabadora = window.MediaRecorder;
  const Lector = window.FileReader;
  let grabadora = null;
  let flujo = null;
  let pistas = [];
  let envios = Promise.resolve();

  const aBase64 = (blob) => new Promise((resolver, rechazar) => {
    const lector = new Lector();
    lector.onload = () => resolver(lector.result.slice(lector.result.indexOf('base64,') + 7));
    lector.onerror = () => rechazar(lector.error);
    lector.readAsDataURL(blob);
  });

  window.__grabadorCaptura = {
    compartir: async () => {
      flujo = await medios.getDisplayMedia({
        preferCurrentTab: true,
        video: { frameRate: 60 },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      pistas = flujo.getTracks();
    },
    iniciar: async () => {
      grabadora = new Grabadora(flujo, { mimeType: 'video/webm;codecs=vp8,opus', videoBitsPerSecond: 16e6 });
      grabadora.ondataavailable = (evento) => {
        envios = envios.then(async () => window.__grabadorTrozo(await aBase64(evento.data)));
      };
      grabadora.start(1000);
    },
    detener: async () => {
      await new Promise((resolver) => {
        grabadora.onstop = resolver;
        grabadora.stop();
      });
      for (const pista of pistas) pista.stop();
      await envios;
    },
  };
}

/**
 * Algunos Chromium (entre ellos el de Playwright) muestran al compartir una barra
 * que achica la pestaña y recorta la parte de abajo: se le devuelve su tamaño.
 */
export async function restaurarTamano(pagina, { ancho, alto }, logger) {
  await new Promise((resolver) => setTimeout(resolver, ESPERA_BARRA_MS));
  try {
    const sesion = await pagina.context().newCDPSession(pagina);
    const { windowId } = await sesion.send('Browser.getWindowForTarget');
    await sesion.send('Browser.setContentsSize', { windowId, width: ancho, height: alto });
    await sesion.detach();
  } catch (error) {
    // Versiones sin Browser.setContentsSize: se graba igual.
    logger.warn(`[canvas-recorder] No se pudo ajustar la ventana para la captura: ${error.message}`);
  }
  await new Promise((resolver) => setTimeout(resolver, ESPERA_BARRA_MS));
}

/** Prepara la recepción de la grabación cruda en `archivo`. */
export async function recibirGrabacion(pagina, archivo) {
  const destino = await open(archivo, 'w');
  let escritos = 0;
  await pagina.exposeFunction('__grabadorTrozo', async (trozo) => {
    const datos = Buffer.from(String(trozo), 'base64');
    escritos += datos.length;
    if (escritos > TAMANO_MAXIMO) throw new Error('La captura superó el tamaño máximo');
    await destino.write(datos);
  });
  return destino;
}
