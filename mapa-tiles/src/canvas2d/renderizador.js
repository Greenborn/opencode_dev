// Respaldo para equipos sin WebGL2: chunks pre-dibujados en lienzos con LRU. Misma interfaz pública que WebGL2.
import { BITS_CHUNK, CELDAS_CHUNK, LADO_CHUNK, MASCARA_CHUNK, MASCARA_ID, MASCARA_VOLTEO, VOLTEO_D, VOLTEO_H, VOLTEO_V } from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';

const LADO_LIENZO_MAXIMO = 2048;
const TILES_SUGERIDOS = 4096;   // tope de tiles por capa del dibujo directo, para `zoomMinimoSugerido`
// Valores con decimales del cuadro. Van en un Float64Array para que escribirlos no asigne memoria.
const ESCALA = 0, OX = 1, OY = 2;
// Fases de `recorrerChunks`: marcar los lienzos en uso, pintar los que faltan o cambiaron, repintar por zoom y dibujar.
const MARCAR = 0, PINTAR_CAMBIADOS = 1, REPINTAR_ESCALA = 2, DIBUJAR = 3;

const invalida = mensaje => new ErrorMapaTiles('OPCION_INVALIDA', mensaje);

/**
 * Mismas opciones y mismos métodos que el renderizador WebGL2 (PLAN_MAPA_TILES.md, sección 5.7).
 * El tinte de las capas no se aplica y las pasadas sin `dibujar2D` se omiten; en ambos casos avisa una vez.
 * @param {Object} opciones
 * @param {HTMLCanvasElement|OffscreenCanvas} opciones.lienzo  su tamaño en CSS lo fija quien lo usa
 * @param {Object} opciones.mapa
 * @param {Object} opciones.camara
 * @param {Object} opciones.atlas  con `paginas` o `recomponer`
 * @param {Object|null} [opciones.animador]
 * @param {Array<Object>} [opciones.pasadas]
 * @param {number} [opciones.lienzosMaximos]  chunks pre-dibujados que se conservan (ortogonal)
 * @param {number} [opciones.repintadosPorCuadro]
 * @param {number} [opciones.fondo]  0xRRGGBB
 * @param {number} [opciones.densidadMaxima]  tope de píxeles de lienzo por px CSS que aplica `redimensionar`
 * @returns {Object} { dibujar, redimensionar, cargarChunksVisibles, invalidarEstado, zoomMinimoSugerido, metricas, contextoPerdido, destruir }
 */
