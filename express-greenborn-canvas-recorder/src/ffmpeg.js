import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { open } from 'node:fs/promises';
import { ErrorGrabacion } from './errores.js';

// Matriz BT.709 explícita: sin ella los reproductores corren los colores en HD.
const YUV = 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p';
const COLOR = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];

const CODIFICACION = {
  mp4: ['-vf', YUV, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', ...COLOR, '-movflags', '+faststart'],
  webm: ['-vf', YUV, '-c:v', 'libvpx-vp9', '-crf', '28', '-b:v', '0', '-row-mt', '1', '-cpu-used', '4', ...COLOR],
  // Paleta por cuadro: evita retener todos los cuadros en memoria.
  gif: ['-filter_complex', 'split[a][b];[a]palettegen=stats_mode=single[p];[b][p]paletteuse=new=1', '-loop', '0'],
};

const AUDIO = {
  mp4: ['-c:a', 'aac', '-b:a', '192k'],
  webm: ['-c:a', 'libopus', '-b:a', '160k'],
};

// PCM intermedio del sonido: s16le estéreo a 48 kHz.
const HZ = 48000;
const CANALES = 2;
const BYTES_POR_MUESTRA = 2 * CANALES;

/** Argumentos de video del formato, con escalado y tope de tasa opcionales. */
function argumentosVideo(formato, { tamano, tasaMaxima } = {}) {
  const video = [...CODIFICACION[formato]];
  if (tamano) {
    const escala = `scale=${tamano.ancho}:${tamano.alto}`;
    video[1] = formato === 'gif'
      ? `${escala},${video[1]}`
      : `${escala}:out_color_matrix=bt709:out_range=tv,format=yuv420p`;
  }
  if (tasaMaxima && formato !== 'gif') {
    // VP9 solo admite `-maxrate` con un `-b:v` distinto de 0 (calidad restringida).
    if (formato === 'webm') video.push('-b:v', String(tasaMaxima));
    video.push('-maxrate', String(tasaMaxima), '-bufsize', String(tasaMaxima * 2));
  }
  return video;
}

/**
 * Abre un ffmpeg que recibe cuadros PNG por stdin y escribe `archivo`.
 * `tamano` ({ ancho, alto }) escala los cuadros y `tasaMaxima` (bits por segundo) limita la tasa; son opcionales.
 */
export function abrirCodificador({ ffmpegPath, formato, fps, archivo, tamano, tasaMaxima }) {
  const proceso = spawn(
    ffmpegPath,
    [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(fps), '-i', 'pipe:0',
      '-an', ...argumentosVideo(formato, { tamano, tasaMaxima }), '-f', formato, archivo,
    ],
    { stdio: ['pipe', 'ignore', 'pipe'] }
  );

  let detalle = '';
  let fallo = null;
  proceso.stderr.on('data', (datos) => {
    detalle = (detalle + datos).slice(-2000);
  });

  const cierre = new Promise((resolver) => {
    proceso.once('error', (error) => {
      fallo = error.code === 'ENOENT'
        ? new ErrorGrabacion('FFMPEG_NO_DISPONIBLE', `No se encontró ffmpeg en "${ffmpegPath}"`)
        : new ErrorGrabacion('FFMPEG_ERROR', `No se pudo iniciar ffmpeg: ${error.message}`);
      resolver();
    });
    proceso.once('close', (codigo) => {
      if (codigo !== 0 && !fallo) {
        fallo = new ErrorGrabacion('FFMPEG_ERROR', `ffmpeg terminó con código ${codigo}: ${detalle.trim()}`);
      }
      resolver();
    });
  });

  // Un EPIPE solo indica que ffmpeg terminó: la causa la informa `cierre`.
  proceso.stdin.on('error', (error) => {
    detalle = `${detalle}\n[stdin] ${error.message}`.slice(-2000);
  });

  return {
    async escribir(cuadro) {
      if (!fallo && proceso.stdin.writable && !proceso.stdin.write(cuadro)) {
        // Si ffmpeg muere, `drain` rechaza con EPIPE antes del cierre: la causa la informa `cierre`.
        const drenado = once(proceso.stdin, 'drain').catch((error) => {
          detalle = `${detalle}\n[stdin] ${error.message}`.slice(-2000);
        });
        await Promise.race([drenado, cierre]);
      }
      if (fallo || !proceso.stdin.writable) {
        await cierre;
        throw fallo ?? new ErrorGrabacion('FFMPEG_ERROR', 'ffmpeg terminó antes de recibir todos los cuadros');
      }
    },
    async finalizar() {
      proceso.stdin.end();
      await cierre;
      if (fallo) throw fallo;
    },
    /** Termina el proceso propio (si sigue vivo) y espera su cierre. */
    async abortar() {
      if (proceso.pid && proceso.exitCode === null && proceso.signalCode === null) proceso.kill('SIGKILL');
      await cierre;
    },
  };
}

/**
 * Convierte la grabación de la pestaña conservando el instante de cada cuadro.
 * Devuelve la cantidad de cuadros del video.
 */
export async function convertirCaptura(opciones) {
  try {
    return await ejecutarConversion(opciones, ['-fps_mode', 'passthrough']);
  } catch (error) {
    // `-fps_mode` existe desde ffmpeg 5.1; las versiones anteriores usan `-vsync`.
    if (!/Unrecognized option 'fps_mode'/.test(error.message)) throw error;
    console.log('[canvas-recorder] ffmpeg sin -fps_mode; se reintenta con -vsync');
    return ejecutarConversion(opciones, ['-vsync', 'passthrough']);
  }
}

async function ejecutarConversion({ ffmpegPath, formato, entrada, archivo, duracion, ancho, alto, signal }, ritmo) {
  let cuadros = 0;
  await ejecutar(
    ffmpegPath,
    [
      '-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1', '-y',
      // Formato y protocolo fijos: la página no debe lograr que sus bytes se lean como una lista de reproducción.
      '-protocol_whitelist', 'file', '-f', 'matroska', '-i', entrada,
      '-t', String(duracion), ...ritmo, ...argumentosVideo(formato, { tamano: { ancho, alto } }), ...AUDIO[formato],
      '-f', formato, archivo,
    ],
    {
      signal,
      alSalida(datos) {
        for (const [, n] of String(datos).matchAll(/^frame=\s*(\d+)/gm)) cuadros = Number(n);
      },
    }
  );
  return cuadros;
}

/**
 * Une el video ya codificado (se copia, sin recodificar) con el sonido PCM s16le estéreo a 48 kHz.
 * `formato` es 'mp4' o 'webm' y `video` debe estar en ese mismo contenedor.
 */
export async function unir({ ffmpegPath, formato, video, pcm, archivo, signal }) {
  await ejecutar(
    ffmpegPath,
    [
      '-hide_banner', '-loglevel', 'error', '-nostats', '-nostdin', '-y',
      '-protocol_whitelist', 'file', '-f', formato === 'webm' ? 'matroska' : 'mov', '-i', video,
      '-protocol_whitelist', 'file', '-f', 's16le', '-ar', String(HZ), '-ac', String(CANALES), '-i', pcm,
      '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', ...AUDIO[formato],
      ...(formato === 'mp4' ? ['-movflags', '+faststart'] : []),
      '-f', formato, archivo,
    ],
    { signal }
  );
}

/**
 * Deja el PCM s16le estéreo con exactamente `muestras` muestras por canal:
 * lo recorta o lo completa con silencio. Si no existe, lo crea en silencio.
 */
export async function ajustarPcm(archivo, muestras) {
  const descriptor = await open(archivo, 'a');
  try {
    await descriptor.truncate(muestras * BYTES_POR_MUESTRA);
  } finally {
    await descriptor.close();
  }
}

/** Ejecuta ffmpeg hasta el final. Abortar `signal` mata solo este proceso. */
async function ejecutar(ffmpegPath, argumentos, { signal, alSalida } = {}) {
  const proceso = spawn(ffmpegPath, argumentos, { stdio: ['ignore', 'pipe', 'pipe'], signal, killSignal: 'SIGKILL' });
  let detalle = '';
  proceso.stdout.on('data', (datos) => alSalida?.(datos));
  proceso.stderr.on('data', (datos) => {
    detalle = (detalle + datos).slice(-2000);
  });
  const codigo = await new Promise((resolver, rechazar) => {
    let fallo = null;
    proceso.once('error', (error) => {
      fallo = error;
    });
    proceso.once('close', (salida) => {
      if (!fallo) resolver(salida);
      else if (fallo.code === 'ENOENT') rechazar(new ErrorGrabacion('FFMPEG_NO_DISPONIBLE', `No se encontró ffmpeg en "${ffmpegPath}"`));
      else rechazar(new ErrorGrabacion('FFMPEG_ERROR', fallo.message));
    });
  });
  if (codigo !== 0) throw new ErrorGrabacion('FFMPEG_ERROR', `ffmpeg terminó con código ${codigo}: ${detalle.trim()}`);
}
