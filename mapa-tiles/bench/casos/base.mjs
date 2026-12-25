import { empaquetarCelda, rotar90 } from '@greenborn/mapa-tiles';
import { crearMedidor } from '@greenborn/mapa-tiles/bucle';

export const casos = [
  { id: 'celda.rotar90', preparar() { let c = empaquetarCelda(9); return () => { c = rotar90(c); }; } },
  { id: 'medidor.registrar', preparar() { const m = crearMedidor(); return i => m.registrar(i & 15); } },
];
