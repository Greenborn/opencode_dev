export function cachesFalsas(nombres = []) {
  const almacen = new Map(nombres.map((n) => [n, new Map()]))
  return {
    almacen,
    keys: async () => [...almacen.keys()],
    delete: async (n) => almacen.delete(n),
    open: async (n) => {
      if (!almacen.has(n)) almacen.set(n, new Map())
      const c = almacen.get(n)
      const clave = (k) => new URL(typeof k === 'string' ? k : k.url, 'https://t.test').href
      return {
        add: async (req) => { c.set(clave(req), await fetch(req)) },
        put: async (k, v) => { c.set(clave(k), v) },
        match: async (k) => c.get(clave(k)),
      }
    },
  }
}

export function destino(extra = {}) {
  const oyentes = {}
  return Object.assign(extra, {
    oyentes,
    addEventListener: (tipo, f) => { (oyentes[tipo] ??= []).push(f) },
    removeEventListener: (tipo, f) => { oyentes[tipo] = oyentes[tipo].filter((x) => x !== f) },
  })
}

export async function emitir(sw, tipo, evento = {}) {
  const esperas = []
  const e = { ...evento, waitUntil: (p) => esperas.push(p), respondWith: (p) => { e.respuesta = Promise.resolve(p) } }
  for (const f of sw.oyentes[tipo] ?? []) f(e)
  await Promise.all(esperas)
  return e
}
