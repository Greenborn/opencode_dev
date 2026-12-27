// Relleno de huecos y mediana guiada. Tarea T07 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';
import { validarPlano } from '../nucleo/imagen.js';

function validarMedidasIguales(a, b, nombre) {
  if (a.ancho !== b.ancho || a.alto !== b.alto) {
    throw new ErrorProfundidad('MEDIDAS_DISTINTAS', `${nombre} mide ${b.ancho} x ${b.alto} y la disparidad ${a.ancho} x ${a.alto}`, { nombre });
  }
}

/**
 * Rellena por fila los huecos (NaN) que tienen los dos extremos válidos con la menor disparidad de ambos (lo oculto
 * es fondo). Los huecos que tocan el borde de la imagen quedan en NaN. Con `bordes`, si el hueco contiene
 * exactamente un borde (píxeles contiguos de la fila cuentan como uno) y los extremos difieren más de 1 px, cada
 * lado toma el valor de su extremo; los píxeles del borde toman el menor.
 * @param {import('../nucleo/mapas.js').Mapa} disparidad
 * @param {{bordes?:import('../nucleo/mapas.js').Mascara|null}} [opciones]
 * @returns {import('../nucleo/mapas.js').Mapa} nuevo
 * @throws {ErrorProfundidad} IMAGEN_INVALIDA o MEDIDAS_DISTINTAS
 */
export function rellenarHuecos(disparidad, { bordes = null } = {}) {
  validarPlano(disparidad, 'disparidad', [Float32Array]);
  if (bordes !== null) {
    validarPlano(bordes, 'bordes', [Uint8Array]);
    validarMedidasIguales(disparidad, bordes, 'bordes');
  }
  const { ancho, alto, datos } = disparidad;
  const salida = new Float32Array(datos);
  const marcas = bordes === null ? null : bordes.datos;
  for (let y = 0; y < alto; y++) {
    const fila = y * ancho;
    let ultimo = -1; // última columna válida de la fila
    for (let x = 0; x < ancho; x++) {
      const valor = datos[fila + x];
      if (valor !== valor) continue;
      if (ultimo >= 0 && x - ultimo > 1) {
        const izquierdo = datos[fila + ultimo], menor = izquierdo < valor ? izquierdo : valor;
        let grupos = 0, desde = 0, hasta = 0;
        if (marcas !== null && Math.abs(izquierdo - valor) > 1) {
          for (let k = ultimo + 1; k < x; k++) {
            if (marcas[fila + k] === 0) continue;
            if (grupos === 0 || k > hasta + 1) { grupos++; desde = k; }
            hasta = k;
          }
        }
        for (let k = ultimo + 1; k < x; k++) {
          let relleno = menor;
          if (grupos === 1) {
            if (k < desde) relleno = izquierdo;
            else if (k > hasta) relleno = valor;
          }
          salida[fila + k] = relleno;
        }
      }
      ultimo = x;
    }
  }
  return { ancho, alto, datos: salida };
}

// Mediana ponderada por selección rápida con partición en tres. Reordena `valores` y `pesos`.
function medianaPonderada(valores, pesos, cantidad, total) {
  let bajo = 0, alto = cantidad - 1, objetivo = total / 2, pivote = valores[0];
  while (bajo <= alto) {
    pivote = valores[(bajo + alto) >> 1];
    let menor = bajo, i = bajo, mayor = alto, pesoMenores = 0, pesoIguales = 0;
    while (i <= mayor) {
      const v = valores[i], w = pesos[i];
      if (v < pivote) {
        pesoMenores += w;
        valores[i] = valores[menor]; pesos[i] = pesos[menor];
        valores[menor] = v; pesos[menor] = w;
        menor++; i++;
      } else if (v > pivote) {
        valores[i] = valores[mayor]; pesos[i] = pesos[mayor];
        valores[mayor] = v; pesos[mayor] = w;
        mayor--;
      } else {
        pesoIguales += w;
        i++;
      }
    }
    if (objetivo <= pesoMenores) alto = menor - 1;
    else if (objetivo <= pesoMenores + pesoIguales) return pivote;
    else {
      objetivo -= pesoMenores + pesoIguales;
      bajo = mayor + 1;
    }
  }
  return pivote; // solo por redondeo de las sumas de pesos
}

/**
 * Mediana ponderada en una ventana de `2·radio + 1`, con peso `exp(-|Δgris| / sigmaColor)`. Solo cambia píxeles
 * válidos cuya ventana varía 1 px o más; no convierte inválidos en válidos ni al revés.
 * @param {import('../nucleo/mapas.js').Mapa} disparidad
 * @param {import('../nucleo/mapas.js').ImagenGris} gris
 * @param {{radio?:number, sigmaColor?:number}} [opciones] radio: entero de 1 a 20
 * @returns {import('../nucleo/mapas.js').Mapa} nuevo
 * @throws {ErrorProfundidad} IMAGEN_INVALIDA, MEDIDAS_DISTINTAS u OPCION_INVALIDA
 */
export function medianaGuiada(disparidad, gris, { radio = 3, sigmaColor = 12 } = {}) {
  validarPlano(disparidad, 'disparidad', [Float32Array]);
  validarPlano(gris, 'gris', [Uint8Array]);
  validarMedidasIguales(disparidad, gris, 'gris');
  if (!Number.isInteger(radio) || radio < 1 || radio > 20) {
    throw new ErrorProfundidad('OPCION_INVALIDA', 'radio debe ser un entero entre 1 y 20', { clave: 'radio' });
  }
  if (!Number.isFinite(sigmaColor) || sigmaColor <= 0) {
    throw new ErrorProfundidad('OPCION_INVALIDA', 'sigmaColor debe ser un número mayor que 0', { clave: 'sigmaColor' });
  }
  const { ancho, alto, datos } = disparidad;
  const luz = gris.datos;
  const salida = new Float32Array(datos);
  const tabla = new Float64Array(256);
  for (let k = 0; k < 256; k++) tabla[k] = Math.exp(-k / sigmaColor);
  const lado = 2 * radio + 1;
  const valores = new Float32Array(lado * lado), pesos = new Float64Array(lado * lado);
  for (let y = 0; y < alto; y++) {
    const y0 = y - radio < 0 ? 0 : y - radio, y1 = y + radio >= alto ? alto - 1 : y + radio;
    for (let x = 0; x < ancho; x++) {
      const i = y * ancho + x, centro = datos[i];
      if (centro !== centro) continue;
      const x0 = x - radio < 0 ? 0 : x - radio, x1 = x + radio >= ancho ? ancho - 1 : x + radio;
      let minimo = centro, maximo = centro;
      for (let yy = y0; yy <= y1; yy++) {
        for (let j = yy * ancho + x0, fin = yy * ancho + x1; j <= fin; j++) {
          const v = datos[j];
          if (v < minimo) minimo = v; // NaN no cumple ninguna de las dos
          if (v > maximo) maximo = v;
        }
      }
      if (maximo - minimo < 1) continue;
      const nivel = luz[i];
      let n = 0, total = 0;
      for (let yy = y0; yy <= y1; yy++) {
        for (let j = yy * ancho + x0, fin = yy * ancho + x1; j <= fin; j++) {
          const v = datos[j];
          if (v !== v) continue;
          const delta = luz[j] - nivel, w = tabla[delta < 0 ? -delta : delta];
          valores[n] = v;
          pesos[n] = w;
          total += w;
          n++;
        }
      }
      salida[i] = medianaPonderada(valores, pesos, n, total);
    }
  }
  return { ancho, alto, datos: salida };
}
