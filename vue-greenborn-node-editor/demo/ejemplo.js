// Grafo de ejemplo y tipos de nodo de la demo.
export const TIPOS = {
  disparador: { nombre: 'Disparador', entradas: [], salidas: [{ id: 'out', nombre: 'Salida' }] },
  http: { nombre: 'HTTP', entradas: [{ id: 'in', nombre: 'Entrada' }], salidas: [{ id: 'out', nombre: 'Salida' }] },
  condicion: {
    nombre: 'Condición',
    entradas: [{ id: 'in', nombre: 'Entrada' }],
    salidas: [{ id: 'si', nombre: 'Sí' }, { id: 'no', nombre: 'No' }],
  },
  transformar: { nombre: 'Transformar', entradas: [{ id: 'in', nombre: 'Entrada' }], salidas: [{ id: 'out', nombre: 'Salida' }] },
  mail: { nombre: 'Enviar mail', entradas: [{ id: 'in', nombre: 'Entrada' }], salidas: [{ id: 'out', nombre: 'Salida' }] },
  fin: { nombre: 'Fin', entradas: [{ id: 'in', nombre: 'Entrada' }], salidas: [] },
  nota: { nombre: 'Nota', entradas: [], salidas: [] },
}

export function crearNodoDeTipo(tipo, id, x, y) {
  const t = TIPOS[tipo]
  if (!t) throw new Error(`Tipo de nodo desconocido: ${tipo}`)
  return { id, tipo, x, y, entradas: t.entradas, salidas: t.salidas, datos: { titulo: t.nombre, modo: 'GET', texto: '' } }
}

// Alto del nodo HTTP calculado a partir del CSS de la demo:
// cabecera 32 + margen 6 + padding 6 + select 26 + gap 4 + input 26 + padding 6 + margen 6 = 112.
// Se deja 4 px de holgura para no pegar el input al borde.
const ALTO_NODO_HTTP = 116

// Declara el alto mínimo del cuerpo para que quepa el contenido del slot.
function conUi(nodo, ui) {
  nodo.datos = { ...nodo.datos, ui }
  return nodo
}

export function grafoEjemplo() {
  const n = (tipo, id, x, y) => crearNodoDeTipo(tipo, id, x, y)
  const c = (id, o, op, d, dp) => ({ id, origen: { nodo: o, puerto: op }, destino: { nodo: d, puerto: dp } })
  return {
    version: 1,
    nodos: [
      n('disparador', 'n-disparador', 40, 120),
      conUi(n('http', 'n-http', 280, 120), { alto: ALTO_NODO_HTTP }),
      n('condicion', 'n-condicion', 520, 120),
      n('transformar', 'n-transformar', 780, 40),
      n('mail', 'n-mail', 780, 220),
      n('fin', 'n-fin', 1040, 120),
      n('nota', 'n-nota', 40, 320),
    ],
    conexiones: [
      c('c1', 'n-disparador', 'out', 'n-http', 'in'),
      c('c2', 'n-http', 'out', 'n-condicion', 'in'),
      c('c3', 'n-condicion', 'si', 'n-transformar', 'in'),
      c('c4', 'n-condicion', 'no', 'n-mail', 'in'),
      c('c5', 'n-transformar', 'out', 'n-fin', 'in'),
    ],
  }
}

// Genera n nodos encadenados en grilla para probar fluidez.
export function grafoCarga(cantidad) {
  const nodos = []
  const conexiones = []
  const columnas = 20
  for (let i = 0; i < cantidad; i++) {
    nodos.push(crearNodoDeTipo(i % 2 === 0 ? 'http' : 'transformar', `carga-${i}`, (i % columnas) * 240, Math.floor(i / columnas) * 140))
    if (i % columnas !== 0) {
      conexiones.push({ id: `cc-${i}`, origen: { nodo: `carga-${i - 1}`, puerto: 'out' }, destino: { nodo: `carga-${i}`, puerto: 'in' } })
    }
  }
  return { version: 1, nodos, conexiones }
}
