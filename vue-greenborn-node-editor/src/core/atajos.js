// Interpretación pura de atajos de teclado.

export function interpretarTecla({ key, ctrlKey, metaKey, shiftKey }) {
  if (typeof key !== 'string') throw new Error('key es requerido');
  const k = key.toLowerCase();
  if (k === 'delete' || k === 'backspace') return 'borrar';
  if (ctrlKey || metaKey) {
    if (k === 'z') return shiftKey ? 'rehacer' : 'deshacer';
    if (k === 'y') return 'rehacer';
  }
  return null;
}
