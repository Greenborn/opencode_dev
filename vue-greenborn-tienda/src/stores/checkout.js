import { reactive, ref, watch } from 'vue'
import { defineStore } from 'pinia'

export const CLAVE_BORRADOR = 'tienda_checkout_borrador'

// Lista cerrada de lo que se guarda en el navegador: nunca documentos ni datos fiscales.
const CAMPOS = {
  contacto: ['email', 'nombre', 'apellido', 'telefono'],
  entrega: ['metodo_codigo', 'codigo_postal', 'destinatario', 'telefono', 'calle', 'numero', 'piso', 'depto', 'localidad', 'provincia', 'referencias'],
}
const SUELTOS = ['medio_pago_codigo', 'notas', 'paso']

const vacio = () => ({ contacto: {}, entrega: {}, medio_pago_codigo: null, notas: '', paso: 'contacto' })

function filtrar(datos) {
  const salida = {}
  for (const [seccion, campos] of Object.entries(CAMPOS)) {
    salida[seccion] = Object.fromEntries(campos.filter((c) => datos[seccion]?.[c] !== undefined).map((c) => [c, datos[seccion][c]]))
  }
  for (const campo of SUELTOS) if (datos[campo] !== undefined) salida[campo] = datos[campo]
  return salida
}

function leer() {
  try {
    const texto = sessionStorage.getItem(CLAVE_BORRADOR)
    return texto === null ? vacio() : { ...vacio(), ...filtrar(JSON.parse(texto)) }
  } catch (error) {
    console.error('[tienda] borrador de compra ilegible, se descarta:', error)
    return vacio()
  }
}

function nuevaClave() {
  // randomUUID solo existe en contextos seguros; getRandomValues siempre.
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const useCheckoutStore = defineStore('tienda-checkout', () => {
  const borrador = reactive(leer())
  /** Datos fiscales: solo en memoria, se pierden al recargar. */
  const facturacion = ref(null)
  let clave = null
  // Huella (solo en memoria) del cuerpo enviado con la clave actual.
  let enviado = null

  watch(
    borrador,
    (valor) => {
      try {
        sessionStorage.setItem(CLAVE_BORRADOR, JSON.stringify(filtrar(valor)))
      } catch (error) {
        console.error('[tienda] no se pudo guardar el borrador:', error)
      }
    },
    { deep: true },
  )

  return {
    borrador,
    facturacion,
    /**
     * Misma clave mientras se reintenta la misma compra (cabecera Idempotency-Key).
     * Con `cuerpo`, la renueva si difiere del último enviado.
     */
    claveIdempotencia(cuerpo) {
      if (cuerpo !== undefined) {
        const huella = JSON.stringify(cuerpo)
        if (enviado !== null && enviado !== huella) clave = null
        enviado = huella
      }
      if (clave === null) clave = nuevaClave()
      return clave
    },
    renovarClave() {
      clave = null
    },
    limpiar() {
      Object.assign(borrador, vacio())
      facturacion.value = null
      clave = null
      enviado = null
    },
  }
})
