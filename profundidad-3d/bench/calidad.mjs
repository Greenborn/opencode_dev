// Tabla de calidad de la sección 3 de PLAN_PROFUNDIDAD_3D.md. Tarea T16.
// Uso: node bench/calidad.mjs [--estricto] [--sin-comparar]
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { procesarPar, aGris } from '@greenborn/profundidad-3d';
import { rellenarHuecos, medianaGuiada } from '@greenborn/profundidad-3d/estereo';
import { rectificar, invertirHomografia, aplicarHomografia } from '@greenborn/profundidad-3d/registro';
import { ESCENAS, VARIANTES, crearPar, disparidadEsperada, evaluarDisparidad } from '@greenborn/profundidad-3d/sintetico';

const ANCHO = 640, ALTO = 480;
export const PRESUPUESTOS = JSON.parse(readFileSync(new URL('./presupuestos.json', import.meta.url), 'utf8'));

/**
 * Máscara de la fila "Rellena": píxeles de la referencia con información de la segunda foto. Se quitan la franja
 * izquierda (tan ancha como la mayor disparidad verdadera) y los píxeles cuya correspondencia verdadera cae fuera
 * de la segunda foto rectificada. Los ocultos por otro objeto SÍ cuentan: el relleno es para ellos.
 * Solo usa la verdad y la rectificación, no la disparidad estimada.
 */
export function mascaraRellena(r, verdad, validaD) {
  const { ancho, alto } = r.valida;
  const d = verdad.disparidad.datos;
  let mayor = 0;
  for (let i = 0; i < d.length; i++) if (verdad.visible.datos[i] === 1 && d[i] > mayor) mayor = d[i];
  const franja = Math.ceil(mayor);
  const datos = new Uint8Array(ancho * alto);
  for (let y = 0; y < alto; y++) {
    for (let x = franja; x < ancho; x++) {
      const i = y * ancho + x;
      if (r.valida.datos[i] === 0 || !Number.isFinite(d[i])) continue;
      const xd = Math.round(x - d[i]);
      if (xd >= 0 && xd < ancho && validaD[y * ancho + xd] === 1) datos[i] = 1;
    }
  }
  return { ancho, alto, datos };
}

/** Percentil 99 de |yi - yd| sobre los píxeles visibles. */
function errorVerticalP99(r, verdad) {
  const valores = [];
  for (let i = 0; i < r.valida.datos.length; i++) {
    const e = verdad.errorVertical.datos[i];
    if (r.valida.datos[i] === 1 && verdad.visible.datos[i] === 1 && Number.isFinite(e)) valores.push(Math.abs(e));
  }
  const ordenados = Float64Array.from(valores).sort();
  return ordenados[Math.round(0.99 * (ordenados.length - 1))];
}

/** Mediana del error relativo de Z, con focal y línea base conocidas, sobre visibles con disparidad estimada. */
function errorZMediano(par) {
  const r = procesarPar(par.izquierda, par.derecha, { focalPx: par.focalPx, lineaBase: par.lineaBase });
  const verdad = disparidadEsperada(par, r.registro);
  const H = r.registro.HI, G = invertirHomografia(H), s = new Float64Array(2), errores = [];
  for (let y = 0; y < ALTO; y++) {
    for (let x = 0; x < ANCHO; x++) {
      const i = y * ANCHO + x;
      if (verdad.visible.datos[i] === 0 || !Number.isFinite(r.disparidad.datos[i]) || !Number.isFinite(r.profundidad.datos[i])) continue;
      aplicarHomografia(G, x, y, s);
      const xo = Math.min(ANCHO - 1, Math.max(0, Math.round(s[0]))), yo = Math.min(ALTO - 1, Math.max(0, Math.round(s[1])));
      // Z en el marco rectificado: la tercera fila de HI es la tercera fila del giro aplicada al rayo.
      const z = par.profundidad.datos[yo * ANCHO + xo] * (H[6] * s[0] + H[7] * s[1] + H[8]);
      if (Number.isFinite(z) && z > 0) errores.push(Math.abs(r.profundidad.datos[i] - z) / z);
    }
  }
  const ordenados = Float64Array.from(errores).sort();
  return ordenados[ordenados.length >> 1];
}

