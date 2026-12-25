import { ErrorMapaTiles } from '../nucleo/errores.js';

const RADIO_MAXIMO = 255;

// Memoria de trabajo compartida: se crea en el primer uso y solo crece. Por eso calcularVision no es reentrante
// (ni `bloquea` ni `visitar` pueden volver a llamarla).
let capacidad = -1;
let pila = null;        // shadowcasting: 5 enteros por fila pendiente (profundidad, inicioN, inicioD, finN, finD)
let diagonales = null;  // shadowcasting: las 4 diagonales pertenecen a dos cuadrantes y se visitan una sola vez
let vistos = null;      // rayos: tiles ya visitados en la caja de lado 2 * radio + 1
let pasada = 0;         // número de la llamada en curso, para no limpiar las marcas
const centroA = /* @__PURE__ */ new Float64Array(2);
const centroB = /* @__PURE__ */ new Float64Array(2);
const tile = /* @__PURE__ */ new Int32Array(2);

function reservar(radio) {
  capacidad = radio;
  pila = new Int32Array(5 * (((radio * radio) >> 1) + 3 * radio + 8));
  diagonales = new Uint32Array(4 * (radio + 1));
  vistos = new Uint32Array((2 * radio + 1) * (2 * radio + 1));
}

/**
 * Campo de visión desde (tx, ty). Llama `visitar(tx, ty, distancia2)` una vez por cada tile visible, incluidos
 * el origen y las paredes que se ven.
 *
 * Sin `proyeccion`, o con una afín (ortogonal, isométrica): shadowcasting simétrico por cuadrantes, con un
 * alcance circular (`distancia2 <= radio²`, distancia euclídea en tiles).
 * Con una proyección no afín (hexagonal, escalonada): un rayo del origen a cada tile del borde; el alcance y
 * `distancia2` usan `proyeccion.distancia` (pasos). Los rayos no garantizan simetría.
 *
 * @param {Object} opciones
 * @param {number} opciones.tx
 * @param {number} opciones.ty
 * @param {number} opciones.radio  entero de 0 a 255
 * @param {(tx:number,ty:number)=>boolean} opciones.bloquea
 * @param {(tx:number,ty:number,distancia2:number)=>void} opciones.visitar
 * @param {Object|null} [opciones.proyeccion]  necesaria solo en hexagonales y escalonadas
 */
export function calcularVision({ tx, ty, radio, bloquea, visitar, proyeccion = null }) {
  if ((radio | 0) !== radio || radio < 0 || radio > RADIO_MAXIMO) {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `calcularVision: radio debe ser un entero de 0 a ${RADIO_MAXIMO} (${radio})`);
  }
  if (radio > capacidad) reservar(radio);
  pasada = (pasada + 1) >>> 0;
  if (pasada === 0) {          // vuelta completa del contador: las marcas viejas dejarían de distinguirse
    diagonales.fill(0);
    vistos.fill(0);
    pasada = 1;
  }
  visitar(tx, ty, 0);
  if (radio === 0) return;
  if (proyeccion !== null && !proyeccion.afin) porRayos(tx, ty, radio, bloquea, visitar, proyeccion);
  else for (let cuadrante = 0; cuadrante < 4; cuadrante++) porCuadrante(cuadrante, tx, ty, radio, bloquea, visitar);
}

// Cuadrantes: 0 norte, 1 este, 2 sur, 3 oeste. La pendiente de una columna es columna / profundidad y se guarda
// como fracción entera, así la simetría no depende del redondeo.
function porCuadrante(cuadrante, ox, oy, radio, bloquea, visitar) {
  const radio2 = radio * radio;
  const vertical = (cuadrante & 1) === 0;
  const signo = cuadrante === 0 || cuadrante === 3 ? -1 : 1;
  pila[0] = 1; pila[1] = -1; pila[2] = 1; pila[3] = 1; pila[4] = 1;
  let tope = 5;
  while (tope > 0) {
    tope -= 5;
    const d = pila[tope];
    let inicioN = pila[tope + 1], inicioD = pila[tope + 2];
    const finN = pila[tope + 3], finD = pila[tope + 4];
    // Columnas de la fila: redondeo de d * pendiente, con los empates hacia adentro del sector.
    const desde = Math.floor((2 * d * inicioN + inicioD) / (2 * inicioD));
    const hasta = Math.ceil((2 * d * finN - finD) / (2 * finD));
    let anterior = -1;          // -1 ninguno, 0 piso, 1 pared
    for (let col = desde; col <= hasta; col++) {
      const x = vertical ? ox + col : ox + signo * d;
      const y = vertical ? oy + signo * d : oy + col;
      const pared = bloquea(x, y) ? 1 : 0;
      // Un piso solo se ve si su centro está dentro del sector (condición de simetría).
      if (pared === 1 || (col * inicioD >= d * inicioN && col * finD <= d * finN)) {
        const distancia2 = d * d + col * col;
        if (distancia2 <= radio2) {
          if (col !== d && col !== -d) visitar(x, y, distancia2);
          else {
            const diagonal = (x > ox ? 1 : 0) + (y > oy ? 2 : 0);
            const i = diagonal * (capacidad + 1) + d;
            if (diagonales[i] !== pasada) {
              diagonales[i] = pasada;
              visitar(x, y, distancia2);
            }
          }
        }
      }
      if (anterior === 1 && pared === 0) {
        inicioN = 2 * col - 1;
        inicioD = 2 * d;
      }
      if (anterior === 0 && pared === 1 && d < radio) {
        pila[tope] = d + 1; pila[tope + 1] = inicioN; pila[tope + 2] = inicioD;
        pila[tope + 3] = 2 * col - 1; pila[tope + 4] = 2 * d;
        tope += 5;
      }
      anterior = pared;
    }
    if (anterior === 0 && d < radio) {
      pila[tope] = d + 1; pila[tope + 1] = inicioN; pila[tope + 2] = inicioD;
      pila[tope + 3] = finN; pila[tope + 4] = finD;
      tope += 5;
    }
  }
}

// En las topologías por filas o columnas desplazadas, un paso cambia tx y ty en 1 como máximo: el alcance
// entra en la caja de lado 2 * radio + 1.
function porRayos(ox, oy, radio, bloquea, visitar, proyeccion) {
  const lado = 2 * radio + 1;
  const muestras = 4 * radio;
  vistos[radio * lado + radio] = pasada;
  proyeccion.centroTile(ox, oy, centroA);
  for (let by = oy - radio; by <= oy + radio; by++) {
    for (let bx = ox - radio; bx <= ox + radio; bx++) {
      if (proyeccion.distancia(ox, oy, bx, by) !== radio) continue;
      proyeccion.centroTile(bx, by, centroB);
      let x = ox, y = oy;
      for (let i = 1; i <= muestras; i++) {
        const t = i / muestras;
        // El corrimiento mínimo decide siempre igual los rayos que pasan justo por una arista.
        proyeccion.mundoATile(
          centroA[0] + (centroB[0] - centroA[0]) * t + 1e-4,
          centroA[1] + (centroB[1] - centroA[1]) * t + 2e-4,
          tile);
        if (tile[0] === x && tile[1] === y) continue;
        x = tile[0];
        y = tile[1];
        const distancia = proyeccion.distancia(ox, oy, x, y);
        if (distancia > radio) break;
        const indice = (y - oy + radio) * lado + (x - ox + radio);
        if (vistos[indice] !== pasada) {
          vistos[indice] = pasada;
          visitar(x, y, distancia * distancia);
        }
        if (bloquea(x, y)) break;
      }
    }
  }
}
