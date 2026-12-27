// Eje y orden del par. Tarea T04 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';

// Percentil con interpolación lineal sobre valores ya ordenados.
function percentil(ordenados, p) {
  const pos = p * (ordenados.length - 1), i = Math.floor(pos);
  const j = Math.min(ordenados.length - 1, i + 1);
  return ordenados[i] + (ordenados[j] - ordenados[i]) * (pos - i);
}

/**
 * @param {import('../nucleo/mapas.js').Pares} pares
 * @returns {{eje:'horizontal'|'vertical', invertido:boolean, ambiguo:boolean, medianaX:number, medianaY:number}}
 * medianaX y medianaY: medianas de xi - xd e yi - yd. `invertido` y `ambiguo` se miden sobre el eje elegido.
 * @throws {ErrorProfundidad} POCAS_COINCIDENCIAS si no hay ningún par
 */
export function analizarDesplazamiento(pares) {
  if (pares === null || typeof pares !== 'object' || !Number.isInteger(pares.length)) {
    throw new ErrorProfundidad('OPCION_INVALIDA', 'pares: se espera un arreglo de 4 valores por par', { clave: 'pares' });
  }
  if (pares.length === 0 || pares.length % 4 !== 0) {
    throw new ErrorProfundidad('POCAS_COINCIDENCIAS', 'no hay coincidencias entre las dos fotos', { cantidad: Math.floor(pares.length / 4), minimo: 1 });
  }
  const n = pares.length / 4;
  const dx = new Float64Array(n), dy = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    dx[i] = pares[4 * i] - pares[4 * i + 2];
    dy[i] = pares[4 * i + 1] - pares[4 * i + 3];
  }
  dx.sort();
  dy.sort();
  const medianaX = percentil(dx, 0.5), medianaY = percentil(dy, 0.5);
  const eje = Math.abs(medianaY) > 1.5 * Math.abs(medianaX) ? 'vertical' : 'horizontal';
  const propio = eje === 'vertical' ? dy : dx;
  return {
    eje,
    invertido: (eje === 'vertical' ? medianaY : medianaX) < 0,
    ambiguo: percentil(propio, 0.1) < 0 && percentil(propio, 0.9) > 0,
    medianaX,
    medianaY,
  };
}
