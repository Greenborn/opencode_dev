// Validación de CUIT argentino. En el consumidor, el backend sigue siendo la fuente de verdad.
const PREFIJOS_VALIDOS = ['20', '23', '24', '27', '30', '33', '34']
const SERIE = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]

export function soloDigitos(str) {
  return String(str ?? '').replace(/\D/g, '')
}

// Aplica la máscara XX-XXXXXXXX-X sobre hasta 11 dígitos.
export function formatearCuit(str) {
  const d = soloDigitos(str).slice(0, 11)
  if (d.length <= 2) return d
  if (d.length <= 10) return `${d.slice(0, 2)}-${d.slice(2)}`
  return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`
}

// Devuelve los 11 dígitos, o '' si está vacío. No valida.
export function normalizarCuit(str) {
  return soloDigitos(str)
}

// Devuelve null si el CUIT es válido o vacío (opcional); si no, el mensaje de error.
export function validarCuit(str) {
  const d = normalizarCuit(str)
  if (d === '') return null
  if (d.length !== 11) return 'El CUIT debe tener 11 dígitos'
  if (!PREFIJOS_VALIDOS.includes(d.slice(0, 2))) return 'El prefijo del CUIT no es válido'
  const suma = SERIE.reduce((acc, peso, i) => acc + peso * Number(d[i]), 0)
  let dv = 11 - (suma % 11)
  if (dv === 11) dv = 0
  if (dv === 10) return 'El CUIT no es válido'
  if (dv !== Number(d[10])) return 'El dígito verificador no coincide'
  return null
}
