// Composición del atlas en lienzos y objeto Atlas (PLAN_MAPA_TILES.md, sección 5.6).
import { ID_MAXIMO } from '../nucleo/constantes.js';
import { cerrarPlan, empaquetarEstantes, fallar, planificarAtlas, ubicarTile } from './plan.js';

const MARCOS_MAXIMOS = 65536;   // el marco de un sprite es Uint16

function crearLienzo(ancho, alto) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(ancho, alto);
  if (typeof document === 'undefined') fallar('sin OffscreenCanvas ni document');
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  return lienzo;
}

function contexto(lienzo) {
  const ctx = lienzo.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

function leerPixeles(pagina, ancho, alto) {
  if (typeof pagina.getContext === 'function') {
    const ctx = pagina.getContext('2d');
    if (ctx) return ctx.getImageData(0, 0, ancho, alto).data;
  }
  const ctx = contexto(crearLienzo(ancho, alto));
  ctx.drawImage(pagina, 0, 0);
  return ctx.getImageData(0, 0, ancho, alto).data;
}

/** Un tile es opaco si todos sus alfas son 255. Lee cada página una sola vez. */
function calcularOpacos(plan, paginas, cantidad, anchoTile, altoTile) {
  const opacos = new Uint8Array(ID_MAXIMO + 1), lugar = [0, 0, 0];
  let datos, leida = -1;
  for (let id = 1; id <= cantidad; id++) {
    ubicarTile(plan, id, lugar);
    const [x, y, pagina] = lugar;
    if (pagina !== leida) { datos = leerPixeles(paginas[pagina], plan.anchoPagina, plan.altoPagina); leida = pagina; }
    let opaco = 1;
    for (let f = y; opaco && f < y + altoTile; f++) {
      for (let c = x; c < x + anchoTile; c++) {
        if (datos[(f * plan.anchoPagina + c) * 4 + 3] !== 255) { opaco = 0; break; }
      }
    }
    opacos[id] = opaco;
  }
  return opacos;
}

/**
 * Marcos 0 (vacío) y de los tiles, con lugar para `extra` sprites. El punto de apoyo de un tile es la
 * esquina inferior izquierda de su imagen, como los objetos con tile de Tiled.
 */
function marcosDeTiles(plan, cantidad, anchoTile, altoTile, extra = 0) {
  const marcos = new Float32Array((cantidad + 1 + extra) * 8), lugar = [0, 0, 0];
  for (let id = 1; id <= cantidad; id++) {
    ubicarTile(plan, id, lugar);
    marcos.set([lugar[0], lugar[1], anchoTile, altoTile, lugar[2], 0, -altoTile, 0], id * 8);
  }
  return marcos;
}

function validarAnimaciones(animaciones, cantidad) {
  const existe = id => Number.isInteger(id) && id >= 1 && id <= cantidad;
  for (const { id, cuadros } of animaciones) {
    if (!existe(id) || !cuadros?.length || !cuadros.every(c => existe(c.id) && c.ms > 0)) fallar(`animación inválida (id ${id})`);
  }
}

function validarAspecto(filtro, anclaX, anclaY) {
  if ((filtro !== 'cercano' && filtro !== 'lineal') || !Number.isFinite(anclaX) || !(anclaY === null || Number.isFinite(anclaY))) {
    fallar(`filtro o ancla inválidos (${filtro}, ${anclaX}, ${anclaY})`);
  }
}

/** Atlas a partir de un plan y páginas ya compuestas (canvas o ImageBitmap). Síncrono: útil para atlas procedurales. */
export function crearAtlas({ plan, paginas, cantidad, anchoTile, altoTile, filtro = 'cercano', anclaX = 0, anclaY = null, animaciones = [], opacos = null, marcos = null, recomponer = null }) {
  if (!plan || !(anchoTile > 0 && anchoTile <= plan.pasoX && altoTile > 0 && altoTile <= plan.pasoY)) {
    fallar(`plan ausente o tile inválido (${anchoTile}x${altoTile})`);
  }
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > ID_MAXIMO) fallar(`cantidad inválida (${cantidad})`);
  const necesarias = Math.ceil(cantidad / (1 << (plan.bitsColumnas + plan.bitsFilas)));
  if (!(paginas?.length >= necesarias)) fallar(`faltan páginas: ${necesarias}`);
  if (marcos && (marcos.length % 8 || marcos.length < (cantidad + 1) * 8)) fallar(`marcos con largo inválido (${marcos.length})`);
  validarAspecto(filtro, anclaX, anclaY);
  validarAnimaciones(animaciones, cantidad);

  const opacosFinal = opacos ? opacos.slice() : calcularOpacos(plan, paginas, cantidad, anchoTile, altoTile);
  const animados = new Uint8Array(ID_MAXIMO + 1);
  for (const { id, cuadros } of animaciones) {
    animados[id] = 1;
    // Un animado solo tapa lo de abajo si todos sus cuadros lo hacen.
    if (cuadros.some(c => !opacosFinal[c.id])) opacosFinal[id] = 0;
  }
  const marcosFinal = marcos ? marcos : marcosDeTiles(plan, cantidad, anchoTile, altoTile);

  const atlas = {
    anchoTile, altoTile, cantidad, plan, paginas, filtro, anclaX, anclaY,
    marcos: marcosFinal, cantidadMarcos: marcosFinal.length / 8,
    opacos: opacosFinal, animados, animaciones,
    recomponer: recomponer && (async () => {
      const nuevas = await recomponer();
      atlas.paginas = nuevas;
      return nuevas;
    }),
    marcoDeSprite: i => cantidad + 1 + i,
    liberarPaginas() {
      if (!atlas.paginas) return;
      for (const pagina of atlas.paginas) pagina.close?.();   // solo los ImageBitmap tienen close
      atlas.paginas = null;
    },
    destruir() {
      atlas.liberarPaginas();
      atlas.recomponer = null;
    },
  };
  return atlas;
}

