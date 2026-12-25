// Streaming de chunks alrededor de la cámara. Plan: PLAN_MAPA_TILES.md, tarea T20.
import { BITS_CHUNK, CELDAS_CHUNK, LADO_CHUNK } from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';

const ESPERAS_MS = [1000, 4000, 16000];
const ENTREGAS_POR_CUADRO = 2;
const HOLGURA = 2;           // chunks más allá del margen antes de cancelar una carga
const SESGO = 0.5;           // peso del sentido del movimiento en la prioridad
const CHUNK_MAXIMO = 1 << 19;   // |tile| < 2^24

const invalida = mensaje => new ErrorMapaTiles('OPCION_INVALIDA', `crearGestorChunks: ${mensaje}`);
const claveDe = (cx, cy) => (cy + CHUNK_MAXIMO) * 2 * CHUNK_MAXIMO + cx + CHUNK_MAXIMO;

/**
 * Carga los chunks cercanos a la cámara y descarta los lejanos. La unidad es la posición (cx, cy), con todas sus capas.
 * Llamar `actualizar()` una vez por cuadro, después de `camara.actualizar` y con las medidas de la cámara ya fijadas.
 * Una carga que llega reemplaza lo que hubiera en el mapa en esa posición.
 * @param {Object} opciones
 * @param {Object} opciones.mapa
 * @param {Object} opciones.camara
 * @param {number[]} opciones.capas  índices de las capas que se cargan
 * @param {(cx:number, cy:number, senal:AbortSignal)=>Promise<Array<Uint16Array|null>>} opciones.cargar  un arreglo por capa de `capas`; null = vacía
 * @param {number} [opciones.margen]  chunks alrededor de la vista
 * @param {number} [opciones.maximoChunks]  posiciones residentes; tienen que entrar la vista más el margen
 * @param {number} [opciones.concurrencia]  cargas simultáneas
 * @param {(error:Error, cx:number, cy:number)=>void} [opciones.alErrar]  sin ella, `console.error`
 * @param {(cx:number, cy:number, datos:Array<Uint16Array|null>)=>void} [opciones.alDescartar]  síncrona; recibe una copia
 *   de los chunks editados después de cargarse, antes de sacarlos del mapa
 * @param {()=>number} [opciones.reloj]  milisegundos, para los reintentos
 * @returns {{actualizar:Function, precargar:Function, estado:{cargando:number, pendientes:number, cargados:number, fallidos:number}, destruir:Function}}
 *   `precargar()` se resuelve cuando lo visible está en el mapa y se rechaza si un chunk visible agota los reintentos.
 */
