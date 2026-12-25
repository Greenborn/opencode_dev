// Worker de la demo: genera los chunks del mundo infinito con ruido de valor. Sin dependencias.
// Recibe { tipo: 'iniciar', semilla, tiles } y luego { tipo: 'chunk', id, cx, cy }.
// Responde { id, terreno, decoracion } (dos Uint16Array transferidos) o { id, error }.

const LADO = 32;
let semilla = 0;
let tiles = null;

function azar(x, y, s) {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 461845907) ^ Math.imul(s + 1, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Ruido de valor con interpolación suave; 0 a 1. `escala` en tiles. */
function ruido(x, y, escala, s) {
  const px = x / escala, py = y / escala;
  const x0 = Math.floor(px), y0 = Math.floor(py);
  const fx = px - x0, fy = py - y0;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = azar(x0, y0, s), b = azar(x0 + 1, y0, s), c = azar(x0, y0 + 1, s), d = azar(x0 + 1, y0 + 1, s);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

const fractal = (x, y, s) => ruido(x, y, 48, s) * 0.6 + ruido(x, y, 16, s + 1) * 0.28 + ruido(x, y, 6, s + 2) * 0.12;

function generar(cx, cy) {
  const terreno = new Uint16Array(LADO * LADO), decoracion = new Uint16Array(LADO * LADO);
  for (let ly = 0; ly < LADO; ly++) {
    for (let lx = 0; lx < LADO; lx++) {
      const x = cx * LADO + lx, y = cy * LADO + ly, i = ly * LADO + lx;
      const altura = fractal(x, y, semilla);
      const humedad = fractal(x, y, semilla + 10);
      const r = azar(x, y, semilla + 20);
      if (altura < 0.4) terreno[i] = tiles.agua;
      else if (altura < 0.45) terreno[i] = tiles.arena;
      else if (altura > 0.68) {
        terreno[i] = tiles.piedra;
        if (r < 0.08) decoracion[i] = tiles.roca;
      } else if (humedad > 0.56) {
        terreno[i] = tiles.pastoAlto;
        if (r < 0.3) decoracion[i] = tiles.copa;
        else if (r < 0.4) decoracion[i] = tiles.arbusto;
      } else {
        terreno[i] = r < 0.1 ? tiles.pastoFlores : tiles.pasto;
        if (r > 0.985) decoracion[i] = tiles.flor;
      }
    }
  }
  return { terreno, decoracion };
}

self.onmessage = ({ data }) => {
  if (data.tipo === 'iniciar') {
    ({ semilla, tiles } = data);
    return;
  }
  try {
    if (tiles === null) throw new Error('ruido.worker: falta el mensaje "iniciar"');
    const { terreno, decoracion } = generar(data.cx, data.cy);
    self.postMessage({ id: data.id, terreno, decoracion }, [terreno.buffer, decoracion.buffer]);
  } catch (error) {
    console.error('[demo] ruido.worker:', error);
    self.postMessage({ id: data.id, error: error.message });
  }
};
