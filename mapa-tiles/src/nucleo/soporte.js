/** ¿El navegador puede crear un contexto WebGL2? Crea y libera un contexto de prueba: llamarla una sola vez. */
export function soportaWebGL2() {
  if (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') return false;
  const lienzo = typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  const gl = lienzo.getContext('webgl2');
  if (!gl) return false;
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return true;
}
