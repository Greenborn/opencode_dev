import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarImagen, dibujarEnLienzo, codificarImagen, descargar } from '@greenborn/profundidad-3d/navegador';
import { exportarGLB } from '@greenborn/profundidad-3d/exportar';

/** Reemplaza globales durante la prueba y los restaura al terminar. */
function inyectar(t, dobles) {
  for (const [nombre, valor] of Object.entries(dobles)) {
    const previo = Object.getOwnPropertyDescriptor(globalThis, nombre);
    Object.defineProperty(globalThis, nombre, { value: valor, configurable: true, writable: true });
    t.after(() => {
      if (previo === undefined) delete globalThis[nombre];
      else Object.defineProperty(globalThis, nombre, previo);
    });
  }
}

/** Lienzo y bitmap falsos; `registro` anota lo que se hizo. */
function entorno({ ancho = 100, alto = 50, falla = null, sinContexto = false, tipoSalida = null } = {}) {
  const registro = { cierres: 0, lienzos: [], dibujos: [], puestos: [], opciones: null };
  class Lienzo {
    constructor(w, h) { this.width = w; this.height = h; registro.lienzos.push(this); }
    getContext(tipo, opciones) {
      assert.equal(tipo, '2d');
      assert.equal(opciones.willReadFrequently, true);
      if (sinContexto) return null;
      return {
        drawImage: (...a) => registro.dibujos.push(a.slice(1)),
        getImageData: (x, y, w, h) => {
          if (falla !== null) throw new Error(falla);
          return { data: new Uint8ClampedArray(w * h * 4) };
        },
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: p => registro.puestos.push(p),
      };
    }
    async convertToBlob({ type }) { return new Blob([new Uint8Array([1, 2, 3])], { type: tipoSalida === null ? type : tipoSalida }); }
  }
  const createImageBitmap = async (blob, opciones) => {
    registro.opciones = opciones;
    if (blob.type === 'text/plain') throw new Error('The source image could not be decoded');
    return { width: ancho, height: alto, close: () => { registro.cierres++; } };
  };
  return { registro, dobles: { OffscreenCanvas: Lienzo, createImageBitmap } };
}

const foto = () => new Blob([new Uint8Array(4)], { type: 'image/jpeg' });
const conCodigo = (codigo, texto = '') => e => e.codigo === codigo && e.message.includes(texto);

test('reduce al lado máximo, respeta la orientación y cierra el bitmap', async t => {
  const { registro, dobles } = entorno({ ancho: 4000, alto: 3000 });
  inyectar(t, dobles);
  const imagen = await cargarImagen(foto(), { ladoMaximo: 640 });
  assert.equal(imagen.ancho, 640);
  assert.equal(imagen.alto, 480);
  assert.equal(imagen.datos.length, 640 * 480 * 4);
  assert.deepEqual(registro.dibujos, [[0, 0, 640, 480]]);
  assert.deepEqual(registro.opciones, { imageOrientation: 'from-image' });
  assert.equal(registro.cierres, 1);
});

test('no amplía y ladoMaximo por defecto es 4096', async t => {
  inyectar(t, entorno({ ancho: 30, alto: 8192 }).dobles);
  const imagen = await cargarImagen(foto());
  assert.deepEqual([imagen.ancho, imagen.alto], [15, 4096]);
  const chica = await cargarImagen(foto(), { ladoMaximo: 10000 });
  assert.deepEqual([chica.ancho, chica.alto], [30, 8192]);
});

test('cierra el bitmap también ante error, y sin contexto 2D', async t => {
  const uno = entorno({ falla: 'lienzo contaminado' });
  inyectar(t, uno.dobles);
  await assert.rejects(cargarImagen(foto()), e => conCodigo('CARGA_FALLIDA', 'lienzo contaminado')(e) && e.detalle.causa === 'lienzo contaminado');
  assert.equal(uno.registro.cierres, 1);
  const dos = entorno({ sinContexto: true });
  inyectar(t, dos.dobles);
  await assert.rejects(cargarImagen(foto()), conCodigo('CARGA_FALLIDA', 'contexto 2D'));
  assert.equal(dos.registro.cierres, 1);
});

test('URL: carga correcta, 404 y fallo de red', async t => {
  const { registro, dobles } = entorno();
  let respuesta = new Response(foto(), { status: 200 });
  inyectar(t, { ...dobles, fetch: async () => { if (respuesta === null) throw new TypeError('fetch failed'); return respuesta; } });
  assert.equal((await cargarImagen('/a.jpg')).ancho, 100);
  respuesta = new Response('no', { status: 404, statusText: 'Not Found' });
  await assert.rejects(cargarImagen('/b.jpg'), conCodigo('CARGA_FALLIDA', '404'));
  respuesta = null;
  await assert.rejects(cargarImagen('/c.jpg'), conCodigo('CARGA_FALLIDA', 'fetch failed'));
  assert.equal(registro.cierres, 1);
});

test('archivo que no es imagen, origen y ladoMaximo inválidos', async t => {
  inyectar(t, entorno().dobles);
  await assert.rejects(cargarImagen(new Blob(['hola'], { type: 'text/plain' })), conCodigo('CARGA_FALLIDA', 'could not be decoded'));
  await assert.rejects(cargarImagen(42), conCodigo('CARGA_FALLIDA'));
  await assert.rejects(cargarImagen(foto(), { ladoMaximo: 0 }), conCodigo('OPCION_INVALIDA'));
});

