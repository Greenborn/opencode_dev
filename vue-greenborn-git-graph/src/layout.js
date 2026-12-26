const COLORS = [
  '#58a6ff', '#3fb950', '#d2a8ff', '#f0883e',
  '#f778ba', '#79c0ff', '#e3b341', '#56d364',
  '#bc8cff', '#ff7b72',
]

// Asigna carriles como gitk: cada carril "espera" el hash de un padre; el commit
// ocupa el carril que lo espera, su primer padre continúa en ese carril y los
// demás padres abren (o se unen a) otros carriles. El color viaja con el carril.
export function computeLayout(commits) {
  const rows = []
  const slots = []
  let colorSeq = 0
  let maxLane = 0
  const newColor = () => COLORS[colorSeq++ % COLORS.length]
  const freeSlot = () => {
    const i = slots.indexOf(null)
    if (i !== -1) return i
    slots.push(null)
    return slots.length - 1
  }

  for (const c of commits) {
    const incoming = []
    slots.forEach((s, k) => { if (s && s.hash === c.hash) incoming.push(k) })

    let lane
    let color
    if (incoming.length) {
      lane = incoming[0]
      color = slots[lane].color
    } else {
      lane = freeSlot()
      color = newColor()
    }
    const inEdges = incoming.map(k => ({ lane: k, color: slots[k].color }))
    for (const k of incoming) slots[k] = null

    const through = []
    slots.forEach((s, k) => { if (s) through.push({ lane: k, color: s.color }) })

    const outEdges = []
    c.parents.forEach((p, pi) => {
      const existing = slots.findIndex(s => s && s.hash === p)
      if (existing !== -1) {
        outEdges.push({ lane: existing, color: slots[existing].color })
        return
      }
      let target
      if (pi === 0) {
        target = lane
        slots[target] = { hash: p, color }
      } else {
        target = freeSlot()
        slots[target] = { hash: p, color: newColor() }
      }
      outEdges.push({ lane: target, color: slots[target].color })
    })

    maxLane = Math.max(maxLane, lane, ...inEdges.map(e => e.lane), ...outEdges.map(e => e.lane), ...through.map(e => e.lane))
    rows.push({ ...c, lane, color, inEdges, outEdges, through })
  }
  return { rows, laneCount: maxLane + 1 }
}

