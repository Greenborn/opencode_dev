// Prueba de la demo en Chrome real: cada escenario en móvil (táctil emulado) y escritorio.
// Uso: npm run test:navegador [-- --escenario=id] [-- --capturas=carpeta] [-- --url=http://localhost:5175]
// Levanta la demo en 5175 y la cierra al terminar. Si el puerto está ocupado falla sin tocar a quien lo ocupa.
// CHROME_PATH permite elegir otro ejecutable.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const opcion = n => process.argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const url = opcion('url'), solo = opcion('escenario'), capturas = opcion('capturas');
const PERFILES = {
  movil: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  'movil-apaisado': { viewport: { width: 740, height: 360 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  escritorio: { viewport: { width: 1366, height: 768 } },
};
let servidor = null, navegador = null, fallas = 0;
try {
  if (!url) {
    servidor = await createServer({ root: fileURLToPath(new URL('../demo', import.meta.url)), logLevel: 'warn' });
    await servidor.listen();
  }
  const base = url ?? 'http://localhost:5175';
  if (capturas) mkdirSync(capturas, { recursive: true });
  navegador = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  for (const [perfil, opciones] of Object.entries(PERFILES)) {
    const contexto = await navegador.newContext(opciones);
    const pagina = await contexto.newPage();
    const errores = [];
    pagina.on('pageerror', e => errores.push(e.message));
    pagina.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
    pagina.on('response', r => { if (r.status() >= 400) errores.push(`${r.status()} ${r.url()}`); });
    await pagina.goto(base);
    const lista = await pagina.locator('#escenario option').evaluateAll(os => os.map(o => o.value));
    const ids = solo ? lista.filter(i => i === solo) : lista;
    if (!ids.length) throw new Error(`No existe el escenario "${solo}"`);
    for (const id of ids) {
      errores.length = 0;
      await pagina.goto(`${base}/?escenario=${id}`);
      await pagina.waitForFunction(() => document.documentElement.dataset.estado !== undefined, null, { timeout: 15000 });
      await pagina.waitForTimeout(700);
      const r = await pagina.evaluate(() => ({
        estado: document.documentElement.dataset.estado,
        fps: document.getElementById('hFps').textContent,
        desborde: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight,
        chicos: [...document.querySelectorAll('button, select, a')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 40).length,
      }));
      if (r.desborde) errores.push('la página se desborda');
      if (r.chicos) errores.push(`${r.chicos} controles de menos de 40 px`);
      if (r.estado === 'error') errores.push('el escenario terminó en error');
      if (capturas) await pagina.screenshot({ path: `${capturas}/${perfil}-${id}.png` });
      if (errores.length) fallas++;
      console.log(`${errores.length ? 'FALLA' : 'ok   '} ${perfil.padEnd(15)} ${id.padEnd(14)} ${r.estado.padEnd(10)} ${r.fps} FPS ${errores.join(' | ')}`);
    }
    await contexto.close();
  }
} finally {
  await navegador?.close();
  await servidor?.close();
}
console.log(fallas ? `\n${fallas} fallas` : '\nSin fallas');
process.exitCode = fallas ? 1 : 0;
