// Colisiones contra tiles para proyecciones rectas; consultas por celda para todas. Sin asignaciones.
import { MASCARA_ID, VOLTEO_H } from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';
import { FORMA } from './formas.js';

const EPS = 1e-4;                                // una caja apoyada justo en un borde no solapa
const TOLERANCIA_PIE = 0.5;                      // px: el pie está sobre una pendiente
const IGNORAR_UN_SENTIDO = 1, EN_SUELO = 2;      // opciones de moverCaja
const NINGUNA = -0x40000000;                     // "sin fila": un entero chico no se encajona al devolverlo
// Posiciones de `m`. Los números con decimales van de una función interna a otra por este arreglo:
// pasados o devueltos como argumentos, V8 los encajona y cada llamada asigna memoria.
const PIE = 0, CENTRO = 1, X = 2, Y = 3, ANCHO = 4, ALTO = 5, DX = 6, NX = 7, LIMITE = 8, SUBIDA = 9, ESCALON = 10,
  SUELO = 11, PISO = 12, NIVEL = 13, RANURAS = 14;
// Cuál gana cuando varias capas ocupan la celda, indexado por FORMA: SOLIDA > PENDIENTE > UN_SENTIDO > SENSOR.
const PRIORIDAD = /* @__PURE__ */ Uint8Array.of(0, 4, 2, 3, 1);

/** Resultado reutilizable de moverCaja y lanzarRayo. */
export function crearResultado() {
  return {
    x: 0, y: 0, choqueX: 0, choqueY: 0, enSuelo: false, enPendiente: false, sensores: 0,
    impacto: false, tx: 0, ty: 0, distancia: 0, normalX: 0, normalY: 0,
  };
}

/**
 * El volteo horizontal de una celda espeja su pendiente; el vertical y el diagonal no cambian la forma.
 * Los desplazamientos y el parallax de las capas no se tienen en cuenta.
 *
 * - `formaEn(tx, ty)`: la FORMA más restrictiva entre las capas.
 * - `celdaLibre(tx, ty)`: true si la celda está VACIA o es SENSOR.
 * - `solapa(x, y, ancho, alto)`: true si la caja pisa una SOLIDA (las pendientes no cuentan).
 * - `moverCaja(x, y, ancho, alto, dx, dy, resultado, opciones = 0)`: opciones 1 = ignorar UN_SENTIDO, 2 = estaba en el suelo.
 * - `lanzarRayo(x0, y0, x1, y1, resultado)`: solo lo detiene una SOLIDA. Fuera de la ortogonal muestrea cada medio
 *   tile menor (puede saltarse una esquina muy fina) y deja la normal en (0, 0).
 *
 * `solapa` y `moverCaja` requieren la proyección ortogonal.
 *
 * @param {Object} opciones
 * @param {Object} opciones.mapa
 * @param {number[]} opciones.capas  índices de las capas que colisionan
 * @param {Object} opciones.formas   de crearFormas()
 * @returns {{formaEn:Function, solapa:Function, moverCaja:Function, lanzarRayo:Function, celdaLibre:Function}}
 */
