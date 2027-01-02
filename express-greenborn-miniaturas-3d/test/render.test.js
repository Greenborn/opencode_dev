import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import sharp from 'sharp';
import { renderizarModelo } from '../dist/index.js';

const navegador = { executablePath: process.env.CHROMIUM || '/usr/bin/chromium' };
const MODELOS = process.env.MODELOS_PRUEBA;
const render = (opciones) => renderizarModelo({ navegador, lado: 256, ...opciones });
const conCodigo = (codigo) => (error) => error.codigo === codigo;

// Descendientes de este proceso, leídos de /proc.
function descendientes(raiz = process.pid) {
  const procesos = readdirSync('/proc').filter((n) => /^\d+$/.test(n)).flatMap((n) => {
    try {
      const estado = readFileSync(`/proc/${n}/status`, 'utf8');
      return [{
        pid: Number(n),
        padre: Number(estado.match(/PPid:\s+(\d+)/)[1]),
        seccomp: estado.match(/Seccomp:\s+(\d)/)?.[1],
        comando: readFileSync(`/proc/${n}/cmdline`, 'utf8').replaceAll('\0', ' '),
      }];
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ESRCH') return [];
      throw error;
    }
  });
  const hijos = (pid) => procesos.filter((p) => p.padre === pid).flatMap((p) => [p, ...hijos(p.pid)]);
  return hijos(raiz);
}

async function sinProcesos() {
  // Los hijos de Chromium pueden tardar un instante en desaparecer.
  for (let i = 0; i < 50 && descendientes().length; i += 1) await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(descendientes().map((p) => p.comando), []);
}

async function verificarImagen(png, lado = 256) {
  const { width, height, format } = await sharp(png).metadata();
  assert.deepEqual([width, height, format], [lado, lado, 'png']);
  const { channels } = await sharp(png).stats();
  assert.ok(channels.some((c) => c.stdev > 1), 'la imagen es uniforme');
}

const posiciones = Buffer.from(new Float32Array([-1, -1, 0, 1, -1, 0, 0, 1, 0]).buffer);

function gltf(extra = {}, uri = `data:application/octet-stream;base64,${posiciones.toString('base64')}`) {
  return Buffer.from(JSON.stringify({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-1, -1, 0], max: [1, 1, 0] }],
    bufferViews: [{ buffer: 0, byteLength: posiciones.length }],
    buffers: [{ uri, byteLength: posiciones.length }],
    ...extra,
  }));
}

// El lector ASCII de FBX exige sangrado con tabulaciones (los \t de la plantilla).
const fbxConTextura = (url, incrustada = '') => Buffer.from(`; FBX 7.4.0 project file
FBXHeaderExtension:  {
\tFBXVersion: 7400
}
Objects:  {
\tGeometry: 100, "Geometry::t", "Mesh" {
\t\tVertices: *9 {
\t\t\ta: -1,-1,0,1,-1,0,0,1,0
\t\t}
\t\tPolygonVertexIndex: *3 {
\t\t\ta: 0,1,-3
\t\t}
\t}
\tModel: 200, "Model::t", "Mesh" {
\t\tVersion: 232
\t}
\tMaterial: 300, "Material::m", "" {
\t\tShadingModel: "phong"
\t}
\tVideo: 500, "Video::v", "Clip" {
${incrustada && `\t\tContent: ,\n\t\t\t"${incrustada}"\n`}\t\tFilename: "${url}"
\t\tRelativeFilename: "${url}"
\t}
\tTexture: 400, "Texture::t", "" {
\t\tFileName: "${url}"
\t\tRelativeFilename: "${url}"
\t}
}
Connections:  {
\tC: "OO",200,0
\tC: "OO",100,200
\tC: "OO",300,200
\tC: "OP",400,300, "DiffuseColor"
\tC: "OO",500,400
}
`);

