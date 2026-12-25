// Mapa: proyección + capas + almacén de chunks. Contrato en PLAN_MAPA_TILES.md, sección 5.3.
import { crearAlmacen } from './almacen.js';
import {
  BITS_CHUNK, CAPAS_MAXIMAS, CELDAS_CHUNK, CHUNK_ANIMADO, CHUNK_OPACO, ID_MAXIMO, LADO_CHUNK, MASCARA_CHUNK, MASCARA_ID,
} from './constantes.js';
import { ErrorMapaTiles } from './errores.js';

const RANGO = 1 << 24;   // se admite |tx|, |ty| < 2^24

const opcionInvalida = mensaje => new ErrorMapaTiles('OPCION_INVALIDA', mensaje);

function validarLimites(limites) {
  if (limites === null) return null;
  const { x, y, ancho, alto } = limites;
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(ancho) || !Number.isInteger(alto)
    || ancho < 1 || alto < 1 || x <= -RANGO || y <= -RANGO || x + ancho > RANGO || y + alto > RANGO) {
    throw opcionInvalida(`limites inválidos (${JSON.stringify(limites)})`);
  }
  return Object.freeze({ x, y, ancho, alto });
}

function validarRect(x, y, ancho, alto) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(ancho) || !Number.isInteger(alto) || ancho < 0 || alto < 0) {
    throw opcionInvalida(`rectángulo inválido (${x}, ${y}, ${ancho}, ${alto})`);
  }
}

function validarBuffer(nombre, buffer, desde, largo) {
  if (!buffer || !Number.isInteger(desde) || desde < 0 || !(desde + largo <= buffer.length)) {
    throw opcionInvalida(`${nombre}: no alcanza para ${largo} celdas desde ${desde} (largo ${buffer?.length})`);
  }
}

/**
 * @param {Object} opciones
 * @param {Object} opciones.proyeccion  objeto de `@greenborn/mapa-tiles/proyecciones`
 * @param {{x:number,y:number,ancho:number,alto:number}|null} [opciones.limites]  en tiles; null = infinito
 * @param {number} [opciones.chunksIniciales]  capacidad inicial del almacén (crece por duplicación)
 * @returns {Object} Mapa: { proyeccion, limites, capas, almacen, version, agregarCapa, capa, obtenerCelda, fijarCelda,
 *   rellenar, leerRect, escribirRect, fijarChunk, quitarChunk, indiceChunk, usarBanderas, bytes }
 */