const imagen2x1 = () => ({ ancho: 2, alto: 1, datos: new Uint8ClampedArray([1, 2, 3, 4, 5, 6, 7, 8]) });

test('dibujarEnLienzo ajusta el tamaño y copia los datos; valida la imagen', t => {
  const { registro, dobles } = entorno();
  inyectar(t, dobles);
  const lienzo = new dobles.OffscreenCanvas(10, 10);
  dibujarEnLienzo(imagen2x1(), lienzo);
  assert.deepEqual([lienzo.width, lienzo.height], [2, 1]);
  assert.deepEqual(registro.puestos[0].data, imagen2x1().datos);
  assert.throws(() => dibujarEnLienzo({ ancho: 3, alto: 1, datos: new Uint8ClampedArray(8) }, lienzo), conCodigo('IMAGEN_INVALIDA'));
});

test('codificarImagen: textura, opciones inválidas y tipo no admitido', async t => {
  inyectar(t, entorno().dobles);
  assert.deepEqual(await codificarImagen(imagen2x1()), { bytes: new Uint8Array([1, 2, 3]), tipo: 'image/jpeg', nombre: 'textura.jpg' });
  await assert.rejects(codificarImagen(imagen2x1(), { tipo: 'image/webp' }), conCodigo('OPCION_INVALIDA'));
  await assert.rejects(codificarImagen(imagen2x1(), { calidad: 2 }), conCodigo('OPCION_INVALIDA'));
  inyectar(t, entorno({ tipoSalida: 'image/png' }).dobles);
  await assert.rejects(codificarImagen(imagen2x1()), conCodigo('CARGA_FALLIDA', 'image/png'));
});

test('codificarImagen: nombre por defecto según el tipo y la misma regla de nombre que los exportadores', async t => {
  inyectar(t, entorno().dobles);
  assert.equal((await codificarImagen(imagen2x1(), { tipo: 'image/png' })).nombre, 'textura.png');
  const malla = {
    posiciones: new Float32Array(9), normales: new Float32Array(9), uvs: new Float32Array(6),
    colores: new Uint8Array(9), indices: new Uint32Array([0, 1, 2]),
  };
  const textura = await codificarImagen(imagen2x1());
  for (const nombre of ['mi_foto-1.jpg', '.a', 'mi foto.jpg', 'año.jpg', '../x', 'a\nb', '..', '.', '', null, 3]) {
    let admitido = true;
    try {
      exportarGLB(malla, { textura: { ...textura, nombre } });
    } catch (error) {
      assert.equal(error.codigo, 'OPCION_INVALIDA');
      admitido = false;
    }
    if (admitido) assert.equal((await codificarImagen(imagen2x1(), { nombre })).nombre, nombre);
    else await assert.rejects(codificarImagen(imagen2x1(), { nombre }), e => e.codigo === 'OPCION_INVALIDA' && e.detalle.clave === 'nombre');
  }
});

test('codificarImagen sin OffscreenCanvas usa un canvas del documento y toBlob', async t => {
  const { dobles } = entorno();
  const Base = dobles.OffscreenCanvas;
  class Canvas extends Base { toBlob(listo, type) { listo(new Blob([new Uint8Array([9])], { type })); } }
  Canvas.prototype.convertToBlob = undefined;
  inyectar(t, { OffscreenCanvas: undefined, document: { createElement: () => new Canvas(0, 0) } });
  const textura = await codificarImagen(imagen2x1(), { tipo: 'image/png', nombre: 't.png' });
  assert.deepEqual(textura, { bytes: new Uint8Array([9]), tipo: 'image/png', nombre: 't.png' });
});

test('descargar pulsa el enlace, lo quita y revoca la URL, también ante error', async t => {
  const creadas = [], revocadas = [], pasos = [];
  t.mock.method(URL, 'createObjectURL', blob => { creadas.push(blob); return `blob:${creadas.length}`; });
  t.mock.method(URL, 'revokeObjectURL', url => revocadas.push(url));
  let fallar = false;
  inyectar(t, {
    document: {
      createElement: () => ({
        click() { pasos.push([this.href, this.download]); if (fallar) throw new Error('clic bloqueado'); },
        remove: () => pasos.push('quitado'),
      }),
      body: { appendChild: () => pasos.push('agregado') },
    },
  });
  const tarea = () => new Promise(r => setTimeout(r, 5));
  descargar('ply\n', 'modelo.ply', 'text/plain');
  await tarea();
  assert.deepEqual(pasos, ['agregado', ['blob:1', 'modelo.ply'], 'quitado']);
  assert.equal(creadas[0].type, 'text/plain');
  assert.equal(await creadas[0].text(), 'ply\n');
  fallar = true;
  assert.throws(() => descargar(new Uint8Array([1]), 'm.glb', 'model/gltf-binary'), /clic bloqueado/);
  await tarea();
  assert.deepEqual(revocadas, ['blob:1', 'blob:2']);
  assert.equal(pasos.at(-1), 'quitado');
  assert.throws(() => descargar(null, 'x', 'text/plain'), conCodigo('OPCION_INVALIDA'));
});