export function crearGestorChunks({
  mapa, camara, capas, cargar, margen = 1, maximoChunks = 512, concurrencia = 4, alErrar, alDescartar,
  reloj = () => performance.now(),
}) {
  if (!mapa || !camara) throw invalida(`faltan mapa o camara (${mapa}, ${camara})`);
  if (!Array.isArray(capas) || capas.length === 0 || new Set(capas).size !== capas.length
    || !capas.every(c => Number.isInteger(c) && c >= 0 && c < mapa.capas.length)) {
    throw invalida(`capas tiene que ser una lista de índices de capas del mapa, sin repetir (${JSON.stringify(capas)})`);
  }
  if (typeof cargar !== 'function') throw invalida(`falta la función cargar (${cargar})`);
  for (const [nombre, valor, minimo] of [['margen', margen, 0], ['maximoChunks', maximoChunks, 1], ['concurrencia', concurrencia, 1]]) {
    if (!Number.isInteger(valor) || valor < minimo) throw invalida(`${nombre} tiene que ser un entero mayor o igual a ${minimo} (${valor})`);
  }
  if ((2 * margen + 1) ** 2 > maximoChunks) throw invalida(`con margen ${margen} no entra ni un chunk en maximoChunks ${maximoChunks}`);

  const proyeccion = mapa.proyeccion, limites = mapa.limites;
  // Rango de chunks admitido.
  const minCx = limites === null ? 1 - CHUNK_MAXIMO : limites.x >> BITS_CHUNK;
  const minCy = limites === null ? 1 - CHUNK_MAXIMO : limites.y >> BITS_CHUNK;
  const maxCx = limites === null ? CHUNK_MAXIMO - 1 : (limites.x + limites.ancho - 1) >> BITS_CHUNK;
  const maxCy = limites === null ? CHUNK_MAXIMO - 1 : (limites.y + limites.alto - 1) >> BITS_CHUNK;

  const entradas = new Map();      // clave → posición pedida, recibida, cargada o fallida
  const listos = [], fallados = [], esperas = [];
  let visibles = new Map(), buscadas = new Map();
  let cola = [], enCola = 0;
  let enVuelo = 0, cargados = 0, destruido = false, temporizador = null;

  // Vista: se recalcula solo si cambia la cámara o el mapa, sin asignar memoria.
  const rango = new Int32Array(4), tiles = new Int32Array(4), tile = new Int32Array(2);
  const caja = new Float64Array(4);
  let vista = new Int32Array(64), largoVista = 0;
  let versionCamara = -1, versionMapa = -1, firma = -1;
  let centroX = 0, centroY = 0, hayCentro = false;

  const estado = { cargando: 0, pendientes: 0, cargados: 0, fallidos: 0 };

  function contar() {
    estado.cargando = enVuelo;
    estado.pendientes = cola.length - enCola + listos.length;
    estado.cargados = cargados;
    estado.fallidos = fallados.length;
  }

  function mirar() {
    if (camara.version === versionCamara && mapa.version === versionMapa) return;
    let h = 0;
    largoVista = 0;
    const ancho = camara.ancho / camara.zoom, alto = camara.alto / camara.zoom;
    for (let k = 0; k < capas.length; k++) {
      const capa = mapa.capas[capas[k]];
      const x0 = camara.x * capa.parallaxX - ancho / 2 - capa.desplazamientoX;
      const y0 = camara.y * capa.parallaxY - alto / 2 - capa.desplazamientoY;
      const x1 = x0 + ancho, y1 = y0 + alto;
      proyeccion.rangoVisible(x0, y0, x1, y1, 0, 0, proyeccion.anchoTile, proyeccion.altoTile, rango);
      proyeccion.limitesDeRango(rango, tiles);
      const cx1 = Math.min(maxCx, tiles[2] >> BITS_CHUNK), cy1 = Math.min(maxCy, tiles[3] >> BITS_CHUNK);
      let enCapa = 0;
      for (let cy = Math.max(minCy, tiles[1] >> BITS_CHUNK); cy <= cy1; cy++) {
        for (let cx = Math.max(minCx, tiles[0] >> BITS_CHUNK); cx <= cx1; cx++) {
          proyeccion.cajaDeChunk(cx, cy, caja);
          if (!(caja[0] < x1 && caja[2] > x0 && caja[1] < y1 && caja[3] > y0)) continue;
          if (++enCapa > maximoChunks) throw invalida(`la vista no entra en maximoChunks ${maximoChunks}: subirlo o acercar el zoom`);
          if (largoVista === vista.length) {
            const mayor = new Int32Array(vista.length * 2);
            mayor.set(vista);
            vista = mayor;
          }
          vista[largoVista++] = cx;
          vista[largoVista++] = cy;
          h = (Math.imul(h ^ cx, 0x9E3779B1) ^ Math.imul(cy, 0x85EBCA6B)) & 0x3fffffff;
        }
      }
    }
    h = (h ^ largoVista) & 0x3fffffff;
    if (h !== firma) replanificar();
    firma = h;
    versionCamara = camara.version;
    versionMapa = mapa.version;
  }

  /** Distancia de Chebyshev, en chunks, a la vista. */
  function lejania(cx, cy) {
    let minima = Infinity;
    for (const v of visibles.values()) minima = Math.min(minima, Math.max(Math.abs(cx - v.cx), Math.abs(cy - v.cy)));
    return minima;
  }

  function replanificar() {
    const nuevasVisibles = new Map(), nuevas = new Map();
    for (let p = 0; p < largoVista; p += 2) {
      const cx = vista[p], cy = vista[p + 1], clave = claveDe(cx, cy);
      if (nuevasVisibles.has(clave)) continue;
      nuevasVisibles.set(clave, { cx, cy });
      for (let y = Math.max(minCy, cy - margen); y <= Math.min(maxCy, cy + margen); y++) {
        for (let x = Math.max(minCx, cx - margen); x <= Math.min(maxCx, cx + margen); x++) nuevas.set(claveDe(x, y), { cx: x, cy: y });
      }
    }
    if (nuevas.size > maximoChunks) {
      throw invalida(`la vista más el margen ${margen} son ${nuevas.size} chunks y maximoChunks es ${maximoChunks}`);
    }
    visibles = nuevasVisibles;
    buscadas = nuevas;

    // Lo que quedó lejos y todavía no está en el mapa se cancela u olvida.
    for (const [clave, e] of entradas) {
      if (e.estado === 'cargado' || lejania(e.cx, e.cy) <= margen + HOLGURA) continue;
      entradas.delete(clave);
      if (e.estado === 'cargando') {
        enVuelo--;
        e.control.abort();
      } else {
        const lista = e.estado === 'listo' ? listos : fallados;
        lista.splice(lista.indexOf(e), 1);
      }
    }

    proyeccion.mundoATile(camara.x, camara.y, tile);
    const x = (tile[0] + 0.5) / LADO_CHUNK, y = (tile[1] + 0.5) / LADO_CHUNK;
    let dx = hayCentro ? x - centroX : 0, dy = hayCentro ? y - centroY : 0;
    const largo = Math.hypot(dx, dy);
    if (largo > 0) { dx /= largo; dy /= largo; }
    centroX = x;
    centroY = y;
    hayCentro = true;
    cola = [];
    enCola = 0;
    for (const [clave, { cx, cy }] of buscadas) {
      if (entradas.has(clave)) continue;
      const ox = cx + 0.5 - x, oy = cy + 0.5 - y;
      cola.push({ clave, cx, cy, prioridad: Math.hypot(ox, oy) - SESGO * (ox * dx + oy * dy) });
    }
    cola.sort((a, b) => a.prioridad - b.prioridad);
  }

  function pedir(e) {
    e.estado = 'cargando';
    e.control = new AbortController();
    enVuelo++;
    const control = e.control;
    // El ejecutor convierte en rechazo una excepción síncrona de cargar.
    new Promise(resolver => resolver(cargar(e.cx, e.cy, control.signal))).then(
      datos => {
        // Llegó tarde (cancelada o gestor destruido): se descarta.
        if (control.signal.aborted) return;
        if (!Array.isArray(datos) || datos.length !== capas.length || !datos.every(d => d === null || d?.length === CELDAS_CHUNK)) {
          fallar(e, new ErrorMapaTiles('CHUNK_INVALIDO', `cargar(${e.cx}, ${e.cy}) tiene que dar ${capas.length} arreglos de ${CELDAS_CHUNK} celdas o null (${datos})`));
        } else {
          enVuelo--;
          e.estado = 'listo';
          e.datos = datos;
          listos.push(e);
        }
        seguirPrecarga();
      },
      error => {
        if (control.signal.aborted) {
          console.log(`mapa-tiles: carga cancelada del chunk (${e.cx}, ${e.cy}):`, error);
          return;
        }
        fallar(e, error);
        seguirPrecarga();
      },
    );
  }

  function fallar(e, error) {
    enVuelo--;
    e.estado = 'fallido';
    e.error = error;
    e.cuando = e.intentos < ESPERAS_MS.length ? reloj() + ESPERAS_MS[e.intentos] : Infinity;
    e.intentos++;
    fallados.push(e);
    contar();
    if (alErrar === undefined) console.error(`mapa-tiles: falló la carga del chunk (${e.cx}, ${e.cy}):`, error);
    else alErrar(error, e.cx, e.cy);
  }

  function lanzar() {
    for (let i = 0; i < fallados.length && enVuelo < concurrencia; i++) {
      const e = fallados[i];
      if (!buscadas.has(e.clave) || e.cuando === Infinity || reloj() < e.cuando) continue;
      fallados.splice(i--, 1);
      pedir(e);
    }
    while (enVuelo < concurrencia && enCola < cola.length) {
      const { clave, cx, cy } = cola[enCola++];
      const e = { clave, cx, cy, estado: '', control: null, datos: null, versiones: null, intentos: 0, cuando: 0, error: null };
      entradas.set(clave, e);
      pedir(e);
    }
  }

  function versionDe(capa, e) {
    const i = mapa.indiceChunk(capa, e.cx, e.cy);
    return i < 0 ? 0 : mapa.almacen.version[i];
  }

  function entregar(tope) {
    for (let n = 0; n < tope && listos.length > 0; n++) {
      const e = listos.shift();
      for (let k = 0; k < capas.length; k++) {
        if (e.datos[k] === null) mapa.quitarChunk(capas[k], e.cx, e.cy);
        else mapa.fijarChunk(capas[k], e.cx, e.cy, e.datos[k]);
      }
      e.versiones = capas.map(capa => versionDe(capa, e));
      e.datos = null;
      e.estado = 'cargado';
      cargados++;
    }
  }

  function copiar(capa, e) {
    const i = mapa.indiceChunk(capa, e.cx, e.cy);
    if (i < 0) return null;
    const desde = mapa.almacen.desplazamiento(i);
    return mapa.almacen.paginas[i >> 6].slice(desde, desde + CELDAS_CHUNK);
  }

  function descartar() {
    while (cargados > maximoChunks) {
      let lejano = null, maxima = -1;
      // Solo lo que no se busca: descartar el margen lo volvería a pedir enseguida.
      for (const e of entradas.values()) {
        if (e.estado !== 'cargado' || buscadas.has(e.clave)) continue;
        const d = (e.cx + 0.5 - centroX) ** 2 + (e.cy + 0.5 - centroY) ** 2;
        if (d > maxima) { maxima = d; lejano = e; }
      }
      if (lejano === null) return;
      // Si alDescartar lanza, el chunk queda en el mapa.
      if (alDescartar !== undefined && capas.some((capa, k) => versionDe(capa, lejano) !== lejano.versiones[k])) {
        alDescartar(lejano.cx, lejano.cy, capas.map(capa => copiar(capa, lejano)));
      }
      for (let k = 0; k < capas.length; k++) mapa.quitarChunk(capas[k], lejano.cx, lejano.cy);
      entradas.delete(lejano.clave);
      cargados--;
    }
  }

  function avanzar(tope) {
    mirar();
    if (listos.length > 0) {
      entregar(tope);
      descartar();
    } else if (cargados > maximoChunks) descartar();
    lanzar();
    contar();
  }

  function terminar(error) {
    clearTimeout(temporizador);
    temporizador = null;
    for (const espera of esperas.splice(0)) {
      if (error === null) espera.resolver();
      else espera.rechazar(error);
    }
  }

  /** Avanza la precarga sin depender del bucle del juego: entrega todo lo recibido y agenda el próximo reintento. */
  function seguirPrecarga() {
    contar();
    if (esperas.length === 0) return;
    try {
      avanzar(Infinity);
      let completo = true, proximo = Infinity;
      for (const clave of visibles.keys()) {
        const e = entradas.get(clave);
        if (e?.estado === 'cargado') continue;
        completo = false;
        if (e?.estado !== 'fallido') continue;
        if (e.cuando === Infinity) {
          terminar(e.error);
          return;
        }
        proximo = Math.min(proximo, e.cuando);
      }
      if (completo) terminar(null);
      else if (proximo !== Infinity) {
        clearTimeout(temporizador);
        temporizador = setTimeout(() => {
          temporizador = null;
          seguirPrecarga();
        }, Math.max(0, proximo - reloj()));
      }
    } catch (error) {
      console.error('mapa-tiles: falló la precarga:', error);
      terminar(error);
    }
  }

  return {
    estado,

    actualizar() {
      if (destruido) return;
      avanzar(ENTREGAS_POR_CUADRO);
      if (esperas.length > 0) seguirPrecarga();
    },

    precargar() {
      return new Promise((resolver, rechazar) => {
        if (destruido) {
          rechazar(invalida('precargar en un gestor destruido'));
          return;
        }
        esperas.push({ resolver, rechazar });
        seguirPrecarga();
      });
    },

    /** Cancela las cargas. Lo que ya está en el mapa queda, sin pasar por `alDescartar`. */
    destruir() {
      if (destruido) return;
      destruido = true;
      for (const e of entradas.values()) if (e.estado === 'cargando') e.control.abort();
      entradas.clear();
      listos.length = fallados.length = 0;
      cola = [];
      enCola = enVuelo = cargados = 0;
      contar();
      terminar(invalida('el gestor fue destruido durante la precarga'));
    },
  };
}
