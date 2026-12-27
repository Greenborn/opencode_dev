// Tiempos y memoria de la sección 3 de PLAN_PROFUNDIDAD_3D.md. Tarea T16.
// Uso: node bench/correr.mjs [--estricto]
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { procesarPar, aGris } from '@greenborn/profundidad-3d';
import { detectarBordes } from '@greenborn/profundidad-3d/bordes';
import { bytesDeVolumen } from '@greenborn/profundidad-3d/estereo';
import { crearMalla } from '@greenborn/profundidad-3d/malla';
import { exportarGLB } from '@greenborn/profundidad-3d/exportar';
import { crearPar } from '@greenborn/profundidad-3d/sintetico';

const presupuestos = JSON.parse(readFileSync(new URL('./presupuestos.json', import.meta.url), 'utf8'));
const { corridas, calentamiento } = presupuestos.medicion;
const topes = presupuestos.tiemposMs;
const fallos = [];

const mediana = valores => Float64Array.from(valores).sort()[valores.length >> 1];

/** Ejecuta `funcion` con calentamiento y devuelve la mediana en ms y los resultados medidos. */
function medir(funcion) {
  for (let i = 0; i < calentamiento; i++) funcion();
  const tiempos = [], resultados = [];
  for (let i = 0; i < corridas; i++) {
    const inicio = performance.now();
    resultados.push(funcion());
    tiempos.push(performance.now() - inicio);
  }
  return { ms: mediana(tiempos), resultados };
}

function informar(nombre, valor, tope, unidad) {
  const excede = valor > tope;
  if (excede) fallos.push(`${nombre}: ${valor.toFixed(1)} ${unidad} > ${tope}`);
  console.log(`${nombre.padEnd(28)}${valor.toFixed(1).padStart(12)} ${unidad.padEnd(6)} tope ${tope}${excede ? '  EXCEDE' : ''}`);
}

function medirFlujo(nombre, ancho, alto, numDisp) {
  const par = crearPar({ escena: 'esferas', variante: 'mano', ancho, alto });
  // El rango automático cambia con la escena: se fija la cantidad de disparidades del presupuesto, centrada en él.
  const { rango } = procesarPar(par.izquierda, par.derecha, { ladoMaximo: ancho });
  const dispMin = rango.dispMin - Math.floor((numDisp - rango.numDisp) / 2);
  const { ms, resultados } = medir(() => procesarPar(par.izquierda, par.derecha,
    { ladoMaximo: ancho, estereo: { dispMin, numDisp } }));
  informar(nombre, ms, topes[nombre], 'ms');
  for (const etapa of Object.keys(resultados[0].tiempos)) {
    console.log(`    ${etapa.padEnd(24)}${mediana(resultados.map(r => r.tiempos[etapa])).toFixed(1).padStart(12)} ms`);
  }
  return resultados[0];
}

console.log(`Node ${process.version}, ${cpus()[0].model}; mediana de ${corridas} corridas tras ${calentamiento} de calentamiento\n`);
const resultado = medirFlujo('procesarPar640x480x64', 640, 480, 64);
medirFlujo('procesarPar960x720x112', 960, 720, 112);

const gris = aGris(resultado.referencia);
informar('canny640x480', medir(() => detectarBordes(gris)).ms, topes.canny640x480, 'ms');

const { focalPx, cx, cy } = resultado.calibracion;
const datos = {
  profundidad: resultado.profundidad, disparidad: resultado.disparidadRellena, imagen: resultado.referencia,
  focalPx, cx, cy, bordes: resultado.bordes,
};
informar('crearMalla640x480Paso2', medir(() => crearMalla(datos, { paso: 2 })).ms, topes.crearMalla640x480Paso2, 'ms');
const malla = crearMalla(datos, { paso: 2 });
informar('exportarGLB', medir(() => exportarGLB(malla)).ms, topes.exportarGLB, 'ms');

informar('volumenes640x480x80', bytesDeVolumen(640, 480, 80), presupuestos.bytes.volumenes640x480x80, 'bytes');

console.log('\nNo medido aquí (requiere navegador): tareaHiloPrincipal y FPS del visor. Tamaño: npm run tamanos.');
console.log(fallos.length === 0 ? 'Todo lo medido está dentro de los presupuestos.' : `Excede:\n  ${fallos.join('\n  ')}`);
if (fallos.length > 0 && process.argv.includes('--estricto')) process.exitCode = 1;
