// Graba una animación de demo/animaciones en salida/, sin servidor.
// Uso: CHROMIUM_PATH=/usr/bin/chromium npm run demo -- [mp4|webm|gif]
import { join } from 'node:path';
import { createCanvasRecorder } from '../src/index.js';

const formato = process.argv[2] ?? 'mp4';
const grabador = createCanvasRecorder({
  directorio: join(import.meta.dirname, 'animaciones'),
  navegador: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
});

console.time('grabación');
const resultado = await grabador.grabar(
  { path: 'orbitas.html', duracion: 4, formato },
  {
    archivo: join(import.meta.dirname, '..', 'salida', `orbitas.${formato}`),
    alProgresar: (p) => process.stdout.write(`\r${Math.round(p * 100)} %  `),
  }
);
console.log();
console.timeEnd('grabación');
console.log(resultado);
