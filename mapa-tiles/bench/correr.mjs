// Benchmarks del núcleo en Node. Uso: npm run bench [-- filtro] [-- --estricto]
// Cada caso de bench/casos/ exporta { id, tarea, preparar() } y preparar() devuelve operacion(i).
// Un caso cuyo módulo falta se informa como PENDIENTE; cualquier otro error corta con código 1.
import { readdirSync, readFileSync } from 'node:fs';
import { bytesPorLlamada } from '../test/ayudas/memoria.js';

const args = process.argv.slice(2);
const estricto = args.includes('--estricto');
const filtro = args.find(a => !a.startsWith('--'));
const presupuestos = JSON.parse(readFileSync(new URL('./presupuestos.json', import.meta.url), 'utf8')).node;
const ahora = () => Number(process.hrtime.bigint());

/** Mediana de ns por operación: ajusta la cantidad de vueltas para que cada ronda dure unos 20 ms. */
function medir(operacion) {
  let vueltas = 1;
  for (;;) {
    const t = ahora();
    for (let i = 0; i < vueltas; i++) operacion(i);
    if (ahora() - t > 2e7) break;
    vueltas *= 2;
  }
  const rondas = [];
  for (let r = 0; r < 15; r++) {
    const t = ahora();
    for (let i = 0; i < vueltas; i++) operacion(i);
    rondas.push((ahora() - t) / vueltas);
  }
  return rondas.sort((a, b) => a - b)[7];
}

let fallas = 0, pendientes = 0;
for (const archivo of readdirSync(new URL('./casos/', import.meta.url)).filter(f => f.endsWith('.mjs')).sort()) {
  const { casos } = await import(new URL(`./casos/${archivo}`, import.meta.url));
  for (const caso of casos) {
    if (filtro && !caso.id.includes(filtro)) continue;
    let operacion;
    try {
      operacion = await caso.preparar();
      operacion(0);
    } catch (e) {
      if (e.codigo !== 'NO_IMPLEMENTADO') throw e;
      pendientes++;
      console.log(`PENDIENTE  ${caso.id.padEnd(30)} ${e.message}`);
      continue;
    }
    const tope = presupuestos[caso.id];
    if (!tope) throw new Error(`Falta el presupuesto de "${caso.id}" en bench/presupuestos.json`);
    const ns = medir(operacion);
    const bytes = bytesPorLlamada(operacion, { vueltas: caso.vueltasMemoria ?? 20000 });
    const bien = ns <= tope.ns && bytes <= tope.bytes;
    if (!bien) fallas++;
    console.log(`${bien ? 'ok       ' : 'EXCEDIDO '}  ${caso.id.padEnd(30)} ${ns.toFixed(1).padStart(11)} ns / ${tope.ns}   ${bytes.toFixed(1).padStart(6)} B / ${tope.bytes}`);
  }
}
console.log(`\nExcedidos: ${fallas}. Pendientes: ${pendientes}. Node ${process.version}.`);
if (estricto && (fallas || pendientes)) process.exitCode = 1;
