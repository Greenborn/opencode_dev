/** Utilidades de las vistas de gestión del panel. */
import { formatearFecha, formatearPrecio } from '../../../core/formato.js'

export const fecha = (iso, region) => (iso === null || iso === undefined || iso === '' ? '—' : formatearFecha(iso, region))
export const precio = (cent, region) => (Number.isSafeInteger(cent) ? formatearPrecio(cent, region) : '—')
export const unir = (partes, separador = ' ') => partes.filter((p) => p !== null && p !== undefined && p !== '').join(separador)
export const vacioANulo = (valor) => (valor === '' ? null : valor)

/** Cabecera `Idempotency-Key`; no usa `crypto.randomUUID`, que exige contexto seguro. */
export const claveNueva = (prefijo) => `${prefijo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
