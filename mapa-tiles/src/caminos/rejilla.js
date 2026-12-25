import { BITS_CHUNK, ID_MAXIMO, MASCARA_CHUNK, MASCARA_ID } from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';

const RANGO = 1 << 24;             // se admite |tx|, |ty| < 2^24
const CELDAS_MAXIMAS = 1 << 22;    // 2048 x 2048: unos 90 MB por buscador

const opcionInvalida = mensaje => new ErrorMapaTiles('OPCION_INVALIDA', mensaje);

/**
 * Vecinos y heurística de una topología. Interno: lo usan la rejilla, el buscador y el campo de flujo.
 * Los vecinos van en el orden de las proyecciones (horario), así el opuesto de k es (k + n/2) % n.
 * `dx` y `dy` se indexan con `(paridad << 3) | k`; la paridad es `ty & 1` (eje 1), `tx & 1` (eje 2) o 0 (eje 0).
 */
export function describirTopologia(topologia) {
  const partes = /^(?:(recta)(4|8)|(hex|esc)([XY])-(par|impar))$/.exec(topologia);
  if (partes === null) throw opcionInvalida(`topologia desconocida: ${topologia}`);
  const [, recta, lados, familia, letra, indice] = partes;
  let eje = 0, heuristica, par = 0, pares;
  if (recta) {
    heuristica = lados === '8' ? 0 : 1;
    const recto = lados === '8'
      ? [0, -1, 1, -1, 1, 0, 1, 1, 0, 1, -1, 1, -1, 0, -1, -1]
      : [0, -1, 1, 0, 0, 1, -1, 0];
    pares = () => recto;
  } else {
    const enY = letra === 'Y', hex = familia === 'hex';
    eje = enY ? 1 : 2;
    par = indice === 'impar' ? 1 : 0;
    heuristica = (hex ? 2 : 4) + (enY ? 0 : 1);
    pares = d => {
      if (enY) return hex ? [d, -1, 1, 0, d, 1, d - 1, 1, -1, 0, d - 1, -1] : [d, -1, d, 1, d - 1, 1, d - 1, -1];
      return hex ? [0, -1, 1, d - 1, 1, d, 0, 1, -1, d, -1, d - 1] : [1, d - 1, 1, d, -1, d, -1, d - 1];
    };
  }
  const dx = new Int8Array(16), dy = new Int8Array(16);
  let n = 0;
  for (let p = 0; p < 2; p++) {
    const lista = pares(p === par ? 1 : 0);
    n = lista.length >> 1;
    for (let k = 0; k < n; k++) {
      dx[(p << 3) | k] = lista[2 * k];
      dy[(p << 3) | k] = lista[2 * k + 1];
    }
  }
  return { n, eje, par, heuristica, dx, dy, recta: eje === 0 };
}

/**
 * Montículo binario mínimo de índices de nodo, con posiciones para reducir claves. Interno.
 * A igual `clave` sale primero el de mayor `desempate`. Los arreglos se leen, no se copian.
 */
export function crearMonticulo(capacidad, clave, desempate) {
  const nodos = new Int32Array(capacidad);
  const posicion = new Int32Array(capacidad);
  let cantidad = 0;

  const antes = (a, b) => clave[a] < clave[b] || (clave[a] === clave[b] && desempate[a] > desempate[b]);

  function subir(nodo, i) {
    while (i > 0) {
      const p = (i - 1) >> 1, padre = nodos[p];
      if (!antes(nodo, padre)) break;
      nodos[i] = padre;
      posicion[padre] = i;
      i = p;
    }
    nodos[i] = nodo;
    posicion[nodo] = i;
  }

  return {
    vaciar() { cantidad = 0; },
    agregar(nodo) { subir(nodo, cantidad++); },
    /** La clave de un nodo que está adentro bajó. */
    reducir(nodo) { subir(nodo, posicion[nodo]); },
    /** @returns {number} el nodo mínimo, o -1 si está vacío */
    sacar() {
      if (cantidad === 0) return -1;
      const primero = nodos[0], ultimo = nodos[--cantidad];
      let i = 0;
      for (let h = 1; h < cantidad; h = 2 * i + 1) {
        if (h + 1 < cantidad && antes(nodos[h + 1], nodos[h])) h++;
        if (!antes(nodos[h], ultimo)) break;
        nodos[i] = nodos[h];
        posicion[nodos[i]] = i;
        i = h;
      }
      if (cantidad > 0) {
        nodos[i] = ultimo;
        posicion[ultimo] = i;
      }
      return primero;
    },
  };
}