/** Mide un caso a 640 x 480 con las opciones por defecto. Con `comparar`, también el relleno con bordes y sin mediana. */
export function medirCaso(escena, variante, { comparar = false } = {}) {
  const par = crearPar({ escena, variante, ancho: ANCHO, alto: ALTO });
  const r = procesarPar(par.izquierda, par.derecha);
  if (r.registro.eje !== 'horizontal' || r.registro.invertido) throw new Error(`${escena} ${variante}: eje u orden inesperados`);
  const verdad = disparidadEsperada(par, r.registro);
  const validaD = rectificar(par.derecha, r.registro.HD, ANCHO, ALTO).valida.datos;
  const mascara = mascaraRellena(r, verdad, validaD);
  const evaluarRellena = mapa => evaluarDisparidad(mapa, verdad.disparidad, mascara);
  const caso = {
    escena, variante,
    disparidad: evaluarDisparidad(r.disparidad, verdad.disparidad, verdad.visible),
    rellena: evaluarRellena(r.disparidadRellena),
    errorVerticalP99: errorVerticalP99(r, verdad),
    errorZ: errorZMediano(par),
  };
  if (comparar) {
    const gris = aGris(r.referencia);
    // Las mismas opciones por defecto que usa procesarPar.
    caso.conBordes = evaluarRellena(medianaGuiada(rellenarHuecos(r.disparidad, { bordes: r.bordes }), gris));
    caso.sinMediana = evaluarRellena(rellenarHuecos(r.disparidad));
  }
  return caso;
}

function excesosDe(nombre, medida, tope) {
  const excesos = [];
  if (medida.densidad < tope.densidad) excesos.push(`${nombre} densidad ${pct(medida.densidad)} < ${pct(tope.densidad)}`);
  for (const clave of ['mal1', 'mal2']) {
    if (medida[clave] > tope[clave]) excesos.push(`${nombre} ${clave} ${pct(medida[clave])} > ${pct(tope[clave])}`);
  }
  if (medida.errorMedio > tope.errorMedio) excesos.push(`${nombre} error medio ${medida.errorMedio.toFixed(3)} > ${tope.errorMedio}`);
  return excesos;
}

/** Lista de lo que un caso excede según presupuestos.json. */
export function excesos(caso) {
  const c = PRESUPUESTOS.calidad, lista = [];
  const fila = c.filas.find(f => f.escenas.includes(caso.escena) && f.variantes.includes(caso.variante));
  if (fila !== undefined) lista.push(...excesosDe('sin relleno', caso.disparidad, fila));
  const rellenas = caso.variante === 'alineado' ? c.rellenaSinFranjaIzquierda : c.rellenaDesalineadas;
  if (Object.hasOwn(rellenas, caso.escena)) lista.push(...excesosDe('rellena', caso.rellena, rellenas[caso.escena]));
  if (caso.variante !== 'alineado' && !(caso.errorVerticalP99 <= c.errorVerticalP99Px)) {
    lista.push(`error vertical p99 ${caso.errorVerticalP99.toFixed(2)} > ${c.errorVerticalP99Px}`);
  }
  const topeZ = c.errorZRelativoMediano[caso.variante === 'alineado' ? 'alineado' : 'resto'];
  if (!(caso.errorZ <= topeZ)) lista.push(`error de Z ${pct(caso.errorZ)} > ${pct(topeZ)}`);
  return lista;
}

const pct = x => `${(100 * x).toFixed(2)}`;
const celdas = m => `${pct(m.densidad).padStart(6)} ${pct(m.mal1).padStart(5)} ${pct(m.mal2).padStart(5)} ${m.errorMedio.toFixed(3)}`;

function principal() {
  const comparar = !process.argv.includes('--sin-comparar');
  console.log('640 x 480. Columnas: densidad % / mal1 % / mal2 % / error medio px\n');
  console.log(`${'escena'.padEnd(12)}${'variante'.padEnd(10)}${'sin relleno'.padEnd(26)}${'rellena'.padEnd(26)}vert.p99  Z %`);
  const casos = [], fallos = [];
  for (const escena of ESCENAS) {
    for (const variante of VARIANTES) {
      const caso = medirCaso(escena, variante, { comparar });
      casos.push(caso);
      const lista = excesos(caso);
      for (const e of lista) fallos.push(`${escena} ${variante}: ${e}`);
      console.log(`${escena.padEnd(12)}${variante.padEnd(10)}${celdas(caso.disparidad).padEnd(26)}${celdas(caso.rellena).padEnd(26)}` +
        `${caso.errorVerticalP99.toFixed(2).padStart(6)}  ${pct(caso.errorZ).padStart(5)}${lista.length > 0 ? '  EXCEDE' : ''}`);
    }
  }
  if (comparar) {
    console.log('\nRelleno: actual (sin bordes, con mediana) / con bordes / sin mediana');
    for (const c of casos) {
      console.log(`${c.escena.padEnd(12)}${c.variante.padEnd(10)}${celdas(c.rellena).padEnd(26)}| ${celdas(c.conBordes).padEnd(26)}| ${celdas(c.sinMediana)}`);
    }
  }
  console.log(fallos.length === 0 ? '\nTodo dentro de los presupuestos.' : `\nExcede (${fallos.length}):\n  ${fallos.join('\n  ')}`);
  if (fallos.length > 0 && process.argv.includes('--estricto')) process.exitCode = 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
