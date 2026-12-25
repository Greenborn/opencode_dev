import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Este módulo vive en src/ y el bundle en dist/: ambos a un nivel de la raíz del paquete.
export const MIGRACIONES_NOTIFICACIONES = resolve(
  dirname(fileURLToPath(import.meta.url)), '..', 'migrations', 'notificaciones',
);
