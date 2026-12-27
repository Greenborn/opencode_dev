// Flujo completo (PLAN_PROFUNDIDAD_3D.md, 2.2, 5.8 y 5.9). Tarea T14.
import { ErrorProfundidad } from './nucleo/errores.js';
import { combinarOpciones } from './nucleo/opciones.js';
import { crearMascara } from './nucleo/mapas.js';
import { validarPlano, aGris, redimensionar, medidasParaLado, transponer } from './nucleo/imagen.js';
import { detectarBordes } from './bordes/index.js';
import {
  emparejar, analizarDesplazamiento, estimarRectificacion, rectificacionIdentidad, rectificar, rangoDisparidad,
  aplicarHomografia, escalarHomografia,
} from './registro/index.js';
import { calcularDisparidad, rellenarHuecos, medianaGuiada } from './estereo/index.js';
import { aProfundidad, crearMalla } from './malla/index.js';

const ERROR_P90_POBRE = 2;       // px
const DESFASE_MINIMO = 4;        // px
const COBERTURA_MINIMA = 0.6;
const DENSIDAD_MINIMA = 0.01;

// Avance acumulado al terminar cada etapa, aproximadamente proporcional a su duración.
const AVANCE = { registro: 0.12, rectificacion: 0.17, bordes: 0.2, estereo: 0.8, refinado: 0.92, malla: 1 };

// ¿Va `b` antes que `a`? Orden fijo por contenido, para que el emparejado no dependa del orden de las fotos.
function vaAntes(b, a) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] < a[i];
  return false;
}

/** Pares nuevos con las columnas reordenadas: [2, 3, 0, 1] intercambia las fotos y [1, 0, 3, 2] las transpone. */
function reordenar(pares, c0, c1, c2, c3) {
  const salida = new Float64Array(pares.length);
  for (let i = 0; i < pares.length; i += 4) {
    salida[i] = pares[i + c0];
    salida[i + 1] = pares[i + c1];
    salida[i + 2] = pares[i + c2];
    salida[i + 3] = pares[i + c3];
  }
  return salida;
}

function emparejarFotos(gi, gd, opciones) {
  const { puntosMaximos, distanciaMaxima, razon } = opciones;
  const parametros = { puntosMaximos, distanciaMaxima, razon };
  if (!vaAntes(gd.datos, gi.datos)) return emparejar(gi, gd, parametros);
  return reordenar(emparejar(gd, gi, parametros), 2, 3, 0, 1);
}

// Disparidades rectificadas de los pares, ordenadas.
function disparidadesDe(pares, rectificacion) {
  const n = pares.length / 4, d = new Float64Array(n), s = new Float64Array(2);
  for (let i = 0; i < n; i++) {
    aplicarHomografia(rectificacion.HI, pares[4 * i], pares[4 * i + 1], s);
    const xi = s[0];
    aplicarHomografia(rectificacion.HD, pares[4 * i + 2], pares[4 * i + 3], s);
    d[i] = xi - s[0];
  }
  return d.sort();
}

const percentil = (ordenados, p) => ordenados[Math.round(p * (ordenados.length - 1))];

/**
 * Eje y orden del par, decididos sobre la rectificación: los signos y las medianas sin rectificar engañan cuando
 * hay giro (un cabeceo de 2° desplaza más en vertical que la propia línea base en horizontal). Se ajusta cada eje
 * posible y gana el que alinea (menos de 1 px) más pares.
 * @returns {{vertical:boolean, disparidades:Float64Array}} disparidades ordenadas de los inliers del eje elegido
 */