function fallaDeImagen(error, ruta, senal) {
  console.error(`[mapa-tiles] falló la imagen ${ruta}`, error);
  if (senal?.aborted) throw error;
  return fallar(`no se pudo cargar ${ruta}: ${error.message}`, 'IMAGEN_NO_CARGADA');
}

/** Lo que se conserva de un origen: el Blob comprimido, o el objeto que entregó quien llama. */
async function obtenerOrigen(origen, senal) {
  if (!origen) fallar(`falta un origen (${origen})`);
  if (typeof origen !== 'string') return { dato: origen, ruta: '(objeto)' };
  try {
    const respuesta = await fetch(origen, { signal: senal });
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    return { dato: await respuesta.blob(), ruta: origen };
  } catch (error) {
    return fallaDeImagen(error, origen, senal);
  }
}

/** Decodifica en paralelo, entrega las imágenes a `usar` y cierra los bitmaps propios pase lo que pase. */
async function conImagenes(origenes, senal, usar) {
  const propias = new Set();
  const cerrar = bitmap => { if (propias.delete(bitmap)) bitmap.close(); };
  try {
    const resultados = await Promise.allSettled(origenes.map(async ({ dato, ruta }) => {
      if (!(typeof Blob === 'function' && dato instanceof Blob)) return dato;
      try {
        const bitmap = await createImageBitmap(dato, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });
        propias.add(bitmap);
        return bitmap;
      } catch (error) {
        return fallaDeImagen(error, ruta, senal);
      }
    }));
    const fallida = resultados.find(r => r.status === 'rejected');
    if (fallida) throw fallida.reason;
    senal?.throwIfAborted();
    return usar(resultados.map(r => r.value), cerrar);
  } finally {
    propias.forEach(cerrar);
  }
}