export function crearRenderizadorCanvas2D({ lienzo, mapa, camara, atlas, animador = null, pasadas = [], lienzosMaximos = 48, repintadosPorCuadro = 2, fondo = 0x000000, densidadMaxima = 1 }) {
  if (typeof lienzo?.getContext !== 'function') throw invalida(`falta el lienzo (${lienzo})`);
  if (!mapa || !camara || !atlas) throw invalida(`faltan mapa, camara o atlas (${!!mapa}, ${!!camara}, ${!!atlas})`);
  if (!Number.isInteger(lienzosMaximos) || lienzosMaximos < 1) throw invalida(`lienzosMaximos debe ser un entero mayor que 0 (${lienzosMaximos})`);
  if (!Number.isInteger(repintadosPorCuadro) || repintadosPorCuadro < 1) throw invalida(`repintadosPorCuadro debe ser un entero mayor que 0 (${repintadosPorCuadro})`);
  if (!Number.isInteger(fondo) || fondo < 0 || fondo > 0xffffff) throw invalida(`fondo inválido (${fondo})`);
  if (!(densidadMaxima > 0)) throw invalida(`densidadMaxima debe ser mayor que 0 (${densidadMaxima})`);
  if (!atlas.paginas && !atlas.recomponer) throw new ErrorMapaTiles('IMAGEN_NO_CARGADA', `el atlas no tiene páginas ni recomponer (${atlas.paginas})`);
  const ctx = lienzo.getContext('2d', { alpha: false });
  if (!ctx) throw invalida(`el lienzo no entrega un contexto 2d (${ctx})`);
  mapa.usarBanderas(atlas.opacos, atlas.animados);

  const P = mapa.proyeccion;
  const A = P.A, B = P.B, C = P.C;
  const colorFondo = `#${fondo.toString(16).padStart(6, '0')}`;
  const v = new Float64Array(3);
  const rect = new Float64Array(4);        // destino del próximo tile: x, y, ancho, alto
  const rango = new Int32Array(4), limites = new Int32Array(4), tile = new Int32Array(2);
  const esquina = new Float64Array(2);
  const entradas = [];                     // lienzos de chunks, hasta lienzosMaximos
  const atlasFallidos = new WeakSet(), atlasEnCurso = new WeakSet();
  const metricas = { dibujos: 0, instancias: 0, subidas: 0, ranuras: lienzosMaximos, ranurasUsadas: 0, bytesGpu: 0, ruta: 'canvas2d' };
  const cuadro = { motor: null, mapa, camara, atlas, animador, ahora: 0, ancho: 0, alto: 0, escala: 1, metricas };
  let elementos = [], ordenes = new Float64Array(0);
  let numero = 0, presupuesto = 0, pendientes = 0, destruido = false;
  let avisoTinte = false, avisoPasada = false;

  /** ¿Están las páginas? Si se liberaron, las vuelve a componer (una sola vez a la vez). */
  function disponible(at) {
    if (at.paginas) return true;
    if (atlasFallidos.has(at)) return false;
    pendientes++;
    if (atlasEnCurso.has(at)) return false;
    if (!at.recomponer) {
      atlasFallidos.add(at);
      console.error('[mapa-tiles] canvas2d: un atlas sin páginas ni recomponer no se puede dibujar');
      return false;
    }
    atlasEnCurso.add(at);
    at.recomponer().then(
      () => { atlasEnCurso.delete(at); },
      error => { atlasEnCurso.delete(at); atlasFallidos.add(at); console.error('[mapa-tiles] canvas2d: no se pudo recomponer el atlas', error); },
    );
    return false;
  }

  /** Dibuja el tile `id` en `rect`, con sus volteos (primero la diagonal, después H y V). */
  function pintar(destino, at, id, celda) {
    if (id === 0 || id > at.cantidad) return;
    const m = at.marcos, k = id * 8, pagina = at.paginas[m[k + 4]];
    const x = rect[0], y = rect[1], ancho = rect[2], alto = rect[3];
    metricas.dibujos++;
    metricas.instancias++;
    if ((celda & MASCARA_VOLTEO) === 0) {
      destino.drawImage(pagina, m[k], m[k + 1], m[k + 2], m[k + 3], x, y, ancho, alto);
      return;
    }
    const sx = celda & VOLTEO_H ? -1 : 1, sy = celda & VOLTEO_V ? -1 : 1;
    const e = sx < 0 ? x + ancho : x, f = sy < 0 ? y + alto : y;
    if (celda & VOLTEO_D) {
      destino.setTransform(0, sy, sx, 0, e, f);
      destino.drawImage(pagina, m[k], m[k + 1], m[k + 2], m[k + 3], 0, 0, alto, ancho);
    } else {
      destino.setTransform(sx, 0, 0, sy, e, f);
      destino.drawImage(pagina, m[k], m[k + 1], m[k + 2], m[k + 3], 0, 0, ancho, alto);
    }
    destino.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Escribe en `rect` la caja de un tile cuya esquina de imagen está en (x, y) de mundo. Vecinos comparten bordes. */
  function ubicar(at, x, y) {
    const s = v[ESCALA];
    let x0 = x * s + v[OX], y0 = y * s + v[OY], x1 = (x + at.anchoTile) * s + v[OX], y1 = (y + at.altoTile) * s + v[OY];
    if (camara.pixelPerfecto) { x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1); }
    rect[0] = x0; rect[1] = y0; rect[2] = x1 - x0; rect[3] = y1 - y0;
  }

  const anclaY = at => (at.anclaY === null ? P.altoTile - at.altoTile : at.anclaY);
  /** Los chunks se pueden pre-dibujar si sus imágenes no invaden las columnas vecinas. */
  const porLienzos = at => P.recorrido === 0 && B === 0 && at.anchoTile <= A && at.anclaX === 0;
  const dibujable = capa => capa.visible && !capa.ordenada && capa.opacidad > 0;

  /** Deja en `rango` y `limites` lo visible de la capa, y en v[OX], v[OY] su origen en px de lienzo. */
  function encuadrar(capa, at) {
    const x0 = camara.x * capa.parallaxX - camara.ancho / (2 * camara.zoom) - capa.desplazamientoX;
    const y0 = camara.y * capa.parallaxY - camara.alto / (2 * camara.zoom) - capa.desplazamientoY;
    P.rangoVisible(x0, y0, x0 + camara.ancho / camara.zoom, y0 + camara.alto / camara.zoom, at.anclaX, anclaY(at), at.anchoTile, at.altoTile, rango);
    P.limitesDeRango(rango, limites);
    const s = v[ESCALA];
    v[OX] = camara.pixelPerfecto ? Math.round(-x0 * s) : -x0 * s;
    v[OY] = camara.pixelPerfecto ? Math.round(-y0 * s) : -y0 * s;
  }

  /**
   * Pinta las 1024 celdas del chunk `i`, con la escala y el origen de `v`. Con `entrada`, los animados no se
   * pintan: se anotan en ella para dibujarlos encima en cada cuadro.
   */
  function pintarCeldas(destino, at, i, cx, cy, entrada) {
    const almacen = mapa.almacen, pagina = almacen.paginas[i >> 6], desde = almacen.desplazamiento(i);
    const x = cx * LADO_CHUNK * A + at.anclaX, y = cy * LADO_CHUNK * C + anclaY(at);
    for (let p = 0; p < CELDAS_CHUNK; p++) {
      const celda = pagina[desde + p];
      if (celda === 0) continue;
      let id = celda & MASCARA_ID;
      if (animador !== null) {
        if (entrada !== null && at.animados[id] !== 0) {
          entrada.animadas[entrada.cantidad * 2] = p;
          entrada.animadas[entrada.cantidad * 2 + 1] = celda;
          entrada.cantidad++;
          continue;
        }
        id = animador.tabla[id];
      }
      ubicar(at, x + (p & MASCARA_CHUNK) * A, y + (p >> BITS_CHUNK) * C);
      pintar(destino, at, id, celda);
    }
  }

  /** Escala entera por encima de la del cuadro, sin pasar el lado máximo de lienzo. */
  function escalaDeLienzo() {
    const tope = Math.max(1, Math.floor(LADO_LIENZO_MAXIMO / (LADO_CHUNK * Math.max(A, C))));
    return Math.min(tope, Math.max(1, Math.ceil(v[ESCALA] - 1e-6)));
  }

  function buscarEntrada(capa, cx, cy) {
    for (let k = 0; k < entradas.length; k++) {
      const e = entradas[k];
      if (e.cx === cx && e.cy === cy && e.capa === capa) return e;
    }
    return null;
  }

  function nuevaEntrada() {
    const propio = typeof OffscreenCanvas === 'undefined' ? lienzo.ownerDocument.createElement('canvas') : new OffscreenCanvas(1, 1);
    const entrada = {
      lienzo: propio, ctx: propio.getContext('2d'), capa: -1, cx: 0, cy: 0, version: 0, escala: 0, atlas: null, uso: 0,
      animadas: new Uint16Array(CELDAS_CHUNK * 2), cantidad: 0,
    };
    entradas.push(entrada);
    return entrada;
  }

  /** El lienzo menos usado que no se necesita en este cuadro, o null. */
  function victima() {
    let elegida = null;
    for (let k = 0; k < entradas.length; k++) {
      const e = entradas[k];
      if (e.uso !== numero && (elegida === null || e.uso < elegida.uso)) elegida = e;
    }
    return elegida;
  }

  function repintar(entrada, capa, at, i, cx, cy) {
    const e = escalaDeLienzo();
    const ancho = Math.ceil((LADO_CHUNK - 1) * A * e + at.anchoTile * e), alto = Math.ceil((LADO_CHUNK - 1) * C * e + at.altoTile * e);
    const propio = entrada.lienzo, destino = entrada.ctx;
    // Cambiar el tamaño ya borra el lienzo y reinicia su estado.
    if (propio.width !== ancho || propio.height !== alto) { propio.width = ancho; propio.height = alto; }
    else destino.clearRect(0, 0, ancho, alto);
    destino.imageSmoothingEnabled = at.filtro !== 'cercano';
    entrada.capa = capa;
    entrada.cx = cx;
    entrada.cy = cy;
    entrada.version = mapa.almacen.version[i];
    entrada.escala = e;
    entrada.atlas = at;
    entrada.uso = numero;
    entrada.cantidad = 0;
    // Se pinta en el espacio del lienzo del chunk; después se restaura el del cuadro.
    const s = v[ESCALA], ox = v[OX], oy = v[OY];
    v[ESCALA] = e;
    v[OX] = -(cx * LADO_CHUNK * A + at.anclaX) * e;
    v[OY] = -(cy * LADO_CHUNK * C + anclaY(at)) * e;
    pintarCeldas(destino, at, i, cx, cy, animador === null ? null : entrada);
    v[ESCALA] = s; v[OX] = ox; v[OY] = oy;
    metricas.subidas++;
  }

  function copiarChunk(entrada, at, cx, cy) {
    const e = entrada.escala, ancho = entrada.lienzo.width, alto = entrada.lienzo.height;
    const x = cx * LADO_CHUNK * A + at.anclaX, y = cy * LADO_CHUNK * C + anclaY(at), s = v[ESCALA];
    let x0 = x * s + v[OX], y0 = y * s + v[OY], x1 = (x + ancho / e) * s + v[OX], y1 = (y + alto / e) * s + v[OY];
    if (camara.pixelPerfecto) { x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1); }
    ctx.drawImage(entrada.lienzo, 0, 0, ancho, alto, x0, y0, x1 - x0, y1 - y0);
    metricas.dibujos++;
    for (let k = 0; k < entrada.cantidad; k++) {
      const p = entrada.animadas[k * 2], celda = entrada.animadas[k * 2 + 1];
      ubicar(at, x + (p & MASCARA_CHUNK) * A, y + (p >> BITS_CHUNK) * C);
      pintar(ctx, at, animador.tabla[celda & MASCARA_ID], celda);
    }
  }

  function recorrerChunks(capa, at, fase) {
    encuadrar(capa, at);
    if (rango[2] === 0 || rango[3] === 0) return;
    const indice = capa.indice;
    for (let cy = limites[1] >> BITS_CHUNK; cy <= limites[3] >> BITS_CHUNK; cy++) {
      for (let cx = limites[0] >> BITS_CHUNK; cx <= limites[2] >> BITS_CHUNK; cx++) {
        const i = mapa.indiceChunk(indice, cx, cy);
        if (i < 0) continue;
        let entrada = buscarEntrada(indice, cx, cy);
        if (fase === MARCAR) {
          if (entrada !== null) entrada.uso = numero;
          continue;
        }
        const cambiado = entrada === null || entrada.version !== mapa.almacen.version[i] || entrada.atlas !== at;
        if (fase === DIBUJAR) {
          if (entrada !== null) {
            copiarChunk(entrada, at, cx, cy);
            if (cambiado || entrada.escala !== escalaDeLienzo()) pendientes++;
          } else if (entradas.length < lienzosMaximos || victima() !== null) pendientes++;
          else pintarCeldas(ctx, at, i, cx, cy, null);   // hay más chunks a la vista que lienzos: directo
          continue;
        }
        if (presupuesto <= 0 || !(fase === PINTAR_CAMBIADOS ? cambiado : entrada !== null && entrada.escala !== escalaDeLienzo())) continue;
        if (entrada === null) entrada = entradas.length < lienzosMaximos ? nuevaEntrada() : victima();
        if (entrada === null) continue;
        repintar(entrada, indice, at, i, cx, cy);
        presupuesto--;
      }
    }
  }

  /** Isométrica, hexagonal e imágenes anchas: tile por tile en orden de instancias. */
  function dibujarDirecto(capa, at) {
    encuadrar(capa, at);
    const columnas = rango[2], filas = rango[3], ox = rango[0], oy = rango[1];
    if (columnas === 0 || filas === 0) return;
    P.tileAMundo(ox, oy, esquina);
    const x = esquina[0] + at.anclaX, y = esquina[1] + anclaY(at);
    const almacen = mapa.almacen, indice = capa.indice, ancho = lienzo.width, alto = lienzo.height;
    let ultimoCx = 0, ultimoCy = 0, i = -2, pagina = null, desde = 0;
    for (let f = 0; f < filas; f++) {
      for (let c = 0; c < columnas; c++) {
        P.tileDeInstancia(ox, oy, c, f, tile);
        const tx = tile[0], ty = tile[1], cx = tx >> BITS_CHUNK, cy = ty >> BITS_CHUNK;
        if (i === -2 || cx !== ultimoCx || cy !== ultimoCy) {
          ultimoCx = cx; ultimoCy = cy;
          i = mapa.indiceChunk(indice, cx, cy);
          if (i >= 0) { pagina = almacen.paginas[i >> 6]; desde = almacen.desplazamiento(i); }
        }
        if (i < 0) continue;
        const celda = pagina[desde + ((ty & MASCARA_CHUNK) << BITS_CHUNK) + (tx & MASCARA_CHUNK)];
        if (celda === 0) continue;
        ubicar(at, x + c * A + (f & 1) * B, y + f * C);
        if (rect[0] >= ancho || rect[1] >= alto || rect[0] + rect[2] <= 0 || rect[1] + rect[3] <= 0) continue;
        pintar(ctx, at, animador === null ? celda & MASCARA_ID : animador.tabla[celda & MASCARA_ID], celda);
      }
    }
  }

  /** Capas y pasadas en orden ascendente (ante empate, la capa primero). Se rehace solo si algo cambió. */
  function ordenar() {
    const capas = mapa.capas, total = capas.length + pasadas.length;
    let igual = elementos.length === total;
    for (let k = 0; igual && k < total; k++) igual = elementos[k].orden === ordenes[k];
    if (igual) return;
    elementos = capas.concat(pasadas).sort((a, b) => a.orden - b.orden);
    ordenes = Float64Array.from(elementos, e => e.orden);
  }

  /** Pinta lo que falte, hasta `presupuesto` lienzos. */
  function preparar() {
    const capas = mapa.capas;
    for (let fase = MARCAR; fase <= REPINTAR_ESCALA; fase++) {
      for (let k = 0; k < capas.length; k++) {
        const capa = capas[k], at = capa.atlas === null ? atlas : capa.atlas;
        if (dibujable(capa) && porLienzos(at) && disponible(at)) recorrerChunks(capa, at, fase);
      }
    }
  }

  /** Empieza un cuadro. false si no hay nada que dibujar todavía. */
  function empezar() {
    if (destruido || !(camara.ancho > 0 && camara.alto > 0 && lienzo.width > 0)) return false;
    numero++;
    v[ESCALA] = camara.zoom * lienzo.width / camara.ancho;
    metricas.dibujos = 0;
    metricas.instancias = 0;
    metricas.subidas = 0;
    return true;
  }

  function contarMemoria() {
    let bytes = 0;
    for (let k = 0; k < entradas.length; k++) bytes += entradas[k].lienzo.width * entradas[k].lienzo.height * 4;
    metricas.ranurasUsadas = entradas.length;
    metricas.bytesGpu = bytes;
  }

  function dibujarPasada(pasada) {
    if (typeof pasada.dibujar2D !== 'function') {
      if (!avisoPasada) console.warn('[mapa-tiles] canvas2d: se omiten las pasadas sin dibujar2D');
      avisoPasada = true;
      return;
    }
    ctx.save();
    pasada.dibujar2D(ctx, cuadro);
    ctx.restore();
  }

  const renderizador = {
    metricas,
    contextoPerdido: false,

    redimensionar(anchoDispositivo, altoDispositivo) {
      if (!(anchoDispositivo >= 0 && altoDispositivo >= 0)) throw invalida(`medidas inválidas (${anchoDispositivo}, ${altoDispositivo})`);
      const factor = Math.min(1, densidadMaxima / camara.dpr);
      const ancho = Math.round(anchoDispositivo * factor), alto = Math.round(altoDispositivo * factor);
      if (lienzo.width !== ancho) lienzo.width = ancho;
      if (lienzo.height !== alto) lienzo.height = alto;
    },

    /** Pinta sin tope lo visible. @returns {number} chunks que quedaron sin pintar (o atlas sin páginas) */
    cargarChunksVisibles() {
      if (!empezar()) return 0;
      pendientes = 0;
      presupuesto = Infinity;
      preparar();
      contarMemoria();
      return pendientes;
    },

    /** @returns {boolean} true si quedaron repintados pendientes */
    dibujar(ahoraMs) {
      if (!empezar()) return false;
      if (animador !== null) animador.actualizar(ahoraMs);
      ordenar();
      presupuesto = repintadosPorCuadro;
      preparar();
      pendientes = 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = colorFondo;
      ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      cuadro.ahora = ahoraMs;
      cuadro.ancho = lienzo.width;
      cuadro.alto = lienzo.height;
      cuadro.escala = v[ESCALA];
      for (let k = 0; k < elementos.length; k++) {
        const capa = elementos[k];
        if (capa.indice === undefined) { dibujarPasada(capa); continue; }
        if (!dibujable(capa)) continue;
        const at = capa.atlas === null ? atlas : capa.atlas;
        if (!disponible(at)) continue;
        if (capa.tinte !== 0xffffff && !avisoTinte) {
          avisoTinte = true;
          console.warn(`[mapa-tiles] canvas2d: el tinte de las capas no se aplica (capa "${capa.nombre}")`);
        }
        ctx.globalAlpha = capa.opacidad;
        ctx.imageSmoothingEnabled = at.filtro !== 'cercano';
        if (porLienzos(at)) recorrerChunks(capa, at, DIBUJAR);
        else dibujarDirecto(capa, at);
        ctx.globalAlpha = 1;
      }
      contarMemoria();
      return pendientes > 0;
    },

    /** Sin efecto: el estado del contexto 2D se fija en cada cuadro. */
    invalidarEstado() {},

    destruir() {
      if (destruido) return;
      destruido = true;
      for (const entrada of entradas) { entrada.lienzo.width = 0; entrada.lienzo.height = 0; }
      entradas.length = 0;
      for (const pasada of pasadas) pasada.destruir?.();
      contarMemoria();
    },
  };

  // Fuera del literal: un getter adentro deja el objeto en modo diccionario.
  Object.defineProperty(renderizador, 'zoomMinimoSugerido', {
    enumerable: true,
    get() {
      const ancho = camara.ancho, alto = camara.alto;
      if (!(ancho > 0 && alto > 0)) return camara.zoomMinimo;
      if (!porLienzos(atlas)) return Math.sqrt(ancho * alto / (A * C * TILES_SUGERIDOS));
      // Con u = 1 / zoom, por capa entran (a u + 2)(b u + 2) chunks: se despeja u para los lienzos que hay.
      const capas = Math.max(1, mapa.capas.filter(dibujable).length);
      const m = Math.max(6, Math.floor(lienzosMaximos / capas));
      const a = ancho / (LADO_CHUNK * A), b = alto / (LADO_CHUNK * C);
      return (a * b) / (Math.sqrt((a + b) * (a + b) + a * b * (m - 4)) - (a + b));
    },
  });
  return renderizador;
}
