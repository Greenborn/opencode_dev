import { ErrorMapaTiles } from '../nucleo/errores.js';

// Copias de las claves, paralelas a `indices` y a `auxiliar`: recorrerlas seguidas evita saltar por `claves`.
// Se reservan en el primer uso y solo vuelven a crecer si `n` supera lo ya reservado.
let clavesIndices = null;
let clavesAuxiliar = null;
let reservado = 0;

function reservar(n) {
  let tamano = 1024;
  while (tamano < n) tamano *= 2;
  clavesIndices = new Float32Array(tamano);
  clavesAuxiliar = new Float32Array(tamano);
  reservado = tamano;
}

/**
 * Mezcla ascendente y estable de `indices[0..n)`, con sus claves ya copiadas en `clavesIndices`.
 * El resultado queda siempre en `indices`.
 * @returns {number} elementos escritos
 */
function mezclar(indices, n, auxiliar) {
  let origen = indices, destino = auxiliar;
  let clavesOrigen = clavesIndices, clavesDestino = clavesAuxiliar;
  let escritos = 0;
  for (let ancho = 1; ancho < n; ancho *= 2) {
    for (let inicio = 0; inicio < n; inicio += ancho * 2) {
      const medio = Math.min(inicio + ancho, n), fin = Math.min(medio + ancho, n);
      let a = inicio, b = medio;
      for (let d = inicio; d < fin; d++) {
        // Con claves iguales gana el tramo izquierdo: estabilidad.
        if (a < medio && (b >= fin || clavesOrigen[a] <= clavesOrigen[b])) {
          destino[d] = origen[a];
          clavesDestino[d] = clavesOrigen[a];
          a++;
        } else {
          destino[d] = origen[b];
          clavesDestino[d] = clavesOrigen[b];
          b++;
        }
      }
    }
    escritos += n;
    const o = origen; origen = destino; destino = o;
    const c = clavesOrigen; clavesOrigen = clavesDestino; clavesDestino = c;
  }
  if (origen !== indices) {
    for (let i = 0; i < n; i++) indices[i] = origen[i];
    escritos += n;
  }
  return escritos;
}

/**
 * Ordena `indices[0..n)` de menor a mayor `claves[indice]`, de forma estable: con claves iguales se conserva el orden
 * de entrada. Usa inserción directa, casi lineal si el cuadro anterior dejó `indices` casi ordenado, y pasa a mezcla
 * ascendente si los movimientos superan `8 * n`. No asigna memoria (salvo al crecer `n` por encima de lo ya visto).
 * Las claves se comparan con precisión Float32. Una clave `NaN` se trata como `Infinity` (queda al final).
 * @param {Uint16Array} indices índices a ordenar; se modifica en el lugar
 * @param {Float32Array} claves claves indexadas por índice
 * @param {number} n cantidad de índices a ordenar
 * @param {Uint16Array} auxiliar espacio de trabajo, de al menos `n` elementos
 * @returns {number} movimientos
 */
export function ordenarPorClave(indices, claves, n, auxiliar) {
  if (auxiliar.length < n) {
    throw new ErrorMapaTiles('ARGUMENTO_INVALIDO', `ordenarPorClave: "auxiliar" necesita al menos ${n} elementos`);
  }
  if (n > reservado) reservar(n);
  const copia = clavesIndices;
  for (let i = 0; i < n; i++) {
    const clave = claves[indices[i]];
    copia[i] = clave;
    // NaN no es comparable y dejaría sin ordenar a sus vecinos. Sin ternario: mezclar `clave` con la constante
    // en una sola expresión hace que V8 reserve un número en el heap por elemento.
    if (clave !== clave) copia[i] = Infinity;
  }
  const tope = n * 8;
  let movimientos = 0;
  for (let i = 1; i < n; i++) {
    const clave = copia[i];
    if (copia[i - 1] <= clave) continue;
    const indice = indices[i];
    let j = i;
    do {
      copia[j] = copia[j - 1];
      indices[j] = indices[j - 1];
      j--;
    } while (j > 0 && copia[j - 1] > clave);
    copia[j] = clave;
    indices[j] = indice;
    movimientos += i - j;
    // Se corta entre dos inserciones: lo hecho hasta acá es una permutación que respeta la estabilidad.
    if (movimientos > tope) return movimientos + mezclar(indices, n, auxiliar);
  }
  return movimientos;
}
