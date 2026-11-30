// OCR experimental (copiado de front_train/src/utils/ocrLines.js): a partir de las detecciones de caracteres de un modelo
// (cajas p1/p2 en coordenadas de la imagen original) arma una transcripción:
//   1) descarta duplicados de caracteres (tiling en dos pasadas)
//   2) traza renglones con el perfil de proyección vertical: las filas de
//      imagen cubiertas por alguna caja forman bandas; las filas libres entre
//      bandas son los cortes entre renglones. Las bandas demasiado altas
//      (renglones pegados) se parten según la separación de los centros.
//   3) dentro de cada renglón ordena por x y marca espacios donde el hueco
//      horizontal entre caracteres supera una fracción de la altura del renglón.

function normBox(d, names) {
  const x1 = Math.min(d.p1.x, d.p2.x)
  const x2 = Math.max(d.p1.x, d.p2.x)
  const y1 = Math.min(d.p1.y, d.p2.y)
  const y2 = Math.max(d.p1.y, d.p2.y)
  const name = d.name ?? (names ? names[d.id] : undefined) ?? ''
  return { name, score: d.score ?? 0, x1, y1, x2, y2, w: x2 - x1, h: y2 - y1 }
}

function iou(a, b) {
  const ix = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1))
  const iy = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1))
  const inter = ix * iy
  if (!inter) return 0
  return inter / (a.w * a.h + b.w * b.h - inter)
}

function median(values) {
  if (!values.length) return 0
  const s = [...values].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

// Quita cajas casi idénticas (mismo carácter detectado en dos tiles). Se
// conserva la de mayor score.
export function dedupCaracteres(boxes, umbralIou = 0.5) {
  const orden = [...boxes].sort((a, b) => b.score - a.score)
  const kept = []
  for (const b of orden) {
    if (!kept.some(k => iou(k, b) > umbralIou)) kept.push(b)
  }
  return kept
}

// Bandas de filas con al menos una caja (los huecos son los cortes).
function bandasPorProyeccion(boxes) {
  const yMin = Math.floor(Math.min(...boxes.map(b => b.y1)))
  const yMax = Math.ceil(Math.max(...boxes.map(b => b.y2)))
  const size = yMax - yMin + 2
  const diff = new Int32Array(size + 1)
  for (const b of boxes) {
    diff[Math.floor(b.y1) - yMin] += 1
    diff[Math.ceil(b.y2) - yMin + 1] -= 1
  }
  const bandas = []
  let cov = 0
  let inicio = -1
  for (let i = 0; i < size; i++) {
    cov += diff[i]
    if (cov > 0 && inicio < 0) inicio = i
    if (cov <= 0 && inicio >= 0) {
      bandas.push({ y1: inicio + yMin, y2: i + yMin })
      inicio = -1
    }
  }
  return bandas
}

// Si una banda es mucho más alta que un carácter típico, asume renglones
// pegados y corta donde los centros verticales se separan más de media
// altura de carácter.
function partirBandaAlta(cajas, alturaTipica) {
  if (cajas.length < 2 || !alturaTipica) return [cajas]
  const alturaBanda = Math.max(...cajas.map(b => b.y2)) - Math.min(...cajas.map(b => b.y1))
  if (alturaBanda <= alturaTipica * 1.6) return [cajas]
  const orden = [...cajas].sort((a, b) => (a.y1 + a.y2) - (b.y1 + b.y2))
  const grupos = [[orden[0]]]
  for (let i = 1; i < orden.length; i++) {
    const prev = orden[i - 1]
    const cur = orden[i]
    const sep = (cur.y1 + cur.y2) / 2 - (prev.y1 + prev.y2) / 2
    if (sep > alturaTipica * 0.5) grupos.push([cur])
    else grupos[grupos.length - 1].push(cur)
  }
  return grupos
}

// Devuelve los renglones (de arriba hacia abajo), cada uno con sus cajas
// ordenadas de izquierda a derecha.
export function trazarRenglones(boxes) {
  if (!boxes.length) return []
  const alturaTipica = median(boxes.map(b => b.h))
  const renglones = []
  for (const banda of bandasPorProyeccion(boxes)) {
    const cajas = boxes.filter(b => {
      const cy = (b.y1 + b.y2) / 2
      return cy >= banda.y1 && cy <= banda.y2
    })
    if (!cajas.length) continue
    for (const grupo of partirBandaAlta(cajas, alturaTipica)) {
      renglones.push([...grupo].sort((a, b) => a.x1 - b.x1))
    }
  }
  return renglones
}

// Transcribe las detecciones. Opciones:
//   minScore: descarta detecciones con score menor
//   umbralEspacio: hueco (fracción de la altura del renglón) a partir del
//     cual se inserta un espacio
//   names: nombres por id (se usan si la detección no trae `name`)
export function transcribirOcr(dets, { minScore = 0, umbralEspacio = 0.35, names = null } = {}) {
  const validas = (dets || [])
    .filter(d => d && d.p1 && d.p2 && (d.score ?? 0) >= minScore)
    .map(d => normBox(d, names))
    .filter(b => b.w > 0 && b.h > 0)
  const cajas = dedupCaracteres(validas)
  const renglones = trazarRenglones(cajas)

  const lineas = renglones.map(cajasRenglon => {
    const alturaRenglon = median(cajasRenglon.map(b => b.h))
    let texto = ''
    cajasRenglon.forEach((b, i) => {
      if (i > 0) {
        const hueco = b.x1 - cajasRenglon[i - 1].x2
        if (hueco > alturaRenglon * umbralEspacio) texto += ' '
      }
      texto += b.name
    })
    return { texto, caracteres: cajasRenglon.length, cajas: cajasRenglon }
  })

  return {
    texto: lineas.map(l => l.texto).join('\n'),
    lineas,
    caracteres: cajas.length,
  }
}
