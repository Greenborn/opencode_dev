/**
 * Muestras recientes en un anillo, para tiempos de cuadro. `registrar` no asigna memoria.
 * @param {{muestras?:number}} [opciones]
 */
export function crearMedidor({ muestras = 240 } = {}) {
  if (!Number.isInteger(muestras) || muestras < 1) throw new RangeError('crearMedidor: "muestras" tiene que ser un entero mayor que 0');
  const anillo = new Float32Array(muestras);
  const orden = new Float32Array(muestras);
  let n = 0, i = 0, listo = false;

  // Las posiciones sin usar quedan en infinito, al final: así no hace falta crear una vista por consulta.
  function ordenar() {
    if (listo) return;
    orden.set(anillo);
    if (n < muestras) orden.fill(Infinity, n);
    orden.sort();
    listo = true;
  }
  return {
    get cantidad() { return n; },
    registrar(valor) {
      anillo[i] = valor;
      i = i + 1 === muestras ? 0 : i + 1;
      if (n < muestras) n++;
      listo = false;
    },
    /** p de 0 a 1. Ordena: llamarlo pocas veces por segundo, no en cada cuadro. */
    percentil(p) {
      if (n === 0) return 0;
      ordenar();
      return orden[Math.min(n - 1, Math.floor(p * n))];
    },
    media() {
      let suma = 0;
      for (let k = 0; k < n; k++) suma += anillo[k];
      return n === 0 ? 0 : suma / n;
    },
    vaciar() { n = 0; i = 0; listo = false; },
  };
}
