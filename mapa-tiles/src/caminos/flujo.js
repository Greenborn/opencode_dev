import { ErrorMapaTiles } from '../nucleo/errores.js';
import { crearMonticulo, describirTopologia } from './rejilla.js';

/**
 * Campo de flujo hacia uno o más destinos: una sola pasada para muchas unidades.
 * `calcular(destinos, n)` recibe n pares tx, ty; los bloqueados o fuera de la ventana se ignoran.
 * `direccion(tx, ty, salida)` escribe en `salida` el paso (dx, dy) al vecino de menor costo; devuelve false en un destino,
 * en una celda bloqueada, sin camino o fuera de la ventana. Después de cambiar costos hay que volver a calcular.
 */
export function crearCampoFlujo({ rejilla }) {
  if (typeof rejilla !== 'object' || rejilla === null) throw new ErrorMapaTiles('OPCION_INVALIDA', `crearCampoFlujo: falta la rejilla (${rejilla})`);
  const { ancho, alto, x: rx, y: ry } = rejilla;
  const { n, eje, dx, dy, recta } = describirTopologia(rejilla.topologia);
  const mitad = n >> 1;
  const total = ancho * alto;
  const distancia = new Float32Array(total);
  const direcciones = new Uint8Array(total);     // 0: ninguna; k + 1: vecino k
  const abiertos = crearMonticulo(total, distancia, distancia);

  const paridad = (lx, ly) => (eje === 0 ? 0 : (eje === 1 ? ry + ly : rx + lx) & 1) << 3;

  return {
    calcular(destinos, cantidad) {
      if (!Number.isInteger(cantidad) || cantidad < 0 || !(cantidad * 2 <= destinos?.length)) {
        throw new ErrorMapaTiles('OPCION_INVALIDA', `calcular: cantidad de destinos inválida (${cantidad}, largo ${destinos?.length})`);
      }
      const costos = rejilla.costos;
      distancia.fill(Infinity);
      direcciones.fill(0);
      abiertos.vaciar();
      for (let d = 0; d < cantidad; d++) {
        const lx = destinos[2 * d] - rx, ly = destinos[2 * d + 1] - ry;
        if (!(lx >= 0 && ly >= 0 && lx < ancho && ly < alto)) continue;
        const v = ly * ancho + lx;
        if (costos[v] === 0 || distancia[v] === 0) continue;
        distancia[v] = 0;
        abiertos.agregar(v);
      }
      // Dijkstra al revés: el paso u → actual cuesta entrar en actual.
      for (let actual = abiertos.sacar(); actual >= 0; actual = abiertos.sacar()) {
        const ly = (actual / ancho) | 0, lx = actual - ly * ancho;
        const base = paridad(lx, ly);
        const costo = costos[actual];
        for (let k = 0; k < n; k++) {
          const ex = dx[base + k], ey = dy[base + k];
          const ux = lx + ex, uy = ly + ey;
          if (ux < 0 || uy < 0 || ux >= ancho || uy >= alto) continue;
          const u = uy * ancho + ux;
          if (costos[u] === 0) continue;
          let paso = costo;
          if (recta && ex !== 0 && ey !== 0) {
            if (costos[actual + ex] === 0 || costos[u - ex] === 0) continue;
            paso = costo * Math.SQRT2;
          }
          const nueva = Math.fround(distancia[actual] + paso);
          const anterior = distancia[u];
          if (!(nueva < anterior)) continue;
          distancia[u] = nueva;
          direcciones[u] = (k < mitad ? k + mitad : k - mitad) + 1;
          if (anterior === Infinity) abiertos.agregar(u);
          else abiertos.reducir(u);
        }
      }
    },

    direccion(tx, ty, salida) {
      const lx = tx - rx, ly = ty - ry;
      if (!(lx >= 0 && ly >= 0 && lx < ancho && ly < alto)) return false;
      const k = direcciones[ly * ancho + lx] - 1;
      if (k < 0) return false;
      const i = paridad(lx, ly) + k;
      salida[0] = dx[i];
      salida[1] = dy[i];
      return true;
    },
  };
}