/** Posición en la imagen de cada tile de un tileset. El tile parcial del borde se ignora. */
function cortarFuente(imagen, ruta, { anchoTile, altoTile, margen = 0, espaciado = 0, cantidad }) {
  const columnas = Math.floor((imagen.width - 2 * margen + espaciado) / (anchoTile + espaciado));
  const filas = Math.floor((imagen.height - 2 * margen + espaciado) / (altoTile + espaciado));
  const disponibles = Math.max(0, columnas) * Math.max(0, filas);
  const total = cantidad === undefined ? disponibles : cantidad;
  if (!Number.isInteger(total) || total < 1 || total > disponibles) fallar(`${ruta}: hay ${disponibles} tiles, no ${total}`);
  return Array.from({ length: total }, (_, i) => ({
    x: margen + (i % columnas) * (anchoTile + espaciado),
    y: margen + Math.floor(i / columnas) * (altoTile + espaciado),
  }));
}

/** Agranda la página (sin pasar `ladoMaximo`) hasta que entren el sprite más grande y, si se puede, todos juntos. */
function planParaSprites(plan, rects, cantidad, ladoMaximo) {
  if (rects.length === 0) return plan;
  const { pasoX, pasoY, nivelesMip } = plan;
  let { bitsColumnas, bitsFilas } = plan;
  let anchoMayor = 0, altoMayor = 0, area = 0;
  for (const { ancho, alto } of rects) {
    anchoMayor = Math.max(anchoMayor, ancho);
    altoMayor = Math.max(altoMayor, alto);
    area += (ancho + (1 << nivelesMip)) * (alto + (1 << nivelesMip));
  }
  for (;;) {
    const ancho = pasoX << bitsColumnas, alto = pasoY << bitsFilas;
    const puedeAncho = ancho * 2 <= ladoMaximo, puedeAlto = alto * 2 <= ladoMaximo;
    if (puedeAncho && ancho < anchoMayor) bitsColumnas++;
    else if (puedeAlto && alto < altoMayor) bitsFilas++;
    else if (area > ancho * alto && puedeAncho && (ancho <= alto || !puedeAlto)) bitsColumnas++;
    else if (area > ancho * alto && puedeAlto) bitsFilas++;
    else return cerrarPlan(pasoX, pasoY, bitsColumnas, bitsFilas, cantidad, nivelesMip);
  }
}

/**
 * Descarga, decodifica y reempaqueta uno o más tilesets en un solo atlas.
 * Las páginas de sprites van después de las de tiles y se cuentan en `plan.paginas`.
 * @param {Object} opciones
 * @param {Array<{origen:string|Blob|ImageBitmap|HTMLCanvasElement|OffscreenCanvas, anchoTile:number, altoTile:number, margen?:number, espaciado?:number, cantidad?:number}>} opciones.fuentes
 * @param {Array<{origen:string|Blob|ImageBitmap|HTMLCanvasElement|OffscreenCanvas, marcos:Array<{x:number,y:number,ancho:number,alto:number,anclaX?:number,anclaY?:number}>}>} [opciones.sprites]
 *   El ancla se suma al punto de apoyo; por defecto, el apoyo es el centro de la base de la imagen.
 * @param {'cercano'|'lineal'} [opciones.filtro]
 * @param {number} [opciones.nivelesMip]  0 a 4
 * @param {number} [opciones.anclaX]  px desde la celda hasta la imagen
 * @param {number|null} [opciones.anclaY]  null = apoya la base de la imagen en la base de la celda
 * @param {Array<{id:number, cuadros:Array<{id:number, ms:number}>}>} [opciones.animaciones]
 * @param {AbortSignal} [opciones.senal]
 * @returns {Promise<Object>} Atlas (PLAN_MAPA_TILES.md, sección 5.6)
 */