export function crearColisionador({ mapa, capas, formas }) {
  if (!mapa?.proyeccion) throw new ErrorMapaTiles('OPCION_INVALIDA', `crearColisionador: falta el mapa (${mapa})`);
  if (!Array.isArray(capas) || capas.length === 0) throw new ErrorMapaTiles('OPCION_INVALIDA', `crearColisionador: capas debe ser un arreglo no vacío (${capas})`);
  for (const capa of capas) {
    if (!Number.isInteger(capa) || capa < 0 || capa >= mapa.capas.length) throw new ErrorMapaTiles('CAPA_DESCONOCIDA', `no existe la capa con índice ${capa}`);
  }
  if (!formas?.tipo) throw new ErrorMapaTiles('OPCION_INVALIDA', `crearColisionador: faltan las formas (${formas})`);

  const proyeccion = mapa.proyeccion, recta = proyeccion.nombre === 'ortogonal';
  const W = proyeccion.anchoTile, H = proyeccion.altoTile;
  const ids = Uint8Array.from(capas), cantidad = ids.length;
  const tipos = formas.tipo, izquierdas = formas.izquierda, derechas = formas.derecha, categorias = formas.categoria;
  const tileRayo = new Int32Array(2);
  const m = new Float64Array(RANURAS);
  // Alturas de la última PENDIENTE devuelta por formaEn, ya espejadas.
  let izquierda = 0, derecha = 0;

  function exigirRecta(funcion) {
    if (!recta) throw new ErrorMapaTiles('OPCION_INVALIDA', `${funcion} solo admite la proyección ortogonal (${proyeccion.nombre})`);
  }

  function formaEn(tx, ty) {
    let mejor = 0;
    for (let k = 0; k < cantidad; k++) {
      const celda = mapa.obtenerCelda(ids[k], tx, ty);
      if (celda === 0) continue;
      const id = celda & MASCARA_ID, tipo = tipos[id];
      if (PRIORIDAD[tipo] <= PRIORIDAD[mejor]) continue;
      mejor = tipo;
      if (tipo === FORMA.PENDIENTE) {
        const espejada = (celda & VOLTEO_H) !== 0;
        izquierda = espejada ? derechas[id] : izquierdas[id];
        derecha = espejada ? izquierdas[id] : derechas[id];
      }
    }
    return mejor;
  }

  /** m[PISO]: `y` del piso de la última pendiente leída, en (columna, fila), bajo la abscisa m[CENTRO]. */
  function piso(columna, fila) {
    let f = m[CENTRO] / W - columna;
    if (f < 0) f = 0; else if (f > 1) f = 1;
    m[PISO] = (fila + 1) * H - (izquierda + (derecha - izquierda) * f) * H / 255;
  }

  /** Fila de la pendiente sobre la que está apoyado el punto (m[CENTRO], m[PIE]), o NINGUNA. */
  function filaDeApoyo(columna) {
    const ultima = Math.floor((m[PIE] + TOLERANCIA_PIE) / H);
    for (let fila = Math.floor((m[PIE] - TOLERANCIA_PIE) / H); fila <= ultima; fila++) {
      if (formaEn(columna, fila) !== FORMA.PENDIENTE) continue;
      piso(columna, fila);
      if (Math.abs(m[PISO] - m[PIE]) <= TOLERANCIA_PIE) return fila;
    }
    return NINGUNA;
  }

  /**
   * m[NIVEL]: altura a la que llega la rampa que empieza en (columna, fila), siguiendo las pendientes encadenadas
   * en el sentido `sentido` hasta antes de la columna `hasta`.
   */
  function nivelDeRampa(columna, fila, sentido, hasta) {
    const tolerancia = H / 64;
    formaEn(columna, fila);
    m[NIVEL] = (fila + 1) * H - (sentido > 0 ? derecha : izquierda) * H / 255;
    for (let c = columna + sentido; c !== hasta; c += sentido) {
      const r = Math.floor((m[NIVEL] - tolerancia) / H);
      if (formaEn(c, r) !== FORMA.PENDIENTE) break;
      if (Math.abs((r + 1) * H - (sentido > 0 ? izquierda : derecha) * H / 255 - m[NIVEL]) > tolerancia) break;
      m[NIVEL] = (r + 1) * H - (sentido > 0 ? derecha : izquierda) * H / 255;
    }
  }

  /** Bits de los sensores en las celdas de (c0, f0) a (c1, f1) inclusive. */
  function sensoresEn(c0, f0, c1, f1) {
    let bits = 0;
    for (let ty = f0; ty <= f1; ty++) {
      for (let tx = c0; tx <= c1; tx++) {
        for (let k = 0; k < cantidad; k++) {
          const id = mapa.obtenerCelda(ids[k], tx, ty) & MASCARA_ID;
          if (tipos[id] === FORMA.SENSOR) bits |= 1 << categorias[id];
        }
      }
    }
    return bits;
  }

  /** Eje X: lee m[X, Y, ANCHO, ALTO, DX, PIE, CENTRO] y deja la nueva `x` en m[NX]. */
  function moverX(resultado) {
    const sentido = m[DX] > 0 ? 1 : -1;
    const borde = sentido > 0 ? m[X] + m[ANCHO] : m[X];
    const primera = Math.floor((borde - sentido * EPS) / W) + sentido;
    const ultima = Math.floor((borde + m[DX] - sentido * EPS) / W);
    m[NX] = m[X] + m[DX];
    if ((ultima - primera) * sentido < 0) return;
    const columnaPie = Math.floor(m[CENTRO] / W), filaRampa = filaDeApoyo(columnaPie);
    const f0 = Math.floor((m[Y] + EPS) / H), f1 = Math.floor((m[PIE] - EPS) / H);
    for (let c = primera; (ultima - c) * sentido >= 0; c += sentido) {
      for (let f = f0; f <= f1; f++) {
        if (formaEn(c, f) !== FORMA.SOLIDA) continue;
        // Sólidas por debajo de la rampa que se está subiendo: se camina por encima de ellas.
        if (filaRampa !== NINGUNA) {
          nivelDeRampa(columnaPie, filaRampa, sentido, c);
          if (f * H >= m[NIVEL] - H / 64) continue;
        }
        resultado.choqueX = sentido;
        m[NX] = sentido > 0 ? c * W - m[ANCHO] : (c + 1) * W;
        return;
      }
    }
  }

  /**
   * Primer apoyo entre el pie y m[LIMITE]. m[SUBIDA] es cuánto puede levantarse el pie por una pendiente y
   * m[ESCALON] por una sólida bajo el centro (al salir de una rampa). Si lo hay, deja su `y` en m[SUELO].
   */
  function buscarPiso(opciones, resultado) {
    const columnaPie = Math.floor(m[CENTRO] / W);
    const c0 = Math.floor((m[NX] + EPS) / W), c1 = Math.floor((m[NX] + m[ANCHO] - EPS) / W);
    const filaPie = Math.floor((m[PIE] - EPS) / H), ultima = Math.floor((m[LIMITE] + EPS) / H);
    // Con una pendiente bajo el centro, las columnas de los costados no sostienen a la altura de esa celda.
    let filaTecho = NINGUNA;
    for (let f = filaPie - 1; f <= ultima; f++) {
      if (formaEn(columnaPie, f) !== FORMA.PENDIENTE) continue;
      piso(columnaPie, f);
      if (m[PISO] < m[PIE] - m[SUBIDA] && f !== filaPie) continue;
      filaTecho = f;
      break;
    }
    // m[NIVEL]: piso de esa pendiente (formaEn pisa las alturas, pero m[PISO] se copia antes de seguir).
    m[NIVEL] = m[PISO];
    for (let f = filaPie - 1; f <= ultima; f++) {
      let hay = false, enPendiente = false;
      const borde = f * H;
      for (let c = c0; c <= c1; c++) {
        const forma = formaEn(c, f);
        if (forma === FORMA.PENDIENTE) {
          if (c !== columnaPie) continue;
          piso(c, f);
          if ((m[PISO] < m[PIE] - m[SUBIDA] && f !== filaPie) || m[PISO] > m[LIMITE] + EPS || (hay && m[PISO] > m[SUELO])) continue;
          m[SUELO] = m[PISO];
          hay = true;
          enPendiente = true;
        } else if (forma === FORMA.SOLIDA || (forma === FORMA.UN_SENTIDO && (opciones & IGNORAR_UN_SENTIDO) === 0)) {
          if (borde < m[PIE] - (c === columnaPie ? m[ESCALON] : EPS) || borde > m[LIMITE] + EPS) continue;
          if (c !== columnaPie && filaTecho !== NINGUNA && f >= filaTecho && borde < m[NIVEL]) continue;
          if (hay && borde >= m[SUELO]) continue;
          m[SUELO] = borde;
          hay = true;
          enPendiente = false;
        }
      }
      if (hay) {
        resultado.enSuelo = true;
        resultado.enPendiente = enPendiente;
        return true;
      }
    }
    return false;
  }

  return {
    formaEn,

    celdaLibre(tx, ty) {
      const forma = formaEn(tx, ty);
      return forma === FORMA.VACIA || forma === FORMA.SENSOR;
    },

    solapa(x, y, ancho, alto) {
      exigirRecta('solapa');
      const c1 = Math.floor((x + ancho - EPS) / W), f1 = Math.floor((y + alto - EPS) / H);
      for (let f = Math.floor((y + EPS) / H); f <= f1; f++) {
        for (let c = Math.floor((x + EPS) / W); c <= c1; c++) if (formaEn(c, f) === FORMA.SOLIDA) return true;
      }
      return false;
    },

    moverCaja(x, y, ancho, alto, dx, dy, resultado, opciones = 0) {
      exigirRecta('moverCaja');
      resultado.choqueX = 0;
      resultado.choqueY = 0;
      resultado.enSuelo = false;
      resultado.enPendiente = false;
      resultado.sensores = 0;

      m[X] = x;
      m[Y] = y;
      m[ANCHO] = ancho;
      m[ALTO] = alto;
      m[DX] = dx;
      m[NX] = x;
      m[PIE] = y + alto;
      m[CENTRO] = x + ancho / 2;
      // Se mira antes de mover en X: solo quien estaba sobre una rampa sube el escalón del final.
      const enRampa = dx !== 0 && filaDeApoyo(Math.floor(m[CENTRO] / W)) !== NINGUNA;
      if (dx !== 0) moverX(resultado);
      const nx = m[NX], avance = Math.abs(nx - x), pie = m[PIE];
      let ny = y + dy;
      m[CENTRO] = nx + ancho / 2;
      m[SUBIDA] = avance * H / W + 1;

      if (dy >= 0) {
        const destino = pie + dy;
        m[LIMITE] = (opciones & EN_SUELO) !== 0 && pie + avance + 1 > destino ? pie + avance + 1 : destino;
        m[ESCALON] = enRampa ? m[SUBIDA] : EPS;
        if (buscarPiso(opciones, resultado)) {
          ny = m[SUELO] - alto;
          if (dy > 0 && m[SUELO] <= destino + EPS) resultado.choqueY = 1;
        }
      } else {
        const c0 = Math.floor((nx + EPS) / W), c1 = Math.floor((nx + ancho - EPS) / W);
        const ultima = Math.floor((ny + EPS) / H);
        for (let f = Math.floor((y + EPS) / H) - 1; f >= ultima && resultado.choqueY === 0; f--) {
          for (let c = c0; c <= c1; c++) {
            if (formaEn(c, f) !== FORMA.SOLIDA) continue;
            ny = (f + 1) * H;
            resultado.choqueY = -1;
            break;
          }
        }
        // Saltando rampa arriba: el avance puede ganarle al salto y no hay que hundirse en la pendiente.
        if (enRampa) {
          const columna = Math.floor(m[CENTRO] / W), nuevoPie = ny + alto, desde = nuevoPie - m[SUBIDA];
          for (let f = Math.floor(desde / H); f <= Math.floor(nuevoPie / H); f++) {
            if (formaEn(columna, f) !== FORMA.PENDIENTE) continue;
            piso(columna, f);
            if (m[PISO] >= nuevoPie || m[PISO] < desde) continue;
            ny = m[PISO] - alto;
            resultado.enSuelo = true;
            resultado.enPendiente = true;
            break;
          }
        }
      }

      if (formas.haySensores) {
        // Todo lo barrido, primero en X y después en Y: un sensor no se saltea por ir rápido.
        resultado.sensores = sensoresEn(
          Math.floor((Math.min(x, nx) + EPS) / W), Math.floor((y + EPS) / H),
          Math.floor((Math.max(x, nx) + ancho - EPS) / W), Math.floor((y + alto - EPS) / H),
        ) | sensoresEn(
          Math.floor((nx + EPS) / W), Math.floor((Math.min(y, ny) + EPS) / H),
          Math.floor((nx + ancho - EPS) / W), Math.floor((Math.max(y, ny) + alto - EPS) / H),
        );
      }
      resultado.x = nx;
      resultado.y = ny;
    },

    lanzarRayo(x0, y0, x1, y1, resultado) {
      const dx = x1 - x0, dy = y1 - y0, largo = Math.sqrt(dx * dx + dy * dy);
      let t = 0, tx = 0, ty = 0, normalX = 0, normalY = 0, impacto = false;
      if (recta) {
        tx = Math.floor(x0 / W);
        ty = Math.floor(y0 / H);
        const pasoX = dx > 0 ? 1 : -1, pasoY = dy > 0 ? 1 : -1;
        const deltaX = dx === 0 ? Infinity : W / Math.abs(dx), deltaY = dy === 0 ? Infinity : H / Math.abs(dy);
        let maximoX = dx === 0 ? Infinity : ((tx + (dx > 0 ? 1 : 0)) * W - x0) / dx;
        let maximoY = dy === 0 ? Infinity : ((ty + (dy > 0 ? 1 : 0)) * H - y0) / dy;
        impacto = formaEn(tx, ty) === FORMA.SOLIDA;
        while (!impacto) {
          const enX = maximoX <= maximoY;
          const siguiente = enX ? maximoX : maximoY;
          if (!(siguiente <= 1)) break;
          t = siguiente;
          if (enX) { tx += pasoX; maximoX += deltaX; normalX = -pasoX; normalY = 0; }
          else { ty += pasoY; maximoY += deltaY; normalX = 0; normalY = -pasoY; }
          impacto = formaEn(tx, ty) === FORMA.SOLIDA;
        }
      } else {
        const pasos = Math.max(1, Math.ceil(largo / (Math.min(W, H) / 2)));
        for (let i = 0; i <= pasos && !impacto; i++) {
          const anterior = t;
          t = i / pasos;
          proyeccion.mundoATile(x0 + dx * t, y0 + dy * t, tileRayo);
          tx = tileRayo[0];
          ty = tileRayo[1];
          impacto = formaEn(tx, ty) === FORMA.SOLIDA;
          if (!impacto || i === 0) continue;
          // Bisección entre la última muestra libre y la sólida.
          let libre = anterior;
          for (let k = 0; k < 10; k++) {
            const medio = (libre + t) / 2;
            proyeccion.mundoATile(x0 + dx * medio, y0 + dy * medio, tileRayo);
            if (formaEn(tileRayo[0], tileRayo[1]) === FORMA.SOLIDA) { t = medio; tx = tileRayo[0]; ty = tileRayo[1]; }
            else libre = medio;
          }
        }
      }
      if (!impacto) { t = 1; normalX = 0; normalY = 0; }
      resultado.impacto = impacto;
      resultado.x = x0 + dx * t;
      resultado.y = y0 + dy * t;
      resultado.tx = tx;
      resultado.ty = ty;
      resultado.distancia = largo * t;
      resultado.normalX = normalX;
      resultado.normalY = normalY;
      return impacto;
    },
  };
}
