/**
 * Se ejecuta DENTRO de la página, antes que cualquier script de la animación.
 * Debe ser autocontenida: Playwright la serializa con toString().
 *
 * Reemplaza Math.random, crypto.getRandomValues y crypto.randomUUID por un
 * generador determinista (mulberry32): con la misma semilla, dos cargas de la
 * misma animación obtienen los mismos valores.
 */
export function instalarAzar({ semilla }) {
  const generador = (inicial) => {
    let estado = inicial >>> 0;
    return () => {
      estado = (estado + 0x6d2b79f5) >>> 0;
      let t = Math.imul(estado ^ (estado >>> 15), estado | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return (t ^ (t >>> 14)) >>> 0;
    };
  };

  // Secuencias separadas: pedir valores a crypto no altera los de Math.random.
  const math = generador(semilla);
  const cripto = generador((semilla >>> 0) ^ 0x9e3779b9);

  Math.random = () => math() / 4294967296;

  const llenar = (bytes) => {
    let palabra = 0;
    for (let i = 0; i < bytes.length; i += 1) {
      if (i % 4 === 0) palabra = cripto();
      bytes[i] = palabra >>> ((i % 4) * 8);
    }
    return bytes;
  };

  if (!window.Crypto) return;

  const ENTEROS = new Set([
    'Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array',
    'Int32Array', 'Uint32Array', 'BigInt64Array', 'BigUint64Array',
  ]);

  window.Crypto.prototype.getRandomValues = function getRandomValues(vista) {
    // toStringTag también reconoce vistas de otro iframe.
    if (!ArrayBuffer.isView(vista) || !ENTEROS.has(vista[Symbol.toStringTag])) {
      throw new DOMException('getRandomValues requiere un arreglo tipado de enteros', 'TypeMismatchError');
    }
    if (vista.byteLength > 65536) {
      throw new DOMException('getRandomValues admite hasta 65536 bytes', 'QuotaExceededError');
    }
    llenar(new Uint8Array(vista.buffer, vista.byteOffset, vista.byteLength));
    return vista;
  };

  // randomUUID solo existe en contextos seguros; no se agrega donde no estaba.
  if (!window.Crypto.prototype.randomUUID) return;
  window.Crypto.prototype.randomUUID = function randomUUID() {
    const bytes = llenar(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  };
}
