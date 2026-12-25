// Shaders de la pasada de sprites. `#version 300 es` lo antepone programas.js.
// El minificador no toca las cadenas: los comentarios van acá afuera, no dentro del GLSL.
//
// Atributos, del registro de instancia de 24 bytes (PLAN_MAPA_TILES.md, 5.9):
//   aPos: punto de apoyo respecto del origen de la vista, en px de mundo
//   aMarco: marco y banderas (4 volteo H, 8 volteo V, 16 diagonal) · aEscala · aGiro (radianes) · aTinte
// Uniforms: uMarcos (2 texeles por marco: x, y, ancho, alto | página, anclaX, anclaY), uVista (escala a clip),
//   uEscala (px de dispositivo por px de mundo), uNivelesMip, uPagina (1 / tamaño de la página).
// El volteo es como en el shader de capa: V y H primero, la diagonal al final.

export const SHADERS_SPRITES = {
  vertice: `precision highp float;
precision highp int;
precision highp sampler2D;
layout(location=0) in vec2 aPos;
layout(location=1) in uvec2 aMarco;
layout(location=2) in float aEscala;
layout(location=3) in float aGiro;
layout(location=4) in vec4 aTinte;
uniform sampler2D uMarcos;
uniform vec2 uVista;
uniform float uEscala;
uniform float uNivelesMip;
uniform vec2 uPagina;
out vec2 vTexel;
flat out vec4 vRect;
flat out vec4 vPag;
out vec4 vTinte;
void main() {
int k = int(aMarco.x);
ivec2 en = ivec2((k & 511) << 1, k >> 9);
vec4 rect = texelFetch(uMarcos, en, 0);
vec4 extra = texelFetch(uMarcos, en + ivec2(1, 0), 0);
vec2 e = vec2(gl_VertexID & 1, gl_VertexID >> 1);
vec2 q = (extra.yz + e * rect.zw) * aEscala;
float c = cos(aGiro), s = sin(aGiro);
vec2 p = aPos + vec2(c * q.x - s * q.y, s * q.x + c * q.y);
gl_Position = vec4(p * uVista + vec2(-1.0, 1.0), 0.0, 1.0);
if ((aMarco.y & 8u) != 0u) e.y = 1.0 - e.y;
if ((aMarco.y & 4u) != 0u) e.x = 1.0 - e.x;
if ((aMarco.y & 16u) != 0u) e = e.yx;
vTexel = e * rect.zw;
vRect = rect;
vPag = vec4(uPagina, extra.x, clamp(floor(0.5 - log2(uEscala * abs(aEscala))), 0.0, uNivelesMip));
vTinte = vec4(aTinte.rgb * aTinte.a, aTinte.a);
}
`,
  fragmento: `precision mediump float;
precision mediump sampler2DArray;
uniform sampler2DArray uAtlas;
in highp vec2 vTexel;
flat in highp vec4 vRect;
flat in highp vec4 vPag;
in vec4 vTinte;
out vec4 color;
void main() {
highp float borde = 0.5 * exp2(vPag.w);
highp vec2 q = clamp(vTexel, vec2(borde), max(vec2(borde), vRect.zw - borde));
color = textureLod(uAtlas, vec3((vRect.xy + q) * vPag.xy, vPag.z), vPag.w) * vTinte;
}
`,
};
