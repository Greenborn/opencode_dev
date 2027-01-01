import { applyRowStyling } from './styling.js'

export function getCamposJson(fields_def) {
  if (!fields_def || !Array.isArray(fields_def)) return {}
  const result = {}
  for (const fd of fields_def) {
    if (fd.isJson) result[fd.field] = fd
  }
  return result
}

export function mapFilaJSONtabla(row, camposJson) {
  if (!row || !camposJson) return row
  for (const [field] of Object.entries(camposJson)) {
    const val = row[field]
    if (typeof val === 'string') {
      try {
        row[field] = JSON.parse(val)
      } catch (err) {
        // Esperado si la columna trae texto que no es JSON: se conserva el valor original.
        console.log(`[TableEditor] campo "${field}" no es JSON válido:`, err)
        row[field] = val
      }
    }
  }
  return row
}

// Subclaves de un valor JSON que tienen columna propia: se omiten los objetos y se admiten los arrays.
function subclaves(val) {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return []
  return Object.entries(val).filter(([, v]) => typeof v !== 'object' || v === null || Array.isArray(v))
}

export function getCamposJSONyFieldDef(fields_def, camposJson, row) {
  if (!fields_def || !Array.isArray(fields_def)) return fields_def
  if (!camposJson || !row) return fields_def
  for (const [field] of Object.entries(camposJson)) {
    for (const [sub] of subclaves(row[field])) {
      fields_def.push({
        field: `${field}.${sub}`,
        headerName: sub,
        sortable: false,
        filterable: false,
      })
    }
  }
  return fields_def
}

// Une por campo las subclaves de todas las filas, en orden de aparición.
function reunirSubclaves(rows, camposJson) {
  const result = {}
  for (const field of Object.keys(camposJson)) {
    result[field] = Object.fromEntries(rows.flatMap((row) => subclaves(row?.[field])))
  }
  return result
}

// Escribe `row['campo.sub']`, que es lo que leen las subcolumnas, sin pisar propiedades existentes.
function escribirSubclaves(row, camposJson) {
  for (const field of Object.keys(camposJson)) {
    for (const [sub, val] of subclaves(row[field])) {
      const key = `${field}.${sub}`
      if (!Object.hasOwn(row, key)) row[key] = val
    }
  }
  return row
}

export function rowFormatter(row, fields_def) {
  if (!row || !fields_def) return row
  for (const fd of fields_def) {
    if (fd.formatter && typeof fd.formatter === 'function') {
      row[fd.field] = fd.formatter(row[fd.field], row)
    }
  }
  return row
}

export const row_formatter = rowFormatter

export function getProcessFieldDef(fields_def) {
  if (!fields_def || !Array.isArray(fields_def)) return []
  return fields_def.map(fd => ({
    ...fd,
    headerName: fd.headerName || fd.field,
    sortable: fd.sortable !== false,
    filterable: fd.filterable !== false,
    css: fd.css || '',
    form_type: fd.form_type || null,
    type: fd.type || 'text',
    editable: fd.editable || false,
  }))
}

export function reOrder(cols, order) {
  if (!order || !order.length) return cols
  const ordered = []
  for (const f of order) {
    const found = cols.find(c => c.field === f)
    if (found) ordered.push(found)
  }
  for (const c of cols) {
    if (!ordered.some(x => x.field === c.field)) ordered.push(c)
  }
  return ordered
}

export function getFieldDefFFormated(fields_def) {
  if (!fields_def || !Array.isArray(fields_def)) return fields_def
  return fields_def.map(fd => ({
    ...fd,
    headerName: fd.headerName || fd.field,
  }))
}

export function greenbornDataPipeline(styling = null) {
  return {
    // Trabaja sobre copias superficiales: las filas recibidas se pueden reprocesar (refresh) sin
    // volver a formatear lo ya formateado.
    processRows(rows, fields_def) {
      if (!rows) return rows
      const cj = getCamposJson(fields_def)
      return rows.map((row) => {
        if (!row) return row
        let r = mapFilaJSONtabla({ ...row }, cj)
        r = rowFormatter(r, fields_def)
        return applyRowStyling(escribirSubclaves(r, cj), styling)
      })
    },
    // `rows` es opcional: sin él, las subcolumnas salen sólo de la primera fila.
    processFields(fields_def, firstRow, rows) {
      if (!fields_def || !Array.isArray(fields_def)) return fields_def
      let fd = fields_def
      if (firstRow) {
        const cj = getCamposJson(fd)
        fd = getCamposJSONyFieldDef([...fd], cj, reunirSubclaves(rows ?? [firstRow], cj))
      }
      return getFieldDefFFormated(fd)
    },
    processColumns(columns) {
      return getProcessFieldDef(columns)
    },
  }
}
