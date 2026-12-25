// `capa`: código GLSL de PLAN_MAPA_TILES.md, 6.4, sin cambios. `campo` e `imagen`: T18. `#version 300 es` y los `#define` los antepone programas.js.

export const SHADERS = {
  capa: {
    vertice: `precision highp float;
precision highp int;
precision highp usampler2D;
uniform usampler2D uCeldas;
uniform usampler2D uDirectorio;
#ifdef ANIMADA
uniform usampler2D uAnimacion;
#endif
uniform ivec4 uRecorrido;   // ox, oy, columnas, primera fila de la capa en el directorio
uniform ivec4 uGrilla;      // mascara de columnas, bitsColumnas, mascara de filas, bitsColumnas + bitsFilas
uniform int uBitsRanura;    // log2 de ranuras por lado
uniform vec3 uMalla;        // A, B, C
uniform vec4 uVista;        // desplazamiento en px de mundo (xy) y escala a clip (zw): 2*escala/ancho, -2*escala/alto
uniform vec4 uImagen;       // ancla (xy) y tamaño (zw) en px de mundo
uniform highp vec4 uTexeles; // ancho y alto del tile en texeles, borde (0.5 * 2^lod), lod
uniform highp vec4 uPaso;   // paso de la grilla en texeles (xy), 1 / tamaño de la página (zw)
out highp vec2 vTexel;
flat out highp vec3 vOrigen;

void main() {
  int c = gl_InstanceID % uRecorrido.z, f = gl_InstanceID / uRecorrido.z;
#if RECORRIDO == 1
  ivec2 t = uRecorrido.xy + ivec2(c + ((f + 1) >> 1), (f >> 1) - c);
#elif RECORRIDO == 2
  ivec2 t = uRecorrido.xy + ivec2(2 * c + (f & 1), f >> 1);
#else
  ivec2 t = uRecorrido.xy + ivec2(c, f);
#endif
  ivec2 k = (t >> 5) & 63;
  int r = int(texelFetch(uDirectorio, ivec2(k.x, k.y + uRecorrido.w), 0).r) - 1;
  uint celda = r < 0 ? 0u
    : texelFetch(uCeldas, (ivec2(r & ((1 << uBitsRanura) - 1), r >> uBitsRanura) << 5) + (t & 31), 0).r;
  int id = int(celda & 0x1fffu);
#ifdef ANIMADA
  id = int(texelFetch(uAnimacion, ivec2(id & 255, id >> 8), 0).r);
#endif
  if (id == 0) {   // fuera de la pantalla: no genera fragmentos
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vTexel = vec2(0.0);
    vOrigen = vec3(0.0);
    return;
  }
  vec2 e = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  // Vecinos calculan el borde con la misma expresión: no quedan rendijas.
  vec2 p = vec2(float(c) * uMalla.x + float(f & 1) * uMalla.y, float(f) * uMalla.z) + uImagen.xy + e * uImagen.zw;
  gl_Position = vec4((p + uVista.xy) * uVista.zw + vec2(-1.0, 1.0), 0.0, 1.0);
  // Inversa del volteo: V y H primero, la diagonal al final.
  if ((celda & 0x4000u) != 0u) e.y = 1.0 - e.y;
  if ((celda & 0x8000u) != 0u) e.x = 1.0 - e.x;
  if ((celda & 0x2000u) != 0u) e = e.yx;
  int n = id - 1;
  vTexel = e * uTexeles.xy;
  vOrigen = vec3(vec2(n & uGrilla.x, (n >> uGrilla.y) & uGrilla.z) * uPaso.xy, float(n >> uGrilla.w));
}
`,
    fragmento: `precision mediump float;
precision mediump sampler2DArray;
uniform sampler2DArray uAtlas;
uniform highp vec4 uTexeles;
uniform highp vec4 uPaso;
uniform vec4 uTinte;         // color * opacidad, opacidad
in highp vec2 vTexel;
flat in highp vec3 vOrigen;
out vec4 color;

void main() {
  highp vec2 q = clamp(vTexel, vec2(uTexeles.z), uTexeles.xy - uTexeles.z);
  color = textureLod(uAtlas, vec3((vOrigen.xy + q) * uPaso.zw, vOrigen.z), uTexeles.w) * uTinte;
}
`,
  },
  // Ruta de campo: el tile se calcula por píxel, con el mismo origen `d` que la ruta de instancias. Variante: ANIMADA.
  campo: {
    vertice: `void main() {
  // Un triángulo que cubre la pantalla.
  gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0);
}
`,
    fragmento: `precision highp float;
precision highp int;
precision highp usampler2D;
precision mediump sampler2DArray;
uniform usampler2D uCeldas;
uniform usampler2D uDirectorio;
#ifdef ANIMADA
uniform usampler2D uAnimacion;
#endif
uniform sampler2DArray uAtlas;
uniform ivec4 uRecorrido;   // ox, oy, columnas (sin uso), primera fila de la capa en el directorio
uniform ivec4 uGrilla;      // mascara de columnas, bitsColumnas, mascara de filas, bitsColumnas + bitsFilas
uniform int uBitsRanura;
uniform vec3 uMalla;        // A, B, C
uniform vec4 uCampo;        // desplazamiento d (xy), px de mundo por px de dispositivo, alto del lienzo
uniform vec4 uTexeles;
uniform vec4 uPaso;
uniform vec4 uTinte;
out vec4 color;

void main() {
  // Posición del píxel en px de mundo respecto de la instancia (0, 0).
  vec2 p = vec2(gl_FragCoord.x, uCampo.w - gl_FragCoord.y) * uCampo.z - uCampo.xy;
  vec2 m = p / uMalla.xz;
  ivec2 i = ivec2(floor(m));
  ivec2 t = uRecorrido.xy + i;
  ivec2 k = (t >> 5) & 63;
  int r = int(texelFetch(uDirectorio, ivec2(k.x, k.y + uRecorrido.w), 0).r) - 1;
  uint celda = r < 0 ? 0u
    : texelFetch(uCeldas, (ivec2(r & ((1 << uBitsRanura) - 1), r >> uBitsRanura) << 5) + (t & 31), 0).r;
  int id = int(celda & 0x1fffu);
#ifdef ANIMADA
  id = int(texelFetch(uAnimacion, ivec2(id & 255, id >> 8), 0).r);
#endif
  if (id == 0) discard;
  vec2 e = m - vec2(i);
  if ((celda & 0x4000u) != 0u) e.y = 1.0 - e.y;
  if ((celda & 0x8000u) != 0u) e.x = 1.0 - e.x;
  if ((celda & 0x2000u) != 0u) e = e.yx;
  int n = id - 1;
  vec2 origen = vec2(n & uGrilla.x, (n >> uGrilla.y) & uGrilla.z) * uPaso.xy;
  vec2 q = clamp(e * uTexeles.xy, vec2(uTexeles.z), uTexeles.xy - uTexeles.z);
  color = textureLod(uAtlas, vec3((origen + q) * uPaso.zw, float(n >> uGrilla.w)), uTexeles.w) * uTinte;
}
`,
  },
  imagen: {
    vertice: `uniform vec4 uRect;          // esquinas del quad en clip
uniform vec4 uCoordenadas;   // coordenadas de textura en esas esquinas, en imágenes
out highp vec2 vCoordenada;

void main() {
  vec2 e = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vCoordenada = mix(uCoordenadas.xy, uCoordenadas.zw, e);
  gl_Position = vec4(mix(uRect.xy, uRect.zw, e), 0.0, 1.0);
}
`,
    fragmento: `precision highp float;
uniform sampler2D uImagen;
uniform vec2 uRepetir;       // 1 en los ejes que se repiten
uniform float uOpacidad;
in highp vec2 vCoordenada;
out vec4 color;

void main() {
  color = texture(uImagen, mix(vCoordenada, fract(vCoordenada), uRepetir)) * uOpacidad;
}
`,
  },
};
