// Contexto WebGL2 falso que registra las llamadas. Las constantes valen su propio nombre
// (gl.TEXTURE_2D === 'TEXTURE_2D') para que las aserciones se lean solas. No sirve para medir rendimiento.

const LIMITES = {
  MAX_TEXTURE_SIZE: 2048, MAX_ARRAY_TEXTURE_LAYERS: 256, MAX_VERTEX_TEXTURE_IMAGE_UNITS: 16,
  MAX_TEXTURE_IMAGE_UNITS: 16, VERSION: 'WebGL 2.0 (falso)',
};

/**
 * @param {{limites?:Object, respuestas?:Object<string, Function>}} [opciones]
 * @returns {{gl:Object, llamadas:Array<{nombre:string,args:Array}>, contar:(nombre:string)=>number, de:(nombre:string)=>Array<Array>, vaciar:()=>void, perder:()=>void}}
 */
export function crearGLFalso({ limites = {}, respuestas = {} } = {}) {
  const llamadas = [];
  const valores = { ...LIMITES, ...limites };
  let serie = 0, perdido = false;
  const propias = {
    getParameter: p => valores[p] ?? 0,
    getError: () => 'NO_ERROR',
    isContextLost: () => perdido,
    getShaderParameter: () => true,
    getProgramParameter: (_, p) => (p === 'LINK_STATUS' ? true : 0),
    getShaderInfoLog: () => '',
    getProgramInfoLog: () => '',
    getUniformLocation: (_, nombre) => ({ uniform: nombre }),
    getAttribLocation: () => 0,
    getExtension: () => null,
    getContextAttributes: () => ({ alpha: false, antialias: false, depth: false, stencil: false }),
    ...respuestas,
  };
  const cache = new Map();
  const gl = new Proxy({ drawingBufferWidth: 0, drawingBufferHeight: 0 }, {
    get(destino, nombre) {
      if (typeof nombre !== 'string' || nombre in destino) return destino[nombre];
      if (/^[A-Z][A-Z0-9_]*$/.test(nombre)) return nombre;
      if (nombre === 'then') return undefined;   // para que no parezca una promesa
      if (!cache.has(nombre)) {
        cache.set(nombre, (...args) => {
          // Los TypedArray se copian: el código real reutiliza sus buffers.
          llamadas.push({ nombre, args: args.map(a => (ArrayBuffer.isView(a) ? a.slice() : a)) });
          if (propias[nombre]) return propias[nombre](...args);
          return nombre.startsWith('create') ? { tipo: nombre.slice(6), serie: ++serie } : undefined;
        });
      }
      return cache.get(nombre);
    },
  });
  return {
    gl, llamadas,
    contar: nombre => llamadas.reduce((n, l) => n + (l.nombre === nombre ? 1 : 0), 0),
    de: nombre => llamadas.filter(l => l.nombre === nombre).map(l => l.args),
    vaciar() { llamadas.length = 0; },
    perder() { perdido = true; },
  };
}