function elegirEje(pares, ejePedido, ancho, alto, ajuste) {
  // Primero el eje que sugieren las medianas: es el que gana los empates y el que informa el error.
  const sugerido = analizarDesplazamiento(pares).eje === 'vertical';
  const candidatos = ejePedido === 'auto' ? [sugerido, !sugerido] : [ejePedido === 'vertical'];
  let mejor = null, fallo = null;
  for (const vertical of candidatos) {
    const propios = vertical ? reordenar(pares, 1, 0, 3, 2) : pares;
    let rect;
    try {
      rect = estimarRectificacion(propios, { ...ajuste, ancho: vertical ? alto : ancho, alto: vertical ? ancho : alto });
    } catch (error) {
      if (error.codigo !== 'POCAS_COINCIDENCIAS') throw error;
      // Esperado en el eje equivocado; si fallan todos se relanza el primero.
      console.log(`[profundidad-3d] sin ajuste con eje ${vertical ? 'vertical' : 'horizontal'}: ${error.message}`);
      if (fallo === null) fallo = error;
      continue;
    }
    const apoyo = contarAlineados(propios, rect);
    if (mejor === null || apoyo > mejor.apoyo) mejor = { vertical, apoyo, rect };
  }
  if (mejor === null) throw fallo;
  return { vertical: mejor.vertical, disparidades: disparidadesDe(mejor.rect.inliers, mejor.rect) };
}

function contarAlineados(pares, rectificacion) {
  const s = new Float64Array(2);
  let n = 0;
  for (let i = 0; i < pares.length; i += 4) {
    aplicarHomografia(rectificacion.HI, pares[i], pares[i + 1], s);
    const yi = s[1];
    aplicarHomografia(rectificacion.HD, pares[i + 2], pares[i + 3], s);
    if (Math.abs(yi - s[1]) < 1) n++;
  }
  return n;
}

// Quita los bordes que tocan (en sus 8 vecinos o en sí mismos) una zona sin foto: son el contorno de la rectificación.
function quitarContornoEnSitio(bordes, valida) {
  const { ancho, alto, datos } = bordes;
  const v = valida.datos;
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const i = y * ancho + x;
      if (datos[i] === 0) continue;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(alto - 1, y + 1); yy++) {
        for (let xx = Math.max(0, x - 1); xx <= Math.min(ancho - 1, x + 1); xx++) {
          if (v[yy * ancho + xx] === 0) datos[i] = 0;
        }
      }
    }
  }
}

function contarFinitos(datos) {
  let n = 0;
  for (let i = 0; i < datos.length; i++) if (datos[i] === datos[i]) n++;
  return n;
}

/**
 * Síncrona.
 * @param {import('./nucleo/mapas.js').ImagenRGBA} izquierda
 * @param {import('./nucleo/mapas.js').ImagenRGBA} derecha
 * @param {Object} [opciones] parcial, ver OPCIONES. Con `rectificar: false` no se detectan eje ni orden:
 *   'auto' equivale a 'horizontal' y 'directo'
 * @param {((progreso:{etapa:string, fraccion:number})=>void)|null} [alProgresar] etapa es una clave de `tiempos`
 * @returns {{referencia, secundaria, valida, textura, bordes, disparidad, disparidadRellena, profundidad, malla,
 *   calibracion:{focalPx, cx, cy, lineaBase, metrica, focalAsumida},
 *   registro:{eje, invertido, coincidencias, inliers, errorP50, errorP90, HI, HD}|null,
 *   rango:{dispMin, numDisp}, avisos:Array<{codigo, detalle}>,
 *   tiempos:{registro, rectificacion, bordes, estereo, refinado, malla, total}}} Resultado
 * @throws {ErrorProfundidad} IMAGEN_INVALIDA, MEDIDAS_DISTINTAS, OPCION_INVALIDA, MEMORIA_INSUFICIENTE,
 *   POCAS_COINCIDENCIAS o SIN_DISPARIDAD
 */
