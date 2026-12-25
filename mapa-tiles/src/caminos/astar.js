import { ErrorMapaTiles } from '../nucleo/errores.js';
import { crearMonticulo, describirTopologia } from './rejilla.js';

const DIAGONAL_EXTRA = Math.SQRT2 - 1;
const BUSQUEDA_MAXIMA = 0x7fffffff;

/**
 * A* con montículo binario sobre TypedArrays reutilizados. `buscar` devuelve la cantidad de tiles escritos en `salida`, 0 si no hay camino.
 * `salida` es un Int32Array de pares tx, ty, con origen y destino. También devuelve 0 con un extremo bloqueado o fuera de la
 * ventana, o al agotar `maximoNodos` (nodos expandidos). Si el camino no entra en `salida`, lanza OPCION_INVALIDA.
 */
export function crearBuscador({ rejilla }) {
  if (typeof rejilla !== 'object' || rejilla === null) throw new ErrorMapaTiles('OPCION_INVALIDA', `crearBuscador: falta la rejilla (${rejilla})`);
  const { ancho, alto, x: rx, y: ry } = rejilla;
  const { n, eje, par, heuristica, dx, dy, recta } = describirTopologia(rejilla.topologia);
  const signo = par === 1 ? -1 : 1;
  const total = ancho * alto;
  const g = new Float32Array(total), f = new Float32Array(total);
  const padre = new Int32Array(total);
  const marca = new Uint32Array(total);      // 2*b: abierto en la búsqueda b; 2*b + 1: cerrado
  const abiertos = crearMonticulo(total, f, g);
  let busqueda = 0;

  // Escribe en f en lugar de devolver el valor: un flotante devuelto puede costar una asignación.
  function estimar(v, ax, ay, bx, by) {
    let h;
    if (heuristica < 2) {
      const mx = Math.abs(bx - ax), my = Math.abs(by - ay);
      if (heuristica === 1) h = mx + my;
      else h = mx > my ? mx + DIAGONAL_EXTRA * my : my + DIAGONAL_EXTRA * mx;
    } else if (heuristica < 4) {
      // Coordenadas cúbicas: q, r y -q - r.
      let dq, dr;
      if (heuristica === 2) {
        dq = (bx - ((by + signo * (by & 1)) >> 1)) - (ax - ((ay + signo * (ay & 1)) >> 1));
        dr = by - ay;
      } else {
        dq = bx - ax;
        dr = (by - ((bx + signo * (bx & 1)) >> 1)) - (ay - ((ax + signo * (ax & 1)) >> 1));
      }
      h = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
    } else if (heuristica === 4) {
      const medias = 2 * (bx - ax) + ((by & 1) === par ? 1 : 0) - ((ay & 1) === par ? 1 : 0);
      h = Math.max(Math.abs(medias), Math.abs(by - ay));
    } else {
      const medias = 2 * (by - ay) + ((bx & 1) === par ? 1 : 0) - ((ax & 1) === par ? 1 : 0);
      h = Math.max(Math.abs(bx - ax), Math.abs(medias));
    }
    f[v] = g[v] + h;
  }

  return {
    buscar(ox, oy, destinoX, destinoY, salida, maximoNodos = Infinity) {
      const costos = rejilla.costos;
      const olx = ox - rx, oly = oy - ry, dlx = destinoX - rx, dly = destinoY - ry;
      if (!(olx >= 0 && oly >= 0 && olx < ancho && oly < alto && dlx >= 0 && dly >= 0 && dlx < ancho && dly < alto)) return 0;
      const origen = oly * ancho + olx, destino = dly * ancho + dlx;
      if (costos[origen] === 0 || costos[destino] === 0) return 0;
      if (busqueda === BUSQUEDA_MAXIMA) {
        marca.fill(0);
        busqueda = 0;
      }
      busqueda++;
      const abierto = (busqueda * 2) >>> 0, cerrado = (abierto + 1) >>> 0;
      abiertos.vaciar();
      g[origen] = 0;
      padre[origen] = -1;
      marca[origen] = abierto;
      estimar(origen, ox, oy, destinoX, destinoY);
      abiertos.agregar(origen);
      let expandidos = 0;
      for (let actual = abiertos.sacar(); actual >= 0; actual = abiertos.sacar()) {
        if (actual === destino) return reconstruir(destino, salida);
        if (expandidos >= maximoNodos) return 0;
        expandidos++;
        marca[actual] = cerrado;
        const ly = (actual / ancho) | 0, lx = actual - ly * ancho;
        const base = (eje === 0 ? 0 : (eje === 1 ? ry + ly : rx + lx) & 1) << 3;
        for (let k = 0; k < n; k++) {
          const ex = dx[base + k], ey = dy[base + k];
          const vx = lx + ex, vy = ly + ey;
          if (vx < 0 || vy < 0 || vx >= ancho || vy >= alto) continue;
          const v = vy * ancho + vx;
          const costo = costos[v];
          if (costo === 0 || marca[v] === cerrado) continue;
          let paso = costo;
          if (recta && ex !== 0 && ey !== 0) {
            // No se cortan esquinas.
            if (costos[actual + ex] === 0 || costos[v - ex] === 0) continue;
            paso = costo * Math.SQRT2;
          }
          const nuevo = Math.fround(g[actual] + paso);
          const conocido = marca[v] === abierto;
          if (conocido && !(nuevo < g[v])) continue;
          g[v] = nuevo;
          padre[v] = actual;
          estimar(v, rx + vx, ry + vy, destinoX, destinoY);
          if (conocido) abiertos.reducir(v);
          else {
            marca[v] = abierto;
            abiertos.agregar(v);
          }
        }
      }
      return 0;
    },
  };

  function reconstruir(destino, salida) {
    let largo = 0;
    for (let v = destino; v >= 0; v = padre[v]) largo++;
    if (!(largo * 2 <= salida.length)) {
      throw new ErrorMapaTiles('OPCION_INVALIDA', `buscar: el camino tiene ${largo} tiles y salida solo admite ${salida.length >> 1}`);
    }
    let i = largo * 2;
    for (let v = destino; v >= 0; v = padre[v]) {
      const ly = (v / ancho) | 0;
      salida[--i] = ry + ly;
      salida[--i] = rx + v - ly * ancho;
    }
    return largo;
  }
}