export async function cargarAtlas({ fuentes, sprites = [], filtro = 'cercano', nivelesMip = 0, anclaX = 0, anclaY = null, animaciones = [], ladoMaximo = 2048, senal }) {
  if (!fuentes?.length) fallar(`fuentes vacías (${fuentes})`);
  const { anchoTile, altoTile } = fuentes[0];
  fuentes.forEach((f, i) => {
    const { margen = 0, espaciado = 0 } = f;
    if (f.anchoTile !== anchoTile || f.altoTile !== altoTile) fallar(`fuente ${i}: tiles de ${f.anchoTile}x${f.altoTile}, no de ${anchoTile}x${altoTile}; cargarla como sprites`);
    if (![margen, espaciado].every(v => Number.isInteger(v) && v >= 0)) fallar(`fuente ${i}: margen o espaciado inválido (${margen}, ${espaciado})`);
  });
  for (const { marcos } of sprites) {
    for (const { x, y, ancho, alto } of marcos) {
      if (![x, y, ancho - 1, alto - 1].every(v => Number.isInteger(v) && v >= 0)) fallar(`marco inválido (${x}, ${y}, ${ancho}, ${alto})`);
    }
  }
  validarAspecto(filtro, anclaX, anclaY);
  // Valida medidas y opciones antes de descargar nada.
  planificarAtlas({ anchoTile, altoTile, cantidad: 1, ladoMaximo, nivelesMip });
  senal?.throwIfAborted();

  const origenes = await Promise.all([...fuentes, ...sprites].map(f => obtenerOrigen(f.origen, senal)));

  const componer = () => conImagenes(origenes, senal, (imagenes, cerrar) => {
    const cortes = fuentes.map((f, i) => cortarFuente(imagenes[i], origenes[i].ruta, f));
    const cantidad = cortes.reduce((n, c) => n + c.length, 0);
    const rects = [];
    sprites.forEach(({ marcos }, i) => {
      const imagen = imagenes[fuentes.length + i];
      for (const m of marcos) {
        if (m.x + m.ancho > imagen.width || m.y + m.alto > imagen.height) fallar(`marco fuera de ${origenes[fuentes.length + i].ruta} (${m.x}, ${m.y}, ${m.ancho}, ${m.alto})`);
        rects.push(m);
      }
    });
    if (cantidad + 1 + rects.length > MARCOS_MAXIMOS) fallar(`demasiados marcos (${cantidad + 1 + rects.length})`);

    const planTiles = planParaSprites(planificarAtlas({ anchoTile, altoTile, cantidad, ladoMaximo, nivelesMip }), rects, cantidad, ladoMaximo);
    const estantes = empaquetarEstantes(rects, planTiles.anchoPagina, planTiles.altoPagina, 1 << nivelesMip);
    const primeraSprite = planTiles.paginas;
    const plan = cerrarPlan(planTiles.pasoX, planTiles.pasoY, planTiles.bitsColumnas, planTiles.bitsFilas, cantidad, nivelesMip, estantes.paginas);
    const paginas = Array.from({ length: plan.paginas }, () => crearLienzo(plan.anchoPagina, plan.altoPagina));
    const contextos = paginas.map(contexto);
    const marcos = marcosDeTiles(plan, cantidad, anchoTile, altoTile, rects.length);

    let id = 1, n = 0;
    const lugar = [0, 0, 0];
    imagenes.forEach((imagen, i) => {
      if (i < fuentes.length) {
        for (const { x, y } of cortes[i]) {
          ubicarTile(plan, id++, lugar);
          contextos[lugar[2]].drawImage(imagen, x, y, anchoTile, altoTile, lugar[0], lugar[1], anchoTile, altoTile);
        }
      } else {
        for (const { x, y, ancho, alto, anclaX: ax = -ancho / 2, anclaY: ay = -alto } of sprites[i - fuentes.length].marcos) {
          const p = estantes.posiciones[n], pagina = primeraSprite + p.pagina;
          contextos[pagina].drawImage(imagen, x, y, ancho, alto, p.x, p.y, ancho, alto);
          marcos.set([p.x, p.y, ancho, alto, pagina, ax, ay, 0], (cantidad + 1 + n) * 8);
          n++;
        }
      }
      cerrar(imagen);
    });
    return { plan, paginas, cantidad, marcos };
  });

  // La señal es de la carga inicial: recomponer no debe fallar si se abortó después.
  const primera = await componer();
  senal = undefined;
  return crearAtlas({
    ...primera, anchoTile, altoTile, filtro, anclaX, anclaY, animaciones,
    recomponer: async () => (await componer()).paginas,
  });
}