describe('renderizarModelo', () => {
  after(sinProcesos);

  test('glTF con datos embebidos', async () => {
    await verificarImagen(await render({ contenido: gltf(), formato: 'gltf' }));
    await sinProcesos();
  });

  test('glTF con recursos entregados', async () => {
    const recursos = new Map([['mi malla.bin', posiciones]]);
    await verificarImagen(await render({ contenido: gltf({}, 'mi%20malla.bin'), formato: 'gltf', recursos }));
  });

  test('sin mallas dibuja el esqueleto', async () => {
    const contenido = gltf({
      scenes: [{ nodes: [0] }],
      nodes: [{ children: [1] }, { translation: [0, 1, 0], children: [2] }, { translation: [0.5, 1, 0] }],
      skins: [{ joints: [0, 1, 2] }],
      meshes: [],
    });
    await verificarImagen(await render({ contenido, formato: 'gltf' }));
  });

  test('recursos externos: error y cero pedidos de red', async (t) => {
    let pedidos = 0;
    const servidor = createServer((_, respuesta) => {
      pedidos += 1;
      respuesta.end();
    });
    await new Promise((listo) => servidor.listen(0, '127.0.0.1', listo));
    t.after(() => servidor.close());
    const url = `http://127.0.0.1:${servidor.address().port}/x.png`;

    for (const uri of [url, '//127.0.0.1/x.bin', 'file:///etc/passwd', 'no-entregado.bin']) {
      await assert.rejects(render({ contenido: gltf({}, uri), formato: 'gltf' }), conCodigo('RECURSO_EXTERNO'), uri);
    }
    await verificarImagen(await render({ contenido: fbxConTextura(url), formato: 'fbx' }));
    assert.equal(pedidos, 0);
  });

  test('FBX con textura incrustada sin extensión de imagen', async () => {
    const rojo = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#ff0000' } }).png().toBuffer();
    const contenido = fbxConTextura('modelo.fbm', rojo.toString('base64'));
    const png = await render({ contenido, formato: 'fbx' });
    const [r, g, b] = await sharp(png).extract({ left: 128, top: 140, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
    assert.ok(r > 100 && g < 60 && b < 60, `se esperaba rojo y salió ${[r, g, b]}`);
  });

  test('modelos dañados o vacíos', async () => {
    const basura = Buffer.from('esto no es un modelo'.repeat(20));
    for (const formato of ['glb', 'gltf', 'fbx']) {
      await assert.rejects(render({ contenido: basura, formato }), conCodigo('MODELO_INVALIDO'), formato);
    }
    const vacio = gltf({ nodes: [{}], meshes: [] });
    await assert.rejects(render({ contenido: vacio, formato: 'gltf' }), conCodigo('MODELO_INVALIDO'));
    await sinProcesos();
  });

  test('navegador inexistente u omitido', async () => {
    for (const config of [{ executablePath: '/no/existe' }, {}]) {
      await assert.rejects(
        render({ contenido: gltf(), formato: 'gltf', navegador: config }),
        conCodigo('NAVEGADOR_NO_DISPONIBLE'),
      );
    }
  });

  test('tiempo agotado y cancelación no dejan procesos', async () => {
    const opciones = { contenido: gltf(), formato: 'gltf' };
    for (const timeoutMs of [1, 150, 1500]) {
      await assert.rejects(render({ ...opciones, timeoutMs }), conCodigo('TIEMPO_AGOTADO'));
      await sinProcesos();
    }
    const control = new AbortController();
    const pendiente = render({ ...opciones, signal: control.signal });
    setTimeout(() => control.abort(), 100);
    await assert.rejects(pendiente, { name: 'AbortError' });
    await sinProcesos();
  });

  test('Chromium corre con sandbox', async () => {
    const vistos = [];
    const muestreo = setInterval(() => vistos.push(...descendientes()), 20);
    try {
      await render({ contenido: gltf(), formato: 'gltf', lado: 1024 });
    } finally {
      clearInterval(muestreo);
    }
    assert.ok(vistos.length, 'no se vieron procesos');
    assert.ok(!vistos.some((p) => /--no-sandbox|--disable-setuid-sandbox/.test(p.comando)));
    assert.ok(vistos.some((p) => p.comando.includes('--type=renderer') && p.seccomp === '2'));
  });
});

describe('modelos reales (solo lectura)', { skip: !MODELOS && 'sin MODELOS_PRUEBA' }, () => {
  const elegir = (extension) => readdirSync(MODELOS)
    .filter((n) => n.endsWith(extension))
    .map((n) => join(MODELOS, n))
    .sort((a, b) => statSync(a).size - statSync(b).size)[0];

  for (const formato of ['glb', 'fbx']) {
    test(formato, async () => {
      const contenido = readFileSync(elegir(`.${formato}`));
      await verificarImagen(await render({ contenido, formato, lado: 512 }), 512);
      await assert.rejects(
        render({ contenido: contenido.subarray(0, contenido.length >> 1), formato }),
        conCodigo('MODELO_INVALIDO'),
      );
      await sinProcesos();
    });
  }
});
