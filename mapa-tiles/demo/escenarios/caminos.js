// Caminos: A* en un worker para el héroe y un campo de flujo compartido por 500 unidades.
import { ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearBuscadorEnWorker, crearCampoFlujo, crearRejilla } from '@greenborn/mapa-tiles/caminos';
import { crearLoteSprites, pasadaSprites } from '@greenborn/mapa-tiles/sprites';
import { crearBase } from '../comun/base.js';
import { arteOrtogonal, artePersonaje, marcoPersonaje, DIRECCION, PALETA, TILES } from '../comun/arte.js';

const LADO = 96, PX = 16;
const UNIDADES = 500;
const MARCAS_MAXIMAS = 2000;
const RADIO_DESTINO = 3;                 // las unidades se reparten en un cuadrado alrededor del destino
const VELOCIDAD = 48, VELOCIDAD_HEROE = 96;   // px de mundo por segundo sobre terreno de costo 1
const COSTO_ARENA = 3;

/** Azar determinista de 0 a 1. */
function azar(n, semilla) {
  let h = Math.imul(n + 374761393, 668265263) ^ Math.imul(semilla + 1, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Puntos de la marca de camino y de la cruz de destino. */
function arteMarcas() {
  const origen = document.createElement('canvas');
  origen.width = 24;
  origen.height = 16;
  const ctx = origen.getContext('2d');
  ctx.fillStyle = PALETA.blanco;
  ctx.fillRect(2, 2, 4, 4);
  ctx.fillStyle = PALETA.rojo;
  for (let i = 0; i < 16; i++) {
    ctx.fillRect(8 + i, i, 2, 2);
    ctx.fillRect(22 - i, i, 2, 2);
  }
  return {
    origen,
    marcos: [{ x: 0, y: 0, ancho: 8, alto: 8, anclaX: -4, anclaY: -4 }, { x: 8, y: 0, ancho: 16, alto: 16, anclaX: -8, anclaY: -8 }],
  };
}

/** Suelo (con lagunas y arena) y obstáculos. Devuelve también el costo de cada celda: 0 bloquea. */
function generarTerreno() {
  const suelo = new Uint16Array(LADO * LADO).fill(TILES.pasto);
  const muros = new Uint16Array(LADO * LADO);
  const costos = new Uint8Array(LADO * LADO).fill(1);
  const rectangulo = (x, y, ancho, alto, fn) => {
    for (let ty = y; ty < Math.min(LADO, y + alto); ty++) for (let tx = x; tx < Math.min(LADO, x + ancho); tx++) fn(ty * LADO + tx);
  };
  const entero = (k, semilla, n) => Math.floor(azar(k, semilla) * n);
  for (let k = 0; k < 30; k++) {
    rectangulo(entero(k, 1, LADO), entero(k, 2, LADO), 4 + entero(k, 3, 8), 4 + entero(k, 4, 8), i => { suelo[i] = TILES.arena; costos[i] = COSTO_ARENA; });
  }
  for (let k = 0; k < 22; k++) {
    rectangulo(entero(k, 5, LADO), entero(k, 6, LADO), 3 + entero(k, 7, 6), 3 + entero(k, 8, 5), i => { suelo[i] = TILES.agua; costos[i] = 0; });
  }
  for (let k = 0; k < 70; k++) {
    const largo = 5 + entero(k, 9, 14), horizontal = azar(k, 10) < 0.5;
    rectangulo(entero(k, 11, LADO), entero(k, 12, LADO), horizontal ? largo : 1, horizontal ? 1 : largo,
      i => { muros[i] = TILES.ladrillo; costos[i] = 0; });
  }
  for (let i = 0; i < LADO * LADO; i++) {
    if (costos[i] !== 0 && azar(i, 13) < 0.03) { muros[i] = TILES.roca; costos[i] = 0; }
  }
  // Claro central: ahí arranca el héroe.
  rectangulo(LADO / 2 - 3, LADO / 2 - 3, 7, 7, i => { muros[i] = 0; suelo[i] = TILES.tierra; costos[i] = 1; });
  return { suelo, muros, costos };
}

/** El respaldo Canvas2D omite las pasadas sin `dibujar2D` y pasadaSprites no la trae: la demo dibuja los sprites acá. */
function conDibujo2D(pasada, lote, atlas) {
  return {
    ...pasada,
    dibujar2D(ctx, cuadro) {
      const { camara, escala } = cuadro;
      const x0 = camara.x - camara.ancho / (2 * camara.zoom), y0 = camara.y - camara.alto / (2 * camara.zoom);
      const marcos = atlas.marcos, cantidad = lote.ordenar();
      ctx.imageSmoothingEnabled = false;
      for (let k = 0; k < cantidad; k++) {
        const id = lote.orden[k], m = lote.marco[id] * 8, s = lote.escala[id];
        ctx.drawImage(atlas.paginas[marcos[m + 4]], marcos[m], marcos[m + 1], marcos[m + 2], marcos[m + 3],
          Math.round((lote.x[id] + marcos[m + 5] * s - x0) * escala), Math.round((lote.y[id] + marcos[m + 6] * s - y0) * escala),
          marcos[m + 2] * s * escala, marcos[m + 3] * s * escala);
      }
      cuadro.metricas.dibujos += cantidad;
    },
  };
}

export async function iniciar(contexto) {
  const { opciones } = contexto;
  const terreno = generarTerreno();
  const arte = arteOrtogonal();
  const proyeccion = ortogonal({ anchoTile: PX, altoTile: PX });
  const lote = crearLoteSprites({ capacidad: UNIDADES + MARCAS_MAXIMAS + 2 });
  const centro = (LADO / 2) * PX;

  const base = await crearBase(contexto, {
    proyeccion,
    atlas: { fuentes: [arte.fuente], sprites: [artePersonaje(), arteMarcas()], animaciones: arte.animaciones },
    capas: [{ nombre: 'suelo', opaca: true }, { nombre: 'obstaculos' }],
    limites: { x: 0, y: 0, ancho: LADO, alto: LADO },
    camara: { x: centro, y: centro, zoom: 2, zoomMinimo: 0.4, limites: { x0: 0, y0: 0, x1: LADO * PX, y1: LADO * PX } },
    crearPasadas: ({ atlas }) => [conDibujo2D(pasadaSprites({ lote, atlas, orden: 2 }), lote, atlas)],
    lote,
  });
  const { mapa, atlas } = base;
  mapa.escribirRect(0, 0, 0, LADO, LADO, terreno.suelo);
  mapa.escribirRect(1, 0, 0, LADO, LADO, terreno.muros);

  const rejilla = crearRejilla({ x: 0, y: 0, ancho: LADO, alto: LADO, topologia: proyeccion.topologia });
  rejilla.costos.set(terreno.costos);
  rejilla.version++;
  const campo = crearCampoFlujo({ rejilla });
  const buscador = crearBuscadorEnWorker({
    crearWorker: () => new Worker(new URL('../../src/caminos/caminos.worker.js', import.meta.url), { type: 'module' }),
    rejilla,
  });

  // Solo se usan celdas alcanzables desde el claro central: así ninguna unidad queda encerrada.
  const dir = new Int32Array(2), destinos = new Int32Array(2 * (2 * RADIO_DESTINO + 1) ** 2);
  const inicio = LADO / 2;
  destinos[0] = destinos[1] = inicio;
  campo.calcular(destinos, 1);
  const alcanzables = [];
  for (let ty = 0; ty < LADO; ty++) {
    for (let tx = 0; tx < LADO; tx++) if (campo.direccion(tx, ty, dir) || (tx === inicio && ty === inicio)) alcanzables.push(ty * LADO + tx);
  }
  const alcanzable = new Uint8Array(LADO * LADO);
  for (const i of alcanzables) alcanzable[i] = 1;

  // ---------- Unidades ----------
  const ids = new Int32Array(UNIDADES);
  const posX = new Float32Array(UNIDADES), posY = new Float32Array(UNIDADES);
  const metaX = new Int32Array(UNIDADES), metaY = new Int32Array(UNIDADES);   // tile hacia el que camina cada una
  const corrimientoX = new Float32Array(UNIDADES), corrimientoY = new Float32Array(UNIDADES);
  const mirada = new Uint8Array(UNIDADES);
  let reparto = 0, reloj = 0;

  function repartir() {
    reparto++;
    for (let u = 0; u < UNIDADES; u++) {
      const i = alcanzables[Math.floor(azar(u, 100 + reparto) * alcanzables.length)];
      metaX[u] = i % LADO;
      metaY[u] = Math.floor(i / LADO);
      posX[u] = metaX[u] * PX + PX / 2;
      posY[u] = metaY[u] * PX + PX / 2;
    }
  }
  repartir();
  for (let u = 0; u < UNIDADES; u++) {
    corrimientoX[u] = azar(u, 20) * 8 - 4;
    corrimientoY[u] = azar(u, 21) * 8 - 4;
    ids[u] = lote.agregar(atlas.marcoDeSprite(marcoPersonaje(DIRECCION.abajo, 0, u & 1)), posX[u], posY[u]);
    lote.escala[ids[u]] = 0.75;
  }

  // ---------- Héroe, camino y destino ----------
  const marcaPunto = atlas.marcoDeSprite(48), marcaCruz = atlas.marcoDeSprite(49);
  const heroe = { x: centro + PX / 2, y: centro + PX / 2, tx: inicio, ty: inicio, mirada: DIRECCION.abajo };
  const idHeroe = lote.agregar(atlas.marcoDeSprite(marcoPersonaje(DIRECCION.abajo, 0, 2)), heroe.x, heroe.y);
  const marcas = [];
  let camino = new Int32Array(0), paso = 0, cruz = -1, pedido = null, destruido = false;

  const informeA = opciones.informe(), informeFlujo = opciones.informe(), informeUnidades = opciones.informe();
  informeA('A*: tocar una celda libre');

  function borrarMarcas() {
    for (const id of marcas) lote.quitar(id);
    marcas.length = 0;
  }

  function calcularFlujo(tx, ty) {
    let n = 0;
    for (let y = ty - RADIO_DESTINO; y <= ty + RADIO_DESTINO; y++) {
      for (let x = tx - RADIO_DESTINO; x <= tx + RADIO_DESTINO; x++) {
        if (x < 0 || y < 0 || x >= LADO || y >= LADO || alcanzable[y * LADO + x] === 0) continue;
        destinos[2 * n] = x;
        destinos[2 * n + 1] = y;
        n++;
      }
    }
    const antes = performance.now();
    campo.calcular(destinos, n);
    informeFlujo(`Campo de flujo (${LADO} x ${LADO}, ${n} destinos): ${(performance.now() - antes).toFixed(2)} ms`);
  }

  async function irA(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= LADO || ty >= LADO || alcanzable[ty * LADO + tx] === 0) {
      informeA(`(${tx}, ${ty}) está bloqueada o no se puede alcanzar`);
      return;
    }
    if (pedido !== null) pedido.abort();
    const propio = new AbortController();
    pedido = propio;
    if (cruz >= 0) lote.quitar(cruz);
    cruz = lote.agregar(marcaCruz, tx * PX + PX / 2, ty * PX + PX / 2, 0);
    calcularFlujo(tx, ty);
    const antes = performance.now();
    try {
      const datos = await buscador.buscar(heroe.tx, heroe.ty, tx, ty, { senal: propio.signal });
      if (destruido || propio !== pedido) return;
      const ms = performance.now() - antes;
      camino = datos;
      paso = 0;
      borrarMarcas();
      for (let i = 0; i < datos.length && marcas.length < MARCAS_MAXIMAS; i += 2) {
        marcas.push(lote.agregar(marcaPunto, datos[i] * PX + PX / 2, datos[i + 1] * PX + PX / 2, 0));
      }
      informeA(datos.length === 0 ? 'A*: sin camino' : `A* en el worker: ${datos.length / 2} tiles, ${ms.toFixed(1)} ms ida y vuelta`);
    } catch (e) {
      // Un toque nuevo o el cierre del escenario cancelan la búsqueda anterior: es esperado.
      if (propio.signal.aborted || destruido) console.log('[demo] búsqueda cancelada', e);
      else {
        console.error('[demo] falló la búsqueda', e);
        informeA(`A*: ${e.message}`);
      }
    }
  }
  base.alTocar(({ tx, ty }) => { irA(tx, ty); });

  opciones.agregar({ tipo: 'boton', etiqueta: 'Repartir unidades', alCambiar: repartir });

  /** Avanza hacia (x, y) a lo sumo `avance` px. Devuelve la dirección en la que mira. */
  const orientar = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? DIRECCION.izquierda : DIRECCION.derecha) : (dy < 0 ? DIRECCION.arriba : DIRECCION.abajo));

  function moverUnidades(dt) {
    let caminando = 0;
    const cuadroPaso = Math.floor(reloj * 8) & 3;
    for (let u = 0; u < UNIDADES; u++) {
      let gx = metaX[u] * PX + PX / 2, gy = metaY[u] * PX + PX / 2;
      if (posX[u] === gx && posY[u] === gy && campo.direccion(metaX[u], metaY[u], dir)) {
        metaX[u] += dir[0];
        metaY[u] += dir[1];
        gx = metaX[u] * PX + PX / 2;
        gy = metaY[u] * PX + PX / 2;
      }
      const dx = gx - posX[u], dy = gy - posY[u];
      const largo = Math.sqrt(dx * dx + dy * dy);
      let cuadro = 0;
      if (largo > 0) {
        const avance = VELOCIDAD * dt / rejilla.costos[metaY[u] * LADO + metaX[u]];
        if (avance >= largo) {
          posX[u] = gx;
          posY[u] = gy;
        } else {
          posX[u] += dx / largo * avance;
          posY[u] += dy / largo * avance;
        }
        mirada[u] = orientar(dx, dy);
        cuadro = cuadroPaso;
        caminando++;
      }
      const id = ids[u];
      lote.x[id] = posX[u] + corrimientoX[u];
      lote.y[id] = lote.claveY[id] = posY[u] + corrimientoY[u] + 6;
      lote.marco[id] = atlas.marcoDeSprite(marcoPersonaje(mirada[u], cuadro, u & 1));
    }
    return caminando;
  }

  function moverHeroe(dt) {
    let cuadro = 0;
    let gx = heroe.tx * PX + PX / 2, gy = heroe.ty * PX + PX / 2;
    if (heroe.x === gx && heroe.y === gy && paso < camino.length) {
      heroe.tx = camino[paso];
      heroe.ty = camino[paso + 1];
      paso += 2;
      gx = heroe.tx * PX + PX / 2;
      gy = heroe.ty * PX + PX / 2;
    }
    const dx = gx - heroe.x, dy = gy - heroe.y;
    const largo = Math.sqrt(dx * dx + dy * dy);
    if (largo > 0) {
      const avance = VELOCIDAD_HEROE * dt / rejilla.costos[heroe.ty * LADO + heroe.tx];
      if (avance >= largo) {
        heroe.x = gx;
        heroe.y = gy;
      } else {
        heroe.x += dx / largo * avance;
        heroe.y += dy / largo * avance;
      }
      heroe.mirada = orientar(dx, dy);
      cuadro = Math.floor(reloj * 8) & 3;
    }
    lote.x[idHeroe] = heroe.x;
    lote.y[idHeroe] = lote.claveY[idHeroe] = heroe.y + 6;
    lote.marco[idHeroe] = atlas.marcoDeSprite(marcoPersonaje(heroe.mirada, cuadro, 2));
  }

  let ultimoConteo = -1;
  return {
    ...base,
    actualizar(dt) {
      base.actualizar(dt);
      if (!(dt > 0)) return;
      reloj += dt;
      const caminando = moverUnidades(dt);
      moverHeroe(dt);
      lote.version++;
      if (caminando !== ultimoConteo) {
        ultimoConteo = caminando;
        informeUnidades(`Unidades caminando: ${caminando} de ${UNIDADES}`);
      }
    },
    destruir() {
      destruido = true;
      if (pedido !== null) pedido.abort();
      buscador.destruir();
      base.destruir();
    },
  };
}
