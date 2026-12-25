import { crearMapa } from '@greenborn/mapa-tiles';
import { ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { ordenarPorClave } from '@greenborn/mapa-tiles/sprites';
import { FORMA, crearColisionador, crearFormas, crearResultado } from '@greenborn/mapa-tiles/colisiones';
import { crearBuscador, crearRejilla } from '@greenborn/mapa-tiles/caminos';
import { aplicarAutotile, reglasBlob47 } from '@greenborn/mapa-tiles/autotile';
import { leerChunk } from '@greenborn/mapa-tiles/binario';
import { crearRanuras } from '../../src/webgl2/ranuras.js';
import { crearAzar } from '../../test/ayudas/azar.js';

const mapaVacio = () => crearMapa({ proyeccion: ortogonal({ anchoTile: 16, altoTile: 16 }) });

export const casos = [
  { id: 'ranuras.cuadro-4-capas', preparar() {
    // 4 capas x 24 chunks visibles, con desplazamiento: el caso normal de un cuadro.
    const r = crearRanuras({ cantidad: 1024, capas: 4 });
    return i => {
      r.iniciarCuadro();
      for (let capa = 0; capa < 4; capa++) for (let c = 0; c < 24; c++) r.pedir(capa, (i >> 6) + (c & 3), c >> 2, c + capa * 24, 1);
    };
  } },
  { id: 'sprites.ordenar-2000', vueltasMemoria: 5000, preparar() {
    const n = 2000, azar = crearAzar(2), claves = new Float32Array(n), indices = new Uint16Array(n), aux = new Uint16Array(n);
    for (let i = 0; i < n; i++) { claves[i] = azar() * 2000; indices[i] = i; }
    ordenarPorClave(indices, claves, n, aux);
    // Coherencia entre cuadros: cada sprite se mueve poco.
    return i => { for (let k = i % 10; k < n; k += 10) claves[k] += ((k * 7 + i) % 5) - 2; ordenarPorClave(indices, claves, n, aux); };
  } },
  { id: 'colisiones.moverCaja', preparar() {
    const mapa = mapaVacio(), capa = mapa.agregarCapa({ nombre: 'solidos' }).indice, formas = crearFormas();
    formas.fijar(1, FORMA.SOLIDA);
    mapa.rellenar(capa, 0, 10, 200, 2, 1);
    const col = crearColisionador({ mapa, capas: [capa], formas }), res = crearResultado();
    return i => { col.moverCaja(20 + (i % 2000), 140, 12, 18, 2.5, 6, res); };
  } },
  { id: 'caminos.astar-256', vueltasMemoria: 20, preparar() {
    const rejilla = crearRejilla({ x: 0, y: 0, ancho: 256, alto: 256, topologia: 'recta8' }), azar = crearAzar(3);
    for (let i = 0; i < rejilla.costos.length; i++) rejilla.costos[i] = azar() < 0.25 ? 0 : 1;
    rejilla.fijarCosto(0, 0, 1); rejilla.fijarCosto(255, 255, 1);
    const b = crearBuscador({ rejilla }), salida = new Int32Array(4096);
    return () => { b.buscar(0, 0, 255, 255, salida); };
  } },
  { id: 'autotile.pincel-3x3', preparar() {
    const mapa = mapaVacio(), origen = mapa.agregarCapa({ nombre: 'terreno', visible: false }).indice, destino = mapa.agregarCapa({ nombre: 'suelo' }).indice;
    const reglas = reglasBlob47({ terreno: 1, primerId: 1 });
    mapa.rellenar(origen, 0, 0, 128, 128, 1);
    return i => {
      const x = 4 + (i * 5) % 110, y = 4 + (i * 3) % 110;
      mapa.rellenar(origen, x, y, 3, 3, i & 1);
      aplicarAutotile({ mapa, origen, destino, reglas, x, y, ancho: 3, alto: 3 });
    };
  } },
  { id: 'binario.leerChunk-rle', preparar() {
    // RLE (codificación 2): pares [repeticiones, celda] en Uint16 little endian; 128 tramos de 8.
    const bytes = new Uint8Array(new Uint16Array(256).map((_, i) => (i & 1 ? 1 + (i >> 1) : 8)).buffer), destino = new Uint16Array(1024);
    return () => { leerChunk(bytes, 0, 2, destino); };
  } },
];
