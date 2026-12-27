// Estado compartido de la demo y sus acciones. Los componentes no se llaman entre sí.
import { reactive, markRaw } from 'vue';
import { combinarOpciones, aGris, redimensionar, medidasParaLado } from '@greenborn/profundidad-3d';
import { detectarBordes } from '@greenborn/profundidad-3d/bordes';
import { crearPar } from '@greenborn/profundidad-3d/sintetico';
import { cargarImagen, dibujarEnLienzo } from '@greenborn/profundidad-3d/navegador';
import { crearProcesador } from '@greenborn/profundidad-3d/worker';

export const estado = reactive({
  entradas: {
    izquierda: null,      // ImagenRGBA
    derecha: null,
    nombres: { izquierda: '', derecha: '' },
    ejemplo: null,        // ParSintetico, para medir contra la verdad
    ejemploDe: null,      // { escena, variante } del ejemplo, para regenerar la verdad a otras medidas
    intercambiadas: false,
  },
  opciones: combinarOpciones(),
  resultado: null,
  procesado: null,        // { focalPx, opciones } con los que procesarPar obtuvo `resultado`
  bordes: null,           // Mascara calculada sin procesar el par
  par: 0,                 // identifica el par de fotos: cambia con cada entrada nueva
  progreso: null,         // { etapa, fraccion }
  ocupado: false,         // procesando o generando un ejemplo
  error: null,            // texto
});

const MENSAJES = {
  IMAGEN_INVALIDA: 'La imagen no es válida.',
  MEDIDAS_DISTINTAS: 'Las dos fotos deben tener las mismas medidas (misma cámara, misma orientación y sin recortar).',
  OPCION_INVALIDA: 'Hay un parámetro con un valor no admitido.',
  MEMORIA_INSUFICIENTE: 'No alcanza la memoria para este tamaño: probá con una calidad menor.',
  POCAS_COINCIDENCIAS: 'Las fotos no parecen corresponder a la misma escena: hay muy pocas coincidencias.',
  SIN_DISPARIDAD: 'No se encontró desfase entre las fotos: la segunda debe tomarse moviendo la cámara de costado.',
  CARGA_FALLIDA: 'No se pudo cargar el archivo. Tiene que ser una imagen que el navegador pueda abrir.',
  OCUPADO: 'Ya hay un par en proceso.',
  WORKER_FALLIDO: 'El proceso en segundo plano falló. Recargá la página y probá de nuevo.',
  SIN_WEBGL: 'Este navegador no puede mostrar gráficos 3D (WebGL).',
};

export function textoDeError(error) {
  const base = MENSAJES[error.codigo];
  return base === undefined ? `Error inesperado: ${error.message}` : `${base} (${error.message.replace(/^\[profundidad-3d\] /, '')})`;
}

export function informarError(error) {
  console.log('[demo]', error);
  estado.error = textoDeError(error);
}

const procesador = crearProcesador();
let control = null;       // AbortController del proceso en curso
let version = 0;          // cambia con cada entrada nueva: descarta trabajos viejos
// Por lado, para las cargas de archivos: con una sola versión, cargar los dos a la vez descartaría uno.
const versionLado = { izquierda: 0, derecha: 0 };

/** Descarta las cargas pendientes de los dos lados: sus fotos ya no corresponden. */
function descartarCargas() {
  versionLado.izquierda++;
  versionLado.derecha++;
}

const siguienteCuadro = () => new Promise(resolver => requestAnimationFrame(() => setTimeout(resolver, 0)));

export function cancelar() {
  if (control !== null) control.abort();
}

export function destruir() {
  cancelar();
  procesador.destruir();
}

/** Descarta lo calculado: las entradas cambiaron. */
function invalidar() {
  version++;
  estado.par = version;
  cancelar();
  estado.resultado = null;
  estado.bordes = null;
  estado.progreso = null;
  estado.error = null;
  estado.ocupado = false;
  estado.opciones.orden = 'auto';
  // El rango manual era el del par anterior.
  Object.assign(estado.opciones.estereo, { dispMin: null, numDisp: null });
}

function errorDeMedidas() {
  const { izquierda: i, derecha: d } = estado.entradas;
  if (i === null || d === null || (i.ancho === d.ancho && i.alto === d.alto)) return null;
  return `Las fotos tienen distinta medida (${i.ancho} × ${i.alto} y ${d.ancho} × ${d.alto}). `
    + 'Tomá las dos con la misma cámara y orientación, sin recortarlas.';
}

