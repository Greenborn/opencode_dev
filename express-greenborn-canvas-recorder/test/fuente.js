// Genera una fuente TrueType mínima (la letra "A" es un bloque lleno), para no copiar fuentes al repo.
const u16 = (...v) => Buffer.from(v.flatMap((n) => [(n >> 8) & 255, n & 255]));
const u32 = (...v) => Buffer.concat(v.map((n) => u16(n >>> 16, n & 0xffff)));

export function crearFuente() {
  // Un contorno cuadrado de 4 puntos, con coordenadas relativas.
  const glifo = Buffer.concat([
    u16(1, 0, 0, 900, 900), u16(3, 0), Buffer.from([1, 1, 1, 1]), u16(0, 0, 900, 0), u16(0, 900, 0, -900),
  ]);
  const nombre = Buffer.from('Bloque', 'utf16le').swap16();
  const tablas = {
    'OS/2': Buffer.concat([u16(4, 1000, 400, 5, 0), Buffer.alloc(22), Buffer.alloc(16), Buffer.from('TEST'),
      u16(0x40, 65, 65, 900, 0, 0, 900, 0), Buffer.alloc(8), u16(500, 700, 0, 32, 1)]),
    cmap: Buffer.concat([u16(0, 1, 3, 1), u32(12), u16(4, 32, 0, 4, 4, 1, 0), u16(65, 0xffff, 0, 65, 0xffff, -64, 1, 0, 0)]),
    glyf: glifo,
    head: Buffer.concat([u32(0x10000, 0x10000, 0, 0x5f0f3cf5), u16(3, 1000), Buffer.alloc(16), u16(0, 0, 900, 900, 0, 8, 2, 0, 0)]),
    hhea: Buffer.concat([u32(0x10000), u16(900, 0, 0, 1000, 0, 0, 900, 1, 0, 0, 0, 0, 0, 0, 0, 2)]),
    hmtx: u16(1000, 0, 1000, 0),
    loca: u16(0, 0, glifo.length / 2),
    maxp: Buffer.concat([u32(0x10000), u16(2, 4, 1, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)]),
    name: Buffer.concat([u16(0, 1, 18, 3, 1, 0x409, 1, nombre.length, 0), nombre]),
    post: Buffer.concat([u32(0x30000, 0), Buffer.alloc(24)]),
  };
  const etiquetas = Object.keys(tablas);
  let posicion = 12 + 16 * etiquetas.length;
  const indice = [];
  const cuerpos = [];
  for (const etiqueta of etiquetas) {
    const datos = tablas[etiqueta];
    const relleno = Buffer.alloc((4 - (datos.length % 4)) % 4);
    indice.push(Buffer.from(etiqueta), u32(0, posicion, datos.length));
    cuerpos.push(datos, relleno);
    posicion += datos.length + relleno.length;
  }
  return Buffer.concat([u32(0x10000), u16(etiquetas.length, 128, 3, 32), ...indice, ...cuerpos]);
}
