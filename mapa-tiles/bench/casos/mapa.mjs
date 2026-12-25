import { crearMapa, crearCamara } from '@greenborn/mapa-tiles';
import { ortogonal, isometrica, hexagonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearAzar } from '../../test/ayudas/azar.js';

/** Mapa de 512 x 512 lleno, con una capa. */
function mapaLleno() {
  const mapa = crearMapa({ proyeccion: ortogonal({ anchoTile: 16, altoTile: 16 }) });
  const capa = mapa.agregarCapa({ nombre: 'suelo' }).indice;
  const chunk = new Uint16Array(1024);
  const azar = crearAzar(1);
  for (let cy = 0; cy < 16; cy++) for (let cx = 0; cx < 16; cx++) {
    for (let i = 0; i < 1024; i++) chunk[i] = 1 + Math.floor(azar() * 200);
    mapa.fijarChunk(capa, cx, cy, chunk);
  }
  return { mapa, capa };
}
let sumidero = 0;

export const casos = [
  { id: 'mapa.obtenerCelda', preparar() { const { mapa, capa } = mapaLleno(); return i => { sumidero ^= mapa.obtenerCelda(capa, (i * 7) & 511, (i * 13) & 511); }; } },
  { id: 'mapa.fijarCelda', preparar() { const { mapa, capa } = mapaLleno(); return i => { mapa.fijarCelda(capa, (i * 7) & 511, (i * 13) & 511, 1 + (i % 200)); }; } },
  { id: 'mapa.escribirRect-128', vueltasMemoria: 200, preparar() {
    const { mapa, capa } = mapaLleno();
    const a = new Uint16Array(128 * 128).fill(1), b = new Uint16Array(128 * 128).fill(2);
    return i => { mapa.escribirRect(capa, 5, 9, 128, 128, i & 1 ? a : b); };
  } },
  { id: 'proyeccion.rango-isometrica', preparar() {
    const p = isometrica({ anchoTile: 64, altoTile: 32 }), s = new Int32Array(4);
    return i => { p.rangoVisible(i, 40, i + 400, 840, 0, -32, 64, 64, s); };
  } },
  { id: 'proyeccion.pick-hexagonal', preparar() {
    const p = hexagonal({ anchoTile: 28, altoTile: 32, lado: 16 }), s = new Int32Array(2);
    return i => { p.mundoATile((i * 17) % 5000, (i * 31) % 5000, s); };
  } },
  { id: 'camara.cuadro', preparar() {
    const camara = crearCamara({ zoom: 2 });
    camara.fijarMedidas(390, 844, 2);
    const p = new Float64Array(2);
    return i => { camara.mover(i & 1 ? 3 : -3, 1); camara.actualizar(1 / 60); camara.pantallaAMundo(100, 200, p); };
  } },
];
