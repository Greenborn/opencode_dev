// Medición de asignaciones para el camino caliente.
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';

// `node --test` no pasa --expose-gc a los subprocesos: se activa desde acá.
setFlagsFromString('--expose-gc');
const recolectar = globalThis.gc ?? runInNewContext('gc');

/**
 * Bytes de heap por llamada a `fn(i)`. Calienta antes para que el JIT no cuente; toma el mínimo de varias rondas
 * porque el ruido (otros temporizadores, el propio motor) solo suma.
 */
export function bytesPorLlamada(fn, { vueltas = 5000, rondas = 5 } = {}) {
  for (let i = 0; i < vueltas * 2; i++) fn(i);
  let minimo = Infinity;
  for (let r = 0; r < rondas; r++) {
    recolectar();
    const antes = process.memoryUsage().heapUsed;
    for (let i = 0; i < vueltas; i++) fn(i);
    const usados = process.memoryUsage().heapUsed - antes;
    // Negativo: corrió el recolector en el medio y la ronda no sirve.
    if (usados >= 0 && usados < minimo) minimo = usados;
  }
  if (minimo === Infinity) throw new Error('bytesPorLlamada: el recolector corrió en todas las rondas; bajar "vueltas"');
  return minimo / vueltas;
}

/** Umbral de "cero asignaciones": deja lugar al ruido fijo de la medición, no a un objeto por llamada (16 bytes o más). */
export const SIN_ASIGNACIONES = 2;
