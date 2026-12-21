// Tema de colores del lienzo: conversión pura camelCase -> variable CSS --gb-ne-*.
// No depende de Vue ni del DOM.

export const CLAVES_TEMA = [
  'fondo', 'cuadricula', 'nodoFondo', 'nodoBorde', 'seleccion', 'puerto',
  'puertoOk', 'puertoError', 'conexion', 'conexionSeleccionada', 'texto', 'marquesina',
]

export const temaClaro = Object.freeze({
  fondo: '#f5f6f8',
  cuadricula: '#d9dce1',
  nodoFondo: '#ffffff',
  nodoBorde: '#8a93a2',
  seleccion: '#2f80ed',
  puerto: '#4b5563',
  puertoOk: '#16a34a',
  puertoError: '#dc2626',
  conexion: '#6b7280',
  conexionSeleccionada: '#2f80ed',
  texto: '#1f2937',
  marquesina: '#2f80ed',
})

export const temaOscuro = Object.freeze({
  fondo: '#1b1d22',
  cuadricula: '#343840',
  nodoFondo: '#262a31',
  nodoBorde: '#5b6370',
  seleccion: '#5aa2ff',
  puerto: '#9ca3af',
  puertoOk: '#4ade80',
  puertoError: '#f87171',
  conexion: '#8b93a1',
  conexionSeleccionada: '#5aa2ff',
  texto: '#e5e7eb',
  marquesina: '#5aa2ff',
})

// Convierte 'nodoFondo' en '--gb-ne-nodo-fondo'.
export function claveAVariable(clave) {
  return `--gb-ne-${clave.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`
}

// Convierte { nodoFondo: '#fff' } en { '--gb-ne-nodo-fondo': '#fff' }.
// Lanza Error si tema no es un objeto plano; las claves desconocidas se ignoran con console.error.
export function temaAVariables(tema) {
  if (tema === null || typeof tema !== 'object' || Array.isArray(tema)
    || (Object.getPrototypeOf(tema) !== Object.prototype && Object.getPrototypeOf(tema) !== null)) {
    const mensaje = 'GrafoLienzo: tema debe ser un objeto plano { clave: valor }'
    console.error(mensaje, tema)
    throw new Error(mensaje)
  }
  const variables = {}
  for (const [clave, valor] of Object.entries(tema)) {
    if (!CLAVES_TEMA.includes(clave)) {
      console.error(`GrafoLienzo: clave de tema desconocida "${clave}" (ignorada). Válidas: ${CLAVES_TEMA.join(', ')}`)
      continue
    }
    variables[claveAVariable(clave)] = valor
  }
  return variables
}
