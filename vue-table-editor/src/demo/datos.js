// Generadores de filas ficticias y deterministas para los escenarios.
const nombres = ['Ana García', 'Luis Pérez', 'María López', 'Carlos Ruiz', 'Elena Sánchez', 'Jorge Díaz', 'Lucía Fernández', 'Pedro Gómez', 'Sofía Torres', 'Diego Martín']
const estados = ['activo', 'inactivo', 'pendiente', 'entregado']

export const campos = [
  { field: 'id', headerName: 'ID', type: 'integer' },
  { field: 'nombre', headerName: 'Nombre' },
  { field: 'precio', headerName: 'Precio', type: 'decimal' },
  { field: 'stock', headerName: 'Stock', type: 'integer' },
  { field: 'estado', headerName: 'Estado', filter: { type: 'select', options: estados.map((e) => ({ value: e, label: e })) } },
  { field: 'ciudad', headerName: 'Ciudad' },
]

export function filas(n) {
  return Array.from({ length: n }, (_, k) => ({
    id: k + 1,
    nombre: `${nombres[k % nombres.length]} ${k + 1}`,
    precio: ((k * 7919) % 90000) / 100 + 100,
    stock: (k * 37) % 300,
    estado: estados[k % estados.length],
    ciudad: ['Tandil', 'Azul', 'Olavarría', 'Necochea', 'Rauch'][k % 5],
  }))
}

/** Filtra, ordena y pagina como lo haría un backend. */
export function consultar(todas, params = {}) {
  let res = [...todas]
  const q = String(params.search ?? params.globalSearch ?? '').toLowerCase()
  if (q) res = res.filter((r) => Object.values(r).some((v) => String(v).toLowerCase().includes(q)))
  if (params.filters) {
    for (const [campo, valor] of Object.entries(JSON.parse(params.filters))) {
      res = res.filter((r) => String(r[campo]).toLowerCase().includes(String(valor).toLowerCase()))
    }
  }
  if (params.sortField) {
    const s = params.sortOrder === 'desc' ? -1 : 1
    res.sort((a, b) => (a[params.sortField] > b[params.sortField] ? s : -s))
  }
  const page = Number(params.page ?? 1)
  const size = Number(params.pageSize ?? params.rows ?? res.length)
  return { rows: res.slice((page - 1) * size, page * size), totalRecords: res.length }
}