export function procesarPar(izquierda, derecha, opciones = {}, alProgresar = null) {
  validarPlano(izquierda, 'izquierda', [Uint8ClampedArray], 4);
  validarPlano(derecha, 'derecha', [Uint8ClampedArray], 4);
  if (izquierda.ancho !== derecha.ancho || izquierda.alto !== derecha.alto) {
    throw new ErrorProfundidad('MEDIDAS_DISTINTAS',
      `las fotos miden ${izquierda.ancho} x ${izquierda.alto} y ${derecha.ancho} x ${derecha.alto}`,
      { izquierda: { ancho: izquierda.ancho, alto: izquierda.alto }, derecha: { ancho: derecha.ancho, alto: derecha.alto } });
  }
  const o = combinarOpciones(opciones);

  const tiempos = { registro: 0, rectificacion: 0, bordes: 0, estereo: 0, refinado: 0, malla: 0, total: 0 };
  const inicio = performance.now();
  let marca = inicio;
  const informar = (etapa, fraccion) => { if (alProgresar !== null) alProgresar({ etapa, fraccion }); };
  const terminar = etapa => {
    const ahora = performance.now();
    tiempos[etapa] = ahora - marca;
    marca = ahora;
    informar(etapa, AVANCE[etapa]);
  };
  const avisos = [];
  const avisar = (codigo, detalle = null) => avisos.push({ codigo, detalle });

  // Registro: reducir, emparejar, eje y orden.
  const medidas = medidasParaLado(izquierda.ancho, izquierda.alto, o.ladoMaximo);
  let fotoI = izquierda, fotoD = derecha;
  let trabajoI = redimensionar(izquierda, medidas.ancho, medidas.alto);
  let trabajoD = redimensionar(derecha, medidas.ancho, medidas.alto);
  const focalAsumida = o.focalPx === null;
  // null: no se conoce; la rectificación la estima.
  const focalDada = focalAsumida ? null : o.focalPx * (medidas.ancho / izquierda.ancho);

  const { umbral, iteraciones, semilla, regularizacion } = o.registro;
  const ajuste = { focalPx: focalDada, umbral, iteraciones, semilla, regularizacion };
  let pares = null, vertical = o.eje === 'vertical', invertido = o.orden === 'invertido';
  if (o.rectificar) {
    pares = emparejarFotos(aGris(trabajoI), aGris(trabajoD), o.registro);
    const elegido = elegirEje(pares, o.eje, medidas.ancho, medidas.alto, ajuste);
    vertical = elegido.vertical;
    if (o.orden === 'auto') invertido = percentil(elegido.disparidades, 0.5) < 0;
  }
  const eje = vertical ? 'vertical' : 'horizontal';
  if (vertical) {
    trabajoI = transponer(trabajoI);
    trabajoD = transponer(trabajoD);
    if (pares !== null) pares = reordenar(pares, 1, 0, 3, 2);
  }
  if (invertido) {
    [trabajoI, trabajoD] = [trabajoD, trabajoI];
    [fotoI, fotoD] = [fotoD, fotoI];
    if (pares !== null) pares = reordenar(pares, 2, 3, 0, 1);
  }
  terminar('registro');

  // Rectificación.
  const { ancho, alto } = trabajoI;
  let rect, referencia = trabajoI, secundaria = trabajoD, valida, validaD = null;
  if (o.rectificar) {
    rect = estimarRectificacion(pares, { ...ajuste, ancho, alto });
    const disparidades = disparidadesDe(rect.inliers, rect);
    const p10 = percentil(disparidades, 0.1), p90 = percentil(disparidades, 0.9);
    if (o.orden === 'auto' && p10 < 0 && p90 > 0) avisar('ORDEN_AMBIGUO', { p10, p90 });
    if (rect.errorP90 > ERROR_P90_POBRE) avisar('RECTIFICACION_POBRE', { errorP90: rect.errorP90 });
    const desfase = percentil(disparidades, 0.99) - percentil(disparidades, 0.01);
    if (desfase < DESFASE_MINIMO) avisar('POCO_DESFASE', { desfase });
    const rectificadaI = rectificar(referencia, rect.HI, ancho, alto);
    const rectificadaD = rectificar(secundaria, rect.HD, ancho, alto);
    referencia = rectificadaI.imagen;
    valida = rectificadaI.valida;
    secundaria = rectificadaD.imagen;
    validaD = rectificadaD.valida;
  } else {
    // Sin rectificar no hay con qué estimarla: se asume el lado mayor.
    rect = rectificacionIdentidad({ ancho, alto, focalPx: focalAsumida ? Math.max(ancho, alto) : focalDada });
    valida = crearMascara(ancho, alto);
    valida.datos.fill(1);
  }
  const { focalPx } = rect;
  if (focalAsumida) avisar('FOCAL_ASUMIDA', { focalPx });
  let rango;
  if (o.estereo.dispMin !== null) rango = { dispMin: o.estereo.dispMin, numDisp: o.estereo.numDisp };
  else if (o.rectificar) rango = rangoDisparidad(rect.inliers, rect);
  // Sin rectificar no hay emparejados: 20 % del ancho.
  else rango = { dispMin: 0, numDisp: Math.max(1, Math.round(0.2 * ancho / 16)) * 16 };
  terminar('rectificacion');

  // Bordes.
  const gris = aGris(referencia), grisD = aGris(secundaria);
  const { bordes } = detectarBordes(gris, o.bordes);
  if (o.rectificar) quitarContornoEnSitio(bordes, valida);
  terminar('bordes');

  // Estéreo.
  const { tolCensus, P1, P2, P2min, direcciones, toleranciaLR, minRegion } = o.estereo;
  const disparidad = calcularDisparidad(gris, grisD, {
    ...rango, validaI: o.rectificar ? valida : null, validaD, tolCensus, P1, P2, P2min, direcciones, toleranciaLR, minRegion,
  }, alProgresar === null ? null : ({ fraccion }) => informar('estereo', AVANCE.bordes + (AVANCE.estereo - AVANCE.bordes) * fraccion));
  const validos = contarFinitos(disparidad.datos);
  if (validos < DENSIDAD_MINIMA * ancho * alto) {
    throw new ErrorProfundidad('SIN_DISPARIDAD', 'no se encontró disparidad entre las fotos (menos del 1 % de los píxeles)',
      { validos, pixeles: ancho * alto });
  }
  let cubiertos = 0;
  for (let i = 0; i < valida.datos.length; i++) cubiertos += valida.datos[i];
  if (validos < COBERTURA_MINIMA * cubiertos) avisar('COBERTURA_BAJA', { cobertura: validos / cubiertos });
  terminar('estereo');

  // Refinado.
  let disparidadRellena = o.refinado.rellenar ? rellenarHuecos(disparidad)
    : { ancho, alto, datos: new Float32Array(disparidad.datos) };
  if (o.refinado.mediana) {
    const { radio, sigmaColor } = o.refinado;
    disparidadRellena = medianaGuiada(disparidadRellena, gris, { radio, sigmaColor });
  }
  terminar('refinado');

  // Textura (de la foto original), vuelta a la orientación original, profundidad y malla.
  const medidasTextura = medidasParaLado(fotoI.ancho, fotoI.alto, o.ladoTextura);
  let textura = redimensionar(fotoI, medidasTextura.ancho, medidasTextura.alto);
  if (o.rectificar) {
    if (vertical) textura = transponer(textura);
    textura = rectificar(textura, escalarHomografia(rect.HI, textura.ancho / ancho), textura.ancho, textura.alto).imagen;
    if (vertical) textura = transponer(textura);
  }
  const orientar = x => (vertical ? transponer(x) : x);
  const salida = {
    referencia: orientar(referencia),
    secundaria: orientar(secundaria),
    valida: orientar(valida),
    textura,
    bordes: orientar(bordes),
    disparidad: orientar(disparidad),
    disparidadRellena: orientar(disparidadRellena),
  };
  const cx = vertical ? rect.cy : rect.cx, cy = vertical ? rect.cx : rect.cy;
  const { profundidad, metrica } = aProfundidad(salida.disparidadRellena,
    { focalPx: focalAsumida ? null : focalPx, lineaBase: o.lineaBase, relacion: o.profundidad.relacion });
  // En modo métrico d <= 0 no tiene profundidad: con el orden forzado al revés no queda ninguna y la malla sale vacía.
  if (contarFinitos(profundidad.datos) === 0) avisar('PROFUNDIDAD_VACIA', { metrica, pixeles: ancho * alto });
  const malla = crearMalla({
    profundidad, disparidad: salida.disparidadRellena, imagen: salida.referencia, focalPx, cx, cy, bordes: salida.bordes,
  }, o.malla);
  terminar('malla');
  tiempos.total = performance.now() - inicio;

  return {
    ...salida,
    profundidad,
    malla,
    calibracion: { focalPx, cx, cy, lineaBase: o.lineaBase, metrica, focalAsumida },
    registro: o.rectificar ? {
      eje, invertido, coincidencias: pares.length / 4, inliers: rect.inliers.length / 4,
      errorP50: rect.errorP50, errorP90: rect.errorP90, HI: rect.HI, HD: rect.HD,
    } : null,
    rango,
    avisos,
    tiempos,
  };
}