/**
 * Ventana rectangular de costos: 0 bloquea, 1 a 255 es el costo de entrar. Nace con todo en 1.
 * Quien escribe `costos` directamente tiene que hacer `version++` para que el worker reciba el cambio.
 * @param {{x:number,y:number,ancho:number,alto:number,topologia:string}} opciones  en tiles; `topologia` es
 *   'recta4', 'recta8' o la de una proyección hexagonal o escalonada
 * @returns {{x:number,y:number,ancho:number,alto:number,topologia:string,costos:Uint8Array,version:number,fijarCosto:Function,cargarDeMapa:Function}}
 */
export function crearRejilla({ x, y, ancho, alto, topologia }) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(ancho) || !Number.isInteger(alto)
    || ancho < 1 || alto < 1 || x <= -RANGO || y <= -RANGO || x + ancho > RANGO || y + alto > RANGO) {
    throw opcionInvalida(`rejilla: ventana inválida (${x}, ${y}, ${ancho}, ${alto})`);
  }
  if (ancho * alto > CELDAS_MAXIMAS) throw opcionInvalida(`rejilla: ${ancho} x ${alto} supera ${CELDAS_MAXIMAS} celdas`);
  describirTopologia(topologia);   // solo valida

  const rejilla = {
    x, y, ancho, alto, topologia,
    costos: new Uint8Array(ancho * alto).fill(1),
    version: 1,

    /** @returns {boolean} true si cambió; fuera de la ventana, false */
    fijarCosto(tx, ty, costo) {
      if (costo !== (costo & 255)) throw opcionInvalida(`fijarCosto: el costo va de 0 a 255 (${costo})`);
      const lx = tx - x, ly = ty - y;
      if (!(lx >= 0 && ly >= 0 && lx < ancho && ly < alto)) return false;
      const i = ly * ancho + lx;
      if (rejilla.costos[i] === costo) return false;
      rejilla.costos[i] = costo;
      rejilla.version++;
      return true;
    },

    /** Toma cada costo de `costoDeId[id]`; las celdas sin datos usan `costoDeId[0]`. */
    cargarDeMapa(mapa, capa, costoDeId) {
      if (costoDeId?.length !== ID_MAXIMO + 1) {
        throw opcionInvalida(`cargarDeMapa espera un costoDeId de ${ID_MAXIMO + 1} entradas (largo ${costoDeId?.length})`);
      }
      if (!Number.isInteger(capa) || capa < 0 || capa >= mapa.capas.length) {
        throw new ErrorMapaTiles('CAPA_DESCONOCIDA', `no existe la capa con índice ${capa}`);
      }
      const costos = rejilla.costos, almacen = mapa.almacen, vacia = costoDeId[0];
      const x1 = x + ancho, y1 = y + alto;
      for (let cy = y >> BITS_CHUNK; cy <= (y1 - 1) >> BITS_CHUNK; cy++) {
        const ty0 = Math.max(y, cy << BITS_CHUNK), ty1 = Math.min(y1, (cy + 1) << BITS_CHUNK);
        for (let cx = x >> BITS_CHUNK; cx <= (x1 - 1) >> BITS_CHUNK; cx++) {
          const tx0 = Math.max(x, cx << BITS_CHUNK), tx1 = Math.min(x1, (cx + 1) << BITS_CHUNK);
          const i = mapa.indiceChunk(capa, cx, cy);
          for (let ty = ty0; ty < ty1; ty++) {
            let d = (ty - y) * ancho + (tx0 - x);
            if (i < 0) {
              costos.fill(vacia, d, d + tx1 - tx0);
              continue;
            }
            const pagina = almacen.paginas[i >> 6];
            let p = almacen.desplazamiento(i) + ((ty & MASCARA_CHUNK) << BITS_CHUNK) + (tx0 & MASCARA_CHUNK);
            for (let tx = tx0; tx < tx1; tx++) costos[d++] = costoDeId[pagina[p++] & MASCARA_ID];
          }
        }
      }
      rejilla.version++;
    },
  };
  return rejilla;
}
