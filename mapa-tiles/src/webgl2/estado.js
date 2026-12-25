// Caché del estado de WebGL2 (PLAN_MAPA_TILES.md, 6.1). Interno, compartido con las pasadas.

const UNIDADES = 16;

/**
 * Evita llamadas repetidas a WebGL. Para subir datos usar `textura`; para dibujar, `enlazar`.
 * @param {WebGL2RenderingContext} gl
 * @returns {Object} { usar(programa), vao(v), textura(unidad, destino, textura),
 *   enlazar(unidad, destino, textura), mezcla(boolean), buffer(b), reiniciar() }
 */
export function crearEstadoGL(gl) {
  const texturas = new Array(UNIDADES).fill(undefined), destinos = new Array(UNIDADES).fill(undefined);
  // `undefined` = desconocido: la próxima llamada siempre llega a gl.
  let programa, vertices, arreglo, unidadActiva, conMezcla;

  function activar(unidad) {
    if (unidad === unidadActiva) return;
    unidadActiva = unidad;
    gl.activeTexture(gl.TEXTURE0 + unidad);
  }

  function enlazar(unidad, destino, textura) {
    if (texturas[unidad] === textura && destinos[unidad] === destino) return;
    activar(unidad);
    texturas[unidad] = textura;
    destinos[unidad] = destino;
    gl.bindTexture(destino, textura);
  }

  return {
    usar(p) {
      if (p === programa) return;
      programa = p;
      gl.useProgram(p);
    },
    vao(v) {
      if (v === vertices) return;
      vertices = v;
      gl.bindVertexArray(v);
    },
    /** Enlaza y deja activa la unidad, para poder subir datos o cambiar parámetros. */
    textura(unidad, destino, textura) {
      activar(unidad);
      enlazar(unidad, destino, textura);
    },
    /** Solo enlaza, para dibujar: no cambia la unidad activa si la textura ya está. */
    enlazar,
    /** Mezcla con alfa premultiplicado. */
    mezcla(activa) {
      if (activa === conMezcla) return;
      conMezcla = activa;
      if (activa) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      } else gl.disable(gl.BLEND);
    },
    buffer(b) {
      if (b === arreglo) return;
      arreglo = b;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
    },
    /** Olvida lo que se sabe del contexto, sin llamar a gl. */
    reiniciar() {
      programa = vertices = arreglo = unidadActiva = conMezcla = undefined;
      texturas.fill(undefined);
      destinos.fill(undefined);
    },
  };
}
