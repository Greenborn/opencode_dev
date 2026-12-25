// Prueba de carga: capas, sprites, zoom, ruta de dibujo, densidad y renderizador ajustables.
// Los controles se guardan en la URL porque cambiar de ruta o de renderizador recarga la página.
import { ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearLoteSprites, pasadaSprites } from '@greenborn/mapa-tiles/sprites';
import { crearBase } from '../comun/base.js';
import { arteOrtogonal, artePersonaje, marcoPersonaje, DIRECCION, TILES } from '../comun/arte.js';

const LADO = 256, PX = 16;
const CAPAS = 8;
const SPRITES_MAXIMOS = 10000;
// Caja en la que rebotan los sprites, en px de mundo, centrada en el mapa.
const CAJA_ANCHO = 1280, CAJA_ALTO = 960;
const DENSIDADES = ['auto', '0.5', '1', '1.5', '2', '3'];
const DECORACION = [TILES.flor, TILES.roca, TILES.arbusto, TILES.copa, TILES.cartel, TILES.antorcha, TILES.tronco];

/** Azar determinista de 0 a 1. */
function azar(n, semilla) {
  let h = Math.imul(n + 374761393, 668265263) ^ Math.imul(semilla + 1, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function numeroDeUrl(parametros, nombre, inicial, minimo, maximo) {
  const texto = parametros.get(nombre);
  if (texto === null) return inicial;
  const v = Number(texto);
  if (v >= minimo && v <= maximo) return v;
  console.log(`[demo] parámetro ${nombre} fuera de rango (${texto}): se usa ${inicial}`);
  return inicial;
}

function recordar(nombre, valor) {
  const parametros = new URLSearchParams(location.search);
  parametros.set(nombre, valor);
  history.replaceState(null, '', `?${parametros}`);
}

function recargar(nombre, valor) {
  recordar(nombre, valor);
  location.reload();
}

/** Capa 0: terreno completo. Las demás: decoración transparente, para que todas cuesten algo. */
function celdasDeCapa(capa) {
  const celdas = new Uint16Array(LADO * LADO);
  const terreno = [TILES.pasto, TILES.pasto, TILES.pasto, TILES.pastoFlores, TILES.pastoAlto, TILES.tierra, TILES.arena, TILES.agua];
  for (let y = 0; y < LADO; y++) {
    for (let x = 0; x < LADO; x++) {
      const i = y * LADO + x;
      if (capa === 0) celdas[i] = terreno[Math.floor(azar((y >> 3) * LADO + (x >> 3), 1) * terreno.length)];
      else if (azar(i, 10 + capa) < 0.12) celdas[i] = DECORACION[capa - 1];
    }
  }
  return celdas;
}

export async function iniciar(contexto) {
  const { opciones } = contexto;
  const parametros = new URLSearchParams(location.search);
  let capas = Math.round(numeroDeUrl(parametros, 'capas', 4, 1, CAPAS));
  const inicialSprites = Math.round(numeroDeUrl(parametros, 'sprites', 1000, 0, SPRITES_MAXIMOS));
  const zoomInicial = numeroDeUrl(parametros, 'zoom', 2, 0.25, 8);
  const pedidaDensidad = parametros.get('densidad');
  const densidad = DENSIDADES.includes(pedidaDensidad) ? pedidaDensidad : 'auto';

  const arte = arteOrtogonal();
  const lote = crearLoteSprites({ capacidad: SPRITES_MAXIMOS });
  const centroX = LADO * PX / 2, centroY = LADO * PX / 2;
  const base = await crearBase(contexto, {
    proyeccion: ortogonal({ anchoTile: PX, altoTile: PX }),
    atlas: { fuentes: [arte.fuente], sprites: [artePersonaje()], animaciones: arte.animaciones },
    capas: Array.from({ length: CAPAS }, (_, i) => ({ nombre: `capa ${i + 1}`, opaca: i === 0, visible: i < capas })),
    limites: { x: 0, y: 0, ancho: LADO, alto: LADO },
    camara: { x: centroX, y: centroY, zoom: zoomInicial, zoomMinimo: 0.25, limites: { x0: 0, y0: 0, x1: LADO * PX, y1: LADO * PX } },
    crearPasadas: ({ atlas }) => [pasadaSprites({ lote, atlas, orden: CAPAS })],
    lote,
    velocidadTeclas: 400,
  });
  const { mapa, camara, atlas } = base;
  for (let c = 0; c < CAPAS; c++) mapa.escribirRect(c, 0, 0, LADO, LADO, celdasDeCapa(c));

  // ---------- Sprites ----------
  const ids = new Int32Array(SPRITES_MAXIMOS);
  const velocidadX = new Float32Array(SPRITES_MAXIMOS), velocidadY = new Float32Array(SPRITES_MAXIMOS);   // por id
  const marcoInicial = atlas.marcoDeSprite(0);
  const x0 = centroX - CAJA_ANCHO / 2, x1 = centroX + CAJA_ANCHO / 2, y0 = centroY - CAJA_ALTO / 2, y1 = centroY + CAJA_ALTO / 2;
  let cantidad = 0, mover = true, siempre = true, recorrer = false, reloj = 0;

  function fijarSprites(n) {
    while (cantidad < n) {
      const id = lote.agregar(marcoInicial, x0 + azar(cantidad, 30) * CAJA_ANCHO, y0 + azar(cantidad, 31) * CAJA_ALTO);
      const angulo = azar(cantidad, 32) * Math.PI * 2, rapidez = 20 + azar(cantidad, 33) * 60;
      velocidadX[id] = Math.cos(angulo) * rapidez;
      velocidadY[id] = Math.sin(angulo) * rapidez;
      ids[cantidad++] = id;
    }
    while (cantidad > n) lote.quitar(ids[--cantidad]);
  }
  fijarSprites(inicialSprites);

  function moverSprites(dt) {
    const cuadro = Math.floor(reloj * 8) & 3;
    for (let k = 0; k < cantidad; k++) {
      const id = ids[k];
      let x = lote.x[id] + velocidadX[id] * dt, y = lote.y[id] + velocidadY[id] * dt;
      if (x < x0 || x > x1) { velocidadX[id] = -velocidadX[id]; x = x < x0 ? x0 : x1; }
      if (y < y0 || y > y1) { velocidadY[id] = -velocidadY[id]; y = y < y0 ? y0 : y1; }
      lote.x[id] = x;
      lote.y[id] = lote.claveY[id] = y;
      const vx = velocidadX[id], vy = velocidadY[id];
      const direccion = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? DIRECCION.izquierda : DIRECCION.derecha) : (vy < 0 ? DIRECCION.arriba : DIRECCION.abajo);
      lote.marco[id] = atlas.marcoDeSprite(marcoPersonaje(direccion, cuadro, id % 3));
    }
    if (cantidad > 0) lote.version++;
  }

  // ---------- Controles ----------
  opciones.agregar({
    tipo: 'rango', etiqueta: 'Capas', valor: capas, minimo: 1, maximo: CAPAS,
    alCambiar: n => {
      capas = n;
      for (let c = 0; c < CAPAS; c++) mapa.capas[c].visible = c < n;
      mapa.version++;
      recordar('capas', n);
    },
  });
  opciones.agregar({
    tipo: 'rango', etiqueta: 'Sprites', valor: inicialSprites, minimo: 0, maximo: SPRITES_MAXIMOS, paso: 100,
    alCambiar: n => {
      fijarSprites(n);
      recordar('sprites', n);
    },
  });
  opciones.agregar({
    tipo: 'rango', etiqueta: 'Zoom', valor: zoomInicial, minimo: 0.25, maximo: 8, paso: 0.25,
    alCambiar: z => {
      camara.zoomEn(z / camara.zoom, camara.ancho / 2, camara.alto / 2);
      recordar('zoom', z);
    },
  });
  const ruta = parametros.get('ruta');
  opciones.agregar({
    tipo: 'selector', etiqueta: 'Ruta de dibujo', valor: ruta === null ? 'auto' : ruta, lista: ['auto', 'instancias', 'campo'],
    alCambiar: v => recargar('ruta', v),
  });
  opciones.agregar({
    tipo: 'selector', etiqueta: 'Densidad', valor: densidad,
    lista: DENSIDADES.map(v => ({ valor: v, texto: v === 'auto' ? 'adaptativa' : `${v}x` })),
    alCambiar: v => {
      base.fijarDensidad(v === 'auto' ? null : Number(v));
      recordar('densidad', v);
    },
  });
  if (densidad !== 'auto') base.fijarDensidad(Number(densidad));
  opciones.agregar({
    tipo: 'selector', etiqueta: 'Renderizador', valor: base.tipoRender,
    lista: [{ valor: 'webgl2', texto: 'WebGL2' }, { valor: 'canvas2d', texto: 'Canvas2D' }],
    alCambiar: v => recargar('render', v),
  });
  opciones.agregar({ tipo: 'casilla', etiqueta: 'Mover sprites', valor: mover, alCambiar: v => { mover = v; } });
  opciones.agregar({ tipo: 'casilla', etiqueta: 'Redibujar siempre', valor: siempre, alCambiar: v => { siempre = v; } });
  opciones.agregar({ tipo: 'casilla', etiqueta: 'Recorrido automático', valor: recorrer, alCambiar: v => { recorrer = v; } });
  if (base.tipoRender === 'canvas2d') {
    opciones.informe()('Canvas2D no dibuja los sprites: pasadaSprites no implementa dibujar2D. Las cifras miden solo las capas.');
  }
  const informe = opciones.informe();
  let ultimoZoom = -1, ultimosSprites = -1, ultimasCapas = -1;

  return {
    ...base,
    actualizar(dt) {
      base.actualizar(dt);
      if (dt > 0) {
        reloj += dt;
        if (mover) moverSprites(dt);
        // Círculo alrededor del centro: entran chunks nuevos y se miden las subidas.
        if (recorrer) camara.irA(centroX + Math.cos(reloj * 0.3) * 1200, centroY + Math.sin(reloj * 0.3) * 1200);
        if (siempre) base.ensuciar();
      }
      if (camara.zoom !== ultimoZoom || cantidad !== ultimosSprites || capas !== ultimasCapas) {
        ultimoZoom = camara.zoom;
        ultimosSprites = cantidad;
        ultimasCapas = capas;
        informe(`Aplicado: ${capas} capas · ${cantidad} sprites · zoom ${camara.zoom.toFixed(2)}`);
      }
    },
  };
}
