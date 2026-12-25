// Lista lo implementado y lo pendiente según el contrato. `--json` para usarlo desde otra herramienta;
// `--exigir` sale con código 1 si queda algo pendiente (evita publicar el andamiaje).
import { CONTRATO, importar, tareaPendiente } from '../test/ayudas/contrato.js';

const pendientes = [];
let total = 0;
for (const subpath of Object.keys(CONTRATO)) {
  const modulo = await importar(subpath);
  for (const [nombre, valor] of Object.entries(modulo)) {
    total++;
    const tarea = tareaPendiente(valor);
    if (tarea) pendientes.push({ subpath, nombre, tarea });
  }
}
if (process.argv.includes('--json')) console.log(JSON.stringify({ total, pendientes }, null, 2));
else {
  pendientes.sort((a, b) => a.tarea.localeCompare(b.tarea));
  for (const p of pendientes) console.log(`${p.tarea}  ${p.subpath.padEnd(18)} ${p.nombre}`);
  console.log(`\n${total - pendientes.length} de ${total} exportaciones listas; ${pendientes.length} pendientes.`);
}
if (process.argv.includes('--exigir') && pendientes.length) process.exitCode = 1;
