/** Publica `frontend/dist`; con `--plantilla`, el `index.html` fuente (para `vite dev`). */
import { DIST, PLANTILLA } from '../src/entorno.js';
import { conEstatico } from './estatico.js';

const origen = process.argv.includes('--plantilla') ? { plantilla: PLANTILLA } : { compilado: DIST };
await conEstatico((estatico) => estatico.publicar(origen));