export function calcularBordes() {
  const imagen = estado.entradas.izquierda === null ? estado.entradas.derecha : estado.entradas.izquierda;
  if (imagen === null) return;
  try {
    const { ancho, alto } = medidasParaLado(imagen.ancho, imagen.alto, estado.opciones.ladoMaximo);
    const gris = aGris(redimensionar(imagen, ancho, alto));
    estado.bordes = markRaw(detectarBordes(gris, { ...estado.opciones.bordes }).bordes);
  } catch (error) {
    informarError(error);
  }
}

export async function cargarArchivo(lado, archivo) {
  // Se descarta el ejemplo: sus dos fotos no se mezclan con las del usuario.
  if (estado.entradas.ejemplo !== null) {
    Object.assign(estado.entradas, { izquierda: null, derecha: null, ejemplo: null, nombres: { izquierda: '', derecha: '' } });
    // La calibración era la del par sintético.
    Object.assign(estado.opciones, { focalPx: null, lineaBase: null });
  }
  invalidar();
  estado.entradas.intercambiadas = false;
  const propia = ++versionLado[lado];
  try {
    const imagen = await cargarImagen(archivo);
    if (propia !== versionLado[lado]) {
      console.log('[demo] carga descartada', archivo.name);
      return;
    }
    estado.entradas[lado] = markRaw(imagen);
    estado.entradas.nombres[lado] = archivo.name;
    calcularBordes();
    estado.error = errorDeMedidas();
  } catch (error) {
    if (propia !== versionLado[lado]) {
      console.log('[demo] error de una carga ya descartada', archivo.name, error);
      return;
    }
    estado.entradas[lado] = null;
    estado.entradas.nombres[lado] = '';
    calcularBordes();              // los de la otra foto, si quedó una
    informarError(error);
  }
}

export async function cargarEjemplo(escena, variante) {
  descartarCargas();
  invalidar();
  const propia = version;
  estado.ocupado = true;
  Object.assign(estado.entradas, { izquierda: null, derecha: null, ejemplo: null, intercambiadas: false });
  Object.assign(estado.opciones, { focalPx: null, lineaBase: null });
  try {
    await siguienteCuadro();       // que se vea el aviso antes de generar, que ocupa el hilo principal
    if (propia !== version) return;
    const par = markRaw(crearPar({ escena, variante }));
    Object.assign(estado.entradas, {
      izquierda: markRaw(par.izquierda), derecha: markRaw(par.derecha), ejemplo: par, ejemploDe: { escena, variante },
      nombres: { izquierda: `${escena} · ${variante} (izquierda)`, derecha: `${escena} · ${variante} (derecha)` },
    });
    // La calibración del par llena los controles, que el usuario puede cambiar.
    Object.assign(estado.opciones, { focalPx: par.focalPx, lineaBase: par.lineaBase });
    calcularBordes();
  } catch (error) {
    estado.ocupado = false;
    informarError(error);
    return;
  }
  await procesar();
}

export function intercambiar() {
  const e = estado.entradas;
  descartarCargas();
  invalidar();
  [e.izquierda, e.derecha] = [e.derecha, e.izquierda];
  e.nombres = { izquierda: e.nombres.derecha, derecha: e.nombres.izquierda };
  e.intercambiadas = !e.intercambiadas;
  calcularBordes();
  estado.error = errorDeMedidas();
}

export async function procesar() {
  const { izquierda, derecha } = estado.entradas;
  if (izquierda === null || derecha === null) return;
  estado.error = errorDeMedidas();
  if (estado.error !== null) return;
  cancelar();
  const propio = new AbortController();
  control = propio;
  const inicio = version;
  estado.resultado = null;
  estado.progreso = { etapa: 'registro', fraccion: 0 };
  estado.ocupado = true;
  // Copia simple: el worker no puede clonar un objeto reactivo.
  const opciones = JSON.parse(JSON.stringify(estado.opciones));
  try {
    const resultado = await procesador.procesar(izquierda, derecha, opciones, {
      senal: propio.signal,
      alProgresar: progreso => { if (inicio === version) estado.progreso = progreso; },
    });
    if (inicio === version) {
      estado.procesado = markRaw({ focalPx: resultado.calibracion.focalPx, opciones });
      estado.resultado = markRaw(resultado);
    }
  } catch (error) {
    if (error.codigo === 'CANCELADO') console.log('[demo] proceso cancelado');
    else if (inicio === version) informarError(error);
    else console.log('[demo] error de un proceso ya descartado', error);
  } finally {
    if (control === propio) {
      control = null;
      estado.ocupado = false;
      estado.progreso = null;
    }
  }
}

/** URL de datos (PNG, conserva la transparencia) de una ImagenRGBA, o null. */
export function aUrl(imagen) {
  if (imagen === null) return null;
  const lienzo = document.createElement('canvas');
  dibujarEnLienzo(imagen, lienzo);
  return lienzo.toDataURL('image/png');
}
