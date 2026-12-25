// Shaders de la pasada de luz (PLAN_MAPA_TILES.md, T17). `#version 300 es` y los `#define` los antepone programas.js.

/** Un triángulo de pantalla completa. El tile (relativo al centro de la ventana) se interpola: una sola lectura. */
export const SUAVE = {
  vertice: `precision highp float;
uniform vec2 uOrigen;
uniform vec4 uEjes;
out vec2 vTile;
void main() {
  vec2 e = vec2((gl_VertexID & 1) << 1, gl_VertexID & 2);
  vTile = uOrigen + e.x * uEjes.xy + e.y * uEjes.zw;
  gl_Position = vec4(e.x * 2.0 - 1.0, 1.0 - e.y * 2.0, 0.0, 1.0);
}
`,
  fragmento: `precision highp float;
uniform sampler2D uLuz;
uniform vec4 uVentana;
uniform vec4 uColor;
in vec2 vTile;
out vec4 color;
void main() {
  vec2 q = clamp(vTile, -uVentana.z, uVentana.z) + uVentana.xy;
  vec2 l = texture(uLuz, q * uVentana.w).rg;
  color = vec4(uColor.rgb, 1.0) * (1.0 - max(l.r, l.g * uColor.a));
}
`,
};

/** El recorrido del shader de capa sin leer celdas: el tile de forma, con la opacidad que le toca a cada tile. */
export const TILE = {
  vertice: `precision highp float;
precision highp int;
uniform sampler2D uLuz;
uniform ivec3 uRecorrido;
uniform ivec3 uVentana;
uniform vec3 uMalla;
uniform vec4 uVista;
uniform vec4 uImagen;
uniform float uExplorado;
out vec2 vTexel;
flat out float vOpacidad;
void main() {
  int c = gl_InstanceID % uRecorrido.z, f = gl_InstanceID / uRecorrido.z;
#if RECORRIDO == 1
  ivec2 t = uRecorrido.xy + ivec2(c + ((f + 1) >> 1), (f >> 1) - c);
#elif RECORRIDO == 2
  ivec2 t = uRecorrido.xy + ivec2(2 * c + (f & 1), f >> 1);
#else
  ivec2 t = uRecorrido.xy + ivec2(c, f);
#endif
  t = clamp(t, uVentana.xy, uVentana.xy + uVentana.z) & uVentana.z;
  vec2 l = texelFetch(uLuz, t, 0).rg;
  vOpacidad = 1.0 - max(l.r, l.g * uExplorado);
  vTexel = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 p = vec2(float(c) * uMalla.x + float(f & 1) * uMalla.y, float(f) * uMalla.z) + uImagen.xy + vTexel * uImagen.zw;
  gl_Position = vOpacidad > 0.0 ? vec4((p + uVista.xy) * uVista.zw + vec2(-1.0, 1.0), 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  vTexel *= uImagen.zw;
}
`,
  fragmento: `precision highp float;
precision mediump sampler2DArray;
uniform sampler2DArray uAtlas;
uniform vec4 uImagen;
uniform vec4 uForma;
uniform vec4 uPagina;
uniform vec4 uColor;
in vec2 vTexel;
flat in float vOpacidad;
out vec4 color;
void main() {
  vec2 q = clamp(vTexel, vec2(uPagina.z), uImagen.zw - uPagina.z);
  float a = textureLod(uAtlas, vec3((uForma.xy + q) * uPagina.xy, uForma.z), uPagina.w).a;
  color = vec4(uColor.rgb, 1.0) * (a * vOpacidad);
}
`,
};