export function crearMapa({ proyeccion, limites = null, chunksIniciales = 64 }) {
  if (typeof proyeccion !== 'object' || proyeccion === null) throw opcionInvalida(`falta la proyeccion (${proyeccion})`);
  const limitesMapa = validarLimites(limites);
  const minX = limitesMapa === null ? 1 - RANGO : limitesMapa.x;
  const minY = limitesMapa === null ? 1 - RANGO : limitesMapa.y;
  const maxX = limitesMapa === null ? RANGO : limitesMapa.x + limitesMapa.ancho;   // excluido
  const maxY = limitesMapa === null ? RANGO : limitesMapa.y + limitesMapa.alto;
  const almacen = crearAlmacen({ chunksIniciales });
  const capas = [];
  let opacos = null, animados = null;

  function exigirCapa(capa) {
    if (!Number.isInteger(capa) || capa < 0 || capa >= capas.length) {
      throw new ErrorMapaTiles('CAPA_DESCONOCIDA', `no existe la capa con índice ${capa}`);
    }
  }

  const esOpaca = celda => (celda & MASCARA_ID) !== 0 && opacos[celda & MASCARA_ID] !== 0;

  function todoOpaco(i) {
    const pagina = almacen.paginas[i >> 6], desde = almacen.desplazamiento(i);
    for (let p = desde; p < desde + CELDAS_CHUNK; p++) if (!esOpaca(pagina[p])) return false;
    return true;
  }

  /** Recalcula llenas y banderas de un chunk recorriendo sus 1024 celdas. */
  function recalcular(i) {
    const pagina = almacen.paginas[i >> 6], desde = almacen.desplazamiento(i);
    let llenas = 0, animado = false;
    for (let p = desde; p < desde + CELDAS_CHUNK; p++) {
      const celda = pagina[p];
      if (celda !== 0) llenas++;
      if (animados !== null && animados[celda & MASCARA_ID] !== 0) animado = true;
    }
    let banderas = animado ? CHUNK_ANIMADO : 0;
    if (opacos !== null && llenas === CELDAS_CHUNK && todoOpaco(i)) banderas |= CHUNK_OPACO;
    almacen.llenas[i] = llenas;
    almacen.banderas[i] = banderas;
  }

  /** Cierra la edición de un chunk que cambió: versión, banderas y liberación si quedó vacío. */
  function cerrarEdicion(i, llenas, apagarOpaco, encenderAnimado) {
    mapa.version++;
    if (llenas === 0) {
      almacen.liberar(i);
      return;
    }
    almacen.llenas[i] = llenas;
    almacen.version[i] = mapa.version;
    let banderas = almacen.banderas[i];
    if (encenderAnimado) banderas |= CHUNK_ANIMADO;
    if (apagarOpaco) banderas &= ~CHUNK_OPACO;
    else if ((banderas & CHUNK_OPACO) === 0 && llenas === CELDAS_CHUNK && opacos !== null && todoOpaco(i)) banderas |= CHUNK_OPACO;
    almacen.banderas[i] = banderas;
  }

  /** Escribe un rectángulo desde `origen` (por filas) o, si es null, con `valor`. Recorre por chunk. */
  function escribirZona(capa, x, y, ancho, alto, origen, desde, valor) {
    const x0 = Math.max(x, minX), y0 = Math.max(y, minY);
    const x1 = Math.min(x + ancho, maxX), y1 = Math.min(y + alto, maxY);
    if (x0 >= x1 || y0 >= y1) return 0;
    let total = 0;
    for (let cy = y0 >> BITS_CHUNK; cy <= (y1 - 1) >> BITS_CHUNK; cy++) {
      const ty0 = Math.max(y0, cy << BITS_CHUNK), ty1 = Math.min(y1, (cy + 1) << BITS_CHUNK);
      for (let cx = x0 >> BITS_CHUNK; cx <= (x1 - 1) >> BITS_CHUNK; cx++) {
        const tx0 = Math.max(x0, cx << BITS_CHUNK), tx1 = Math.min(x1, (cx + 1) << BITS_CHUNK);
        const n = tx1 - tx0;
        let i = almacen.buscar(capa, cx, cy);
        if (i < 0) {
          // No crear un chunk para escribir solo ceros.
          let hayDatos = origen === null && valor !== 0;
          for (let ty = ty0; origen !== null && !hayDatos && ty < ty1; ty++) {
            const s = desde + (ty - y) * ancho + (tx0 - x);
            for (let k = 0; k < n; k++) if ((origen[s + k] & 0xffff) !== 0) { hayDatos = true; break; }
          }
          if (!hayDatos) continue;
          i = almacen.crear(capa, cx, cy);
        }
        const pagina = almacen.paginas[i >> 6], base = almacen.desplazamiento(i);
        let cambiadas = 0, llenas = almacen.llenas[i], apagarOpaco = false, encenderAnimado = false;
        for (let ty = ty0; ty < ty1; ty++) {
          const p = base + ((ty & MASCARA_CHUNK) << BITS_CHUNK) + (tx0 & MASCARA_CHUNK);
          const antes = cambiadas;
          // Sin saltos dentro del bucle: es el camino de los pinceles y de la carga por zonas.
          if (origen === null) {
            for (let k = 0; k < n; k++) {
              const anterior = pagina[p + k];
              cambiadas += (anterior !== valor) | 0;
              llenas += ((valor !== 0) | 0) - ((anterior !== 0) | 0);
              pagina[p + k] = valor;
            }
          } else {
            const s = desde + (ty - y) * ancho + (tx0 - x);
            for (let k = 0; k < n; k++) {
              const nueva = origen[s + k] & 0xffff, anterior = pagina[p + k];
              cambiadas += (anterior !== nueva) | 0;
              llenas += ((nueva !== 0) | 0) - ((anterior !== 0) | 0);
              pagina[p + k] = nueva;
            }
          }
          if (cambiadas === antes || (opacos === null && animados === null)) continue;
          for (let k = p; k < p + n; k++) {
            if (opacos !== null && !esOpaca(pagina[k])) apagarOpaco = true;
            if (animados !== null && animados[pagina[k] & MASCARA_ID] !== 0) encenderAnimado = true;
          }
        }
        if (cambiadas === 0) continue;
        total += cambiadas;
        cerrarEdicion(i, llenas, apagarOpaco, encenderAnimado);
      }
    }
    return total;
  }

  const mapa = {
    proyeccion,
    limites: limitesMapa,
    capas,
    almacen,
    version: 0,   // contador global; quien cambia campos de una capa hace mapa.version++

    agregarCapa({
      nombre, orden = capas.length, visible = true, opacidad = 1, tinte = 0xffffff, parallaxX = 1, parallaxY = 1,
      desplazamientoX = 0, desplazamientoY = 0, opaca = false, ordenada = false, atlas = null,
    }) {
      if (capas.length >= CAPAS_MAXIMAS) throw new ErrorMapaTiles('CAPAS_AGOTADAS', `no se admiten más de ${CAPAS_MAXIMAS} capas (${nombre})`);
      if (typeof nombre !== 'string' || nombre === '') throw opcionInvalida(`la capa necesita un nombre (${nombre})`);
      if (capas.some(c => c.nombre === nombre)) throw opcionInvalida(`ya existe la capa "${nombre}"`);
      for (const [campo, valor] of Object.entries({ orden, opacidad, parallaxX, parallaxY, desplazamientoX, desplazamientoY })) {
        if (!Number.isFinite(valor)) throw opcionInvalida(`capa "${nombre}": ${campo} debe ser un número finito (${valor})`);
      }
      if (opacidad < 0 || opacidad > 1) throw opcionInvalida(`capa "${nombre}": opacidad fuera de 0 a 1 (${opacidad})`);
      if (!Number.isInteger(tinte) || tinte < 0 || tinte > 0xffffff) throw opcionInvalida(`capa "${nombre}": tinte inválido (${tinte})`);
      const capa = {
        indice: capas.length, nombre, orden, visible, opacidad, tinte, parallaxX, parallaxY,
        desplazamientoX, desplazamientoY, opaca, ordenada, atlas,
      };
      capas.push(capa);
      mapa.version++;
      return capa;
    },

    capa(nombre) {
      for (let c = 0; c < capas.length; c++) if (capas[c].nombre === nombre) return capas[c];
      throw new ErrorMapaTiles('CAPA_DESCONOCIDA', `no existe la capa "${nombre}"`);
    },

    obtenerCelda(capa, tx, ty) {
      if (tx < minX || tx >= maxX || ty < minY || ty >= maxY) return 0;
      const i = almacen.buscar(capa, tx >> BITS_CHUNK, ty >> BITS_CHUNK);
      if (i < 0) return 0;
      return almacen.paginas[i >> 6][almacen.desplazamiento(i) + ((ty & MASCARA_CHUNK) << BITS_CHUNK) + (tx & MASCARA_CHUNK)];
    },

    fijarCelda(capa, tx, ty, celda) {
      if (tx < minX || tx >= maxX || ty < minY || ty >= maxY) return false;
      const nueva = celda & 0xffff;
      const cx = tx >> BITS_CHUNK, cy = ty >> BITS_CHUNK;
      let i = almacen.buscar(capa, cx, cy);
      if (i < 0) {
        exigirCapa(capa);   // solo al crear un chunk: los que existen ya son de capas válidas
        if (nueva === 0) return false;
        i = almacen.crear(capa, cx, cy);
      }
      const pagina = almacen.paginas[i >> 6];
      const p = almacen.desplazamiento(i) + ((ty & MASCARA_CHUNK) << BITS_CHUNK) + (tx & MASCARA_CHUNK);
      const anterior = pagina[p];
      if (anterior === nueva) return false;
      pagina[p] = nueva;
      let llenas = almacen.llenas[i];
      if (anterior === 0) llenas++;
      else if (nueva === 0) llenas--;
      cerrarEdicion(i, llenas, opacos !== null && !esOpaca(nueva), animados !== null && animados[nueva & MASCARA_ID] !== 0);
      return true;
    },

    rellenar(capa, x, y, ancho, alto, celda) {
      exigirCapa(capa);
      validarRect(x, y, ancho, alto);
      return escribirZona(capa, x, y, ancho, alto, null, 0, celda & 0xffff);
    },

    escribirRect(capa, x, y, ancho, alto, origen, desde = 0) {
      exigirCapa(capa);
      validarRect(x, y, ancho, alto);
      validarBuffer('origen', origen, desde, ancho * alto);
      return escribirZona(capa, x, y, ancho, alto, origen, desde, 0);
    },

    /** Copia el rectángulo por filas en `destino`; donde no hay datos escribe 0. */
    leerRect(capa, x, y, ancho, alto, destino, desde = 0) {
      validarRect(x, y, ancho, alto);
      validarBuffer('destino', destino, desde, ancho * alto);
      if (ancho === 0 || alto === 0) return;
      const x1 = x + ancho, y1 = y + alto;
      // Fuera de los límites nunca se escribe, así que los chunks ya tienen 0 ahí.
      for (let cy = y >> BITS_CHUNK; cy <= (y1 - 1) >> BITS_CHUNK; cy++) {
        const ty0 = Math.max(y, cy << BITS_CHUNK), ty1 = Math.min(y1, (cy + 1) << BITS_CHUNK);
        for (let cx = x >> BITS_CHUNK; cx <= (x1 - 1) >> BITS_CHUNK; cx++) {
          const tx0 = Math.max(x, cx << BITS_CHUNK), tx1 = Math.min(x1, (cx + 1) << BITS_CHUNK);
          const n = tx1 - tx0;
          const i = almacen.buscar(capa, cx, cy);
          const pagina = i < 0 ? null : almacen.paginas[i >> 6];
          const base = i < 0 ? 0 : almacen.desplazamiento(i);
          for (let ty = ty0; ty < ty1; ty++) {
            const d = desde + (ty - y) * ancho + (tx0 - x);
            const p = base + ((ty & MASCARA_CHUNK) << BITS_CHUNK) + (tx0 & MASCARA_CHUNK);
            if (pagina === null) for (let k = 0; k < n; k++) destino[d + k] = 0;
            else for (let k = 0; k < n; k++) destino[d + k] = pagina[p + k];
          }
        }
      }
    },

    /** Copia 1024 celdas. Las que quedan fuera de los límites se guardan en 0; todo en cero quita el chunk. */
    fijarChunk(capa, cx, cy, datos) {
      exigirCapa(capa);
      if (!Number.isInteger(cx) || !Number.isInteger(cy) || Math.abs(cx) >= RANGO >> BITS_CHUNK || Math.abs(cy) >= RANGO >> BITS_CHUNK) {
        throw new ErrorMapaTiles('CHUNK_INVALIDO', `coordenadas de chunk inválidas (${cx}, ${cy})`);
      }
      if (datos?.length !== CELDAS_CHUNK) {
        throw new ErrorMapaTiles('CHUNK_INVALIDO', `un chunk tiene ${CELDAS_CHUNK} celdas (largo ${datos?.length})`);
      }
      // Parte del chunk que cae dentro de los límites, en coordenadas locales.
      const lx0 = Math.max(0, minX - (cx << BITS_CHUNK)), lx1 = Math.min(LADO_CHUNK, maxX - (cx << BITS_CHUNK));
      const ly0 = Math.max(0, minY - (cy << BITS_CHUNK)), ly1 = Math.min(LADO_CHUNK, maxY - (cy << BITS_CHUNK));
      let hayDatos = false;
      for (let ly = ly0; ly < ly1 && !hayDatos; ly++) {
        for (let lx = lx0; lx < lx1; lx++) if ((datos[(ly << BITS_CHUNK) | lx] & 0xffff) !== 0) { hayDatos = true; break; }
      }
      if (!hayDatos) {
        mapa.quitarChunk(capa, cx, cy);
        return;
      }
      let i = almacen.buscar(capa, cx, cy);
      if (i < 0) i = almacen.crear(capa, cx, cy);
      const pagina = almacen.paginas[i >> 6], base = almacen.desplazamiento(i);
      let cambio = false;
      for (let ly = 0; ly < LADO_CHUNK; ly++) {
        for (let lx = 0; lx < LADO_CHUNK; lx++) {
          const j = (ly << BITS_CHUNK) | lx;
          const nueva = lx >= lx0 && lx < lx1 && ly >= ly0 && ly < ly1 ? datos[j] & 0xffff : 0;
          if (pagina[base + j] === nueva) continue;
          pagina[base + j] = nueva;
          cambio = true;
        }
      }
      recalcular(i);
      if (cambio) almacen.version[i] = ++mapa.version;
    },

    quitarChunk(capa, cx, cy) {
      const i = almacen.buscar(capa, cx, cy);
      if (i < 0) return false;
      almacen.liberar(i);
      mapa.version++;
      return true;
    },

    indiceChunk(capa, cx, cy) {
      return almacen.buscar(capa, cx, cy);
    },

    /** Tablas por id del atlas (Uint8Array(8192)) o null. Recalcula las banderas de todos los chunks. */
    usarBanderas(tablaOpacos, tablaAnimados) {
      for (const tabla of [tablaOpacos, tablaAnimados]) {
        if (tabla !== null && tabla?.length !== ID_MAXIMO + 1) {
          throw opcionInvalida(`usarBanderas espera Uint8Array(${ID_MAXIMO + 1}) o null (largo ${tabla?.length})`);
        }
      }
      opacos = tablaOpacos;
      animados = tablaAnimados;
      for (let i = 0; i < almacen.version.length; i++) if (almacen.version[i] !== 0) recalcular(i);
      mapa.version++;
    },
  };
  // Fuera del literal: un getter adentro deja el objeto en modo diccionario y frena el camino caliente.
  Object.defineProperty(mapa, 'bytes', { enumerable: true, get: () => almacen.bytes });
  return mapa;
}
