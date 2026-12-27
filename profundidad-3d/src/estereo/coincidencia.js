// Coincidencia SGM. Tarea T06 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';
import { validarPlano } from '../nucleo/imagen.js';
import { census, COSTO_MAXIMO } from './census.js';
import { calcularCosto } from './costo.js';
import { agregar } from './agregacion.js';
import { seleccionar, quitarRegionesEnSitio } from './seleccion.js';

/** Límite duro de los volúmenes de costo (PLAN_PROFUNDIDAD_3D.md, sección 3). */
const BYTES_MAXIMOS = 400e6;

const enteroEntre = (valor, minimo, maximo) => Number.isInteger(valor) && valor >= minimo && valor <= maximo;

function validarMedidasIguales(plano, referencia, nombre) {
  if (plano.ancho !== referencia.ancho || plano.alto !== referencia.alto) {
    throw new ErrorProfundidad('MEDIDAS_DISTINTAS',
      `${nombre} mide ${plano.ancho} x ${plano.alto} y se esperaba ${referencia.ancho} x ${referencia.alto}`, { nombre });
  }
}

function exigir(cumple, clave, descripcion) {
  if (!cumple) throw new ErrorProfundidad('OPCION_INVALIDA', `${clave} debe ser ${descripcion}`, { clave });
}

/**
 * Recibe imágenes ya rectificadas. Devuelve disparidad d = xi - xd con signo (incluye dispMin), sin rellenar.
 * dispMin y numDisp son requeridos; los valores por defecto de la firma aplican al resto.
 * @param {import('../nucleo/mapas.js').ImagenGris} gi
 * @param {import('../nucleo/mapas.js').ImagenGris} gd
 * @param {Function|null} [alProgresar] ({ fraccion }) de 0 a 1, como máximo una llamada por dirección
 * @returns {import('../nucleo/mapas.js').Mapa}
 * @throws MEMORIA_INSUFICIENTE antes de reservar
 */
export function calcularDisparidad(gi, gd, { dispMin, numDisp, validaI = null, validaD = null, tolCensus = 4, P1 = 16, P2 = 200, P2min = 60, direcciones = 8, toleranciaLR = 1, minRegion = 100 } = {}, alProgresar = null) {
  validarPlano(gi, 'imagen izquierda', [Uint8Array]);
  validarPlano(gd, 'imagen derecha', [Uint8Array]);
  validarMedidasIguales(gd, gi, 'imagen derecha');
  if (validaI !== null) { validarPlano(validaI, 'validaI', [Uint8Array]); validarMedidasIguales(validaI, gi, 'validaI'); }
  if (validaD !== null) { validarPlano(validaD, 'validaD', [Uint8Array]); validarMedidasIguales(validaD, gi, 'validaD'); }
  exigir(enteroEntre(dispMin, -100000, 100000), 'dispMin', 'un entero entre -100000 y 100000');
  exigir(enteroEntre(numDisp, 1, 100000), 'numDisp', 'un entero entre 1 y 100000');
  exigir(enteroEntre(tolCensus, 0, 255), 'tolCensus', 'un entero entre 0 y 255');
  exigir(enteroEntre(P1, 0, 65535), 'P1', 'un entero entre 0 y 65535');
  exigir(enteroEntre(P2, P1, 65535), 'P2', 'un entero entre P1 y 65535');
  exigir(enteroEntre(P2min, 0, 65535), 'P2min', 'un entero entre 0 y 65535');
  exigir(direcciones === 4 || direcciones === 8, 'direcciones', '4 u 8');
  // S se guarda en 16 bits (anexo A.2).
  exigir(direcciones * (COSTO_MAXIMO + Math.max(P2, P2min)) < 65536, 'P2', 'menor: con ese P2 o P2min el costo agregado desborda 16 bits');
  exigir(Number.isFinite(toleranciaLR) && toleranciaLR >= 0, 'toleranciaLR', 'un número mayor o igual que 0');
  exigir(enteroEntre(minRegion, 0, Number.MAX_SAFE_INTEGER), 'minRegion', 'un entero mayor o igual que 0');

  const W = gi.ancho, H = gi.alto;
  const bytes = bytesDeVolumen(W, H, numDisp);
  if (bytes > BYTES_MAXIMOS) {
    const ladoMaximo = sugerirLado(W, H, numDisp);
    throw new ErrorProfundidad('MEMORIA_INSUFICIENTE',
      `el volumen de costo necesita ${Math.ceil(bytes / 1e6)} MB y el límite es ${BYTES_MAXIMOS / 1e6} MB; probar con ladoMaximo ${ladoMaximo}`,
      { bytes, limite: BYTES_MAXIMOS, ladoMaximo });
  }

  const C = calcularCosto(census(gi, tolCensus), census(gd, tolCensus), W, H, dispMin, numDisp, validaI, validaD);
  const informar = alProgresar === null ? null : hechas => alProgresar({ fraccion: hechas / direcciones });
  const S = agregar(C, gi.datos, W, H, numDisp, { P1, P2, P2min, direcciones }, informar);
  const datos = seleccionar(S, W, H, numDisp, dispMin, toleranciaLR, validaI, validaD);
  quitarRegionesEnSitio(datos, W, H, minRegion);
  return { ancho: W, alto: H, datos };
}

// Aquí no se sabe si el rango es manual (numDisp fijo) o automático (crece con el ancho). La raíz cuadrada supone
// numDisp fijo y por eso alcanza en los dos casos.
function sugerirLado(W, H, numDisp) {
  const largo = Math.max(W, H), corto = Math.min(W, H);
  let lado = Math.floor(largo * Math.sqrt(BYTES_MAXIMOS / bytesDeVolumen(W, H, numDisp)));
  // El lado corto se redondea al reducir, desde la foto original: se deja 1 px de holgura.
  while (lado > 1 && bytesDeVolumen(lado, Math.ceil(lado * corto / largo) + 1, numDisp) > BYTES_MAXIMOS) lado--;
  return lado;
}

/**
 * @returns {number} 3 * ancho * alto * numDisp
 */
export function bytesDeVolumen(ancho, alto, numDisp) {
  return 3 * ancho * alto * numDisp;
}
