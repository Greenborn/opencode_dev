// Corre dentro de Chromium. Encuadre y luces: los del Visor3d de sgi-frontend.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const FONDO = 0x2b3035;
// Reemplaza a las texturas externas; después se quitan del material para no teñir la malla.
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==';

const pedir = async (ruta) => (await fetch(ruta)).arrayBuffer();

/** Manager que solo deja pasar recursos propios y permite esperar las texturas de FBX. */
function crearManager(propios) {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => propios.get(url) ?? (/^(blob|data):/i.test(url) ? url : PIXEL));
  let pendientes = 0;
  let avisar = null;
  const { itemStart, itemEnd } = manager;
  manager.itemStart = (url) => {
    pendientes += 1;
    itemStart(url);
  };
  manager.itemEnd = (url) => {
    pendientes -= 1;
    itemEnd(url);
    if (!pendientes) avisar?.();
  };
  const terminar = () => (pendientes ? new Promise((resolver) => { avisar = resolver; }) : Promise.resolve());
  return { manager, terminar };
}

async function cargar({ formato, uris }) {
  const propios = new Map();
  for (const [i, uri] of uris.entries()) {
    propios.set(uri, URL.createObjectURL(new Blob([await pedir(`/recurso/${i}`)])));
  }
  const { manager, terminar } = crearManager(propios);
  const bytes = await pedir('/modelo');
  let raiz;
  let clips;
  if (formato === 'fbx') {
    raiz = new FBXLoader(manager).parse(bytes, '');
    clips = raiz.animations ?? [];
  } else {
    const datos = formato === 'gltf' ? new TextDecoder().decode(bytes) : bytes;
    const gltf = await new GLTFLoader(manager).parseAsync(datos, '');
    raiz = gltf.scene;
    clips = gltf.animations;
  }
  await terminar();
  return { raiz, clips };
}

/** Una textura externa o que no cargó multiplica el color por negro: se saca. */
function quitarTexturasRotas(material) {
  for (const [clave, valor] of Object.entries(material)) {
    // Solo las imágenes comunes: las texturas de datos no usan HTMLImageElement ni ImageBitmap.
    if (!valor?.isTexture || valor.isDataTexture || valor.isCompressedTexture) continue;
    if (!valor.image?.width || valor.image.src === PIXEL) material[clave] = null;
  }
}

/** Dibuja el modelo y devuelve el data URL, o null si no hay nada que mostrar. */
function fotografiar({ raiz, clips }, lado, renderer) {
  const escena = new THREE.Scene();
  escena.background = new THREE.Color(FONDO);
  const generador = new THREE.PMREMGenerator(renderer);
  escena.environment = generador.fromScene(new RoomEnvironment(), 0.04).texture;
  escena.environmentIntensity = 0.7;
  escena.add(raiz);

  if (clips[0]) {
    const mezclador = new THREE.AnimationMixer(raiz);
    mezclador.clipAction(clips[0]).play();
    mezclador.setTime(clips[0].duration * 0.3);
  }

  let dibujable = false;
  const huesos = [];
  raiz.traverse((objeto) => {
    if (objeto.isMesh || objeto.isLine || objeto.isPoints) {
      dibujable ||= (objeto.geometry.attributes.position?.count ?? 0) > 0;
      objeto.frustumCulled = false;
      for (const material of [objeto.material].flat()) if (material) quitarTexturasRotas(material);
    }
    if (objeto.isBone) huesos.push(objeto);
  });
  raiz.updateMatrixWorld(true);

  let caja;
  if (dibujable) {
    caja = new THREE.Box3().setFromObject(raiz, true);
  } else if (huesos.length) {
    const puntos = huesos.map((hueso) => hueso.getWorldPosition(new THREE.Vector3()));
    caja = new THREE.Box3().setFromPoints(puntos);
    escena.add(new THREE.SkeletonHelper(raiz));
    // Las líneas miden un píxel: las articulaciones hacen visible el esqueleto al reducir.
    escena.add(new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(puntos),
      new THREE.PointsMaterial({ color: 0xffffff, size: Math.max(2, lado / 100), sizeAttenuation: false, toneMapped: false }),
    ));
  } else {
    return null;
  }

  const esfera = caja.getBoundingSphere(new THREE.Sphere());
  if (caja.isEmpty() || !Number.isFinite(esfera.radius) || !Number.isFinite(esfera.center.length())) return null;
  const camara = new THREE.PerspectiveCamera(40, 1);
  const distancia = ((esfera.radius || 1) / Math.sin(THREE.MathUtils.degToRad(camara.fov) / 2)) * 1.05;
  camara.near = distancia / 100;
  camara.far = distancia * 100;
  camara.position.copy(esfera.center).addScaledVector(new THREE.Vector3(0.35, 0.2, 1).normalize(), distancia);
  camara.lookAt(esfera.center);
  camara.updateProjectionMatrix();
  renderer.render(escena, camara);
  return renderer.domElement.toDataURL('image/png');
}

const invalido = (mensaje) => ({ codigo: 'MODELO_INVALIDO', mensaje });

window.renderizar = async ({ formato, lado, uris }) => {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  } catch (error) {
    return { codigo: 'NAVEGADOR_NO_DISPONIBLE', mensaje: `El navegador no tiene WebGL: ${error.message}` };
  }
  renderer.setPixelRatio(1);
  renderer.setSize(lado, lado);
  renderer.toneMapping = THREE.NeutralToneMapping;
  try {
    const png = fotografiar(await cargar({ formato, uris }), lado, renderer);
    if (renderer.getContext().isContextLost()) return invalido('El modelo agotó los recursos gráficos');
    return png ? { png } : invalido('El modelo no tiene mallas ni esqueleto para mostrar');
  } catch (error) {
    return invalido(`No se pudo abrir el modelo: ${String(error?.message ?? error).slice(0, 300)}`);
  }
};
