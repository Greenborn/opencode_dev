import { spawn } from 'node:child_process';
import { once } from 'node:events';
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

/** Abre un ffmpeg que recibe cuadros PNG por stdin y escribe `archivo`. */
export function abrirCodificador({ ffmpegPath, formato, fps, archivo }) {
  const proceso = spawn(
    ffmpegPath,
    [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(fps), '-i', 'pipe:0',
      '-an', ...CODIFICACION[formato], archivo,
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
        await Promise.race([once(proceso.stdin, 'drain'), cierre]);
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
export async function convertirCaptura({ ffmpegPath, formato, entrada, archivo, duracion, ancho, alto, signal }) {
  const audio = formato === 'mp4' ? ['-c:a', 'aac', '-b:a', '192k'] : ['-c:a', 'libopus', '-b:a', '160k'];
  const video = [...CODIFICACION[formato]];
  video[1] = `scale=${ancho}:${alto}:out_color_matrix=bt709:out_range=tv,format=yuv420p`;
  const proceso = spawn(
    ffmpegPath,
    [
      '-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1', '-y',
      '-i', entrada, '-t', String(duracion), '-fps_mode', 'passthrough', ...video, ...audio, archivo,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'], signal, killSignal: 'SIGKILL' }
  );
  let cuadros = 0;
  let detalle = '';
  proceso.stdout.on('data', (datos) => {
    for (const [, n] of String(datos).matchAll(/^frame=\s*(\d+)/gm)) cuadros = Number(n);
  });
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
  return cuadros;
}
