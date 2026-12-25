import { errorFormulario } from './formulario.js'
import { centavosATexto, textoACentavos } from './util.js'

/** Edición en línea de `precio` y `tachado`. Las filas llevan `variante_id`, `precio_cent` y `precio_tachado_cent`. */
export function edicionPrecios(http, lista = () => ({})) {
  const guardar = (fila, cambios) => http.put(`/admin/precios/${fila.variante_id}`, {
    ...lista(),
    precio_cent: fila.precio_cent,
    precio_tachado_cent: fila.precio_tachado_cent,
    ...cambios,
  })
  return {
    precio: {
      inicial: (fila) => centavosATexto(fila.precio_cent),
      guardar: (fila, texto) => {
        const cent = textoACentavos(texto)
        if (!cent) throw errorFormulario('Ingresá un precio mayor que cero.')
        return guardar(fila, { precio_cent: cent })
      },
    },
    tachado: {
      inicial: (fila) => centavosATexto(fila.precio_tachado_cent),
      guardar: (fila, texto) => {
        const cent = textoACentavos(texto)
        if (cent === undefined || cent === 0) throw errorFormulario('Precio tachado inválido.')
        if (fila.precio_cent === null) throw errorFormulario('Primero cargá el precio.')
        return guardar(fila, { precio_tachado_cent: cent })
      },
    },
  }
}
