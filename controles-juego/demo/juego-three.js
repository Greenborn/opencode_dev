import * as THREE from 'three';
import { ajustarRenderer, crearCamaraOrbital, direccionMundo } from '@greenborn/controles-juego/three';

const LADO = 18;   // mitad del lado del terreno

export function iniciar({ marco, contenedor, cuadro, sumarPunto }) {
  const { controles, pantalla } = marco;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  contenedor.prepend(renderer.domElement);
  const escena = new THREE.Scene();
  escena.background = new THREE.Color('#9fc7d8');
  escena.add(new THREE.HemisphereLight('#ffffff', '#6b7a55', 2.2));
  const sol = new THREE.DirectionalLight('#ffffff', 1.8);
  sol.position.set(6, 12, 4);
  escena.add(sol);

  const caja = (w, h, d, color) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
  const piso = caja(LADO * 2, 1, LADO * 2, '#7fa65a');
  piso.position.y = -0.5;
  const grilla = new THREE.GridHelper(LADO * 2, LADO, '#55753a', '#6d914b');
  grilla.position.y = 0.02;
  escena.add(piso, grilla);

  const bloques = [[5, 1, -4], [-6, 1.2, -7], [-8, 0.8, 5], [7, 1.4, 8], [0, 1, 10]].map(([x, h, z]) => {
    const m = caja(3, h, 3, '#c98a5b');
    m.position.set(x, h / 2, z);
    escena.add(m);
    return { x, z, h };
  });
  const monedas = [...bloques.map(b => [b.x, b.h, b.z]), [3, 0, 3], [-3, 0, -3], [12, 0, -10], [-13, 0, 12]].map(([x, y, z]) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 20), new THREE.MeshLambertMaterial({ color: '#ffd166', emissive: '#7a5500' }));
    m.position.set(x, y + 0.8, z);
    m.rotation.x = Math.PI / 2;
    escena.add(m);
    return m;
  });

  const jugador = new THREE.Group();
  const cuerpo = caja(0.8, 1.1, 0.6, '#d94f4f');
  cuerpo.position.y = 0.55;
  const cabeza = caja(0.55, 0.5, 0.55, '#f0c9a0');
  cabeza.position.y = 1.35;
  const visera = caja(0.55, 0.12, 0.3, '#2c3a55');
  visera.position.set(0, 1.5, -0.35);
  jugador.add(cuerpo, cabeza, visera);
  escena.add(jugador);

  const camara = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
  ajustarRenderer({ renderer, camara, pantalla });
  const orbita = crearCamaraOrbital({ camara, controles, mirar: 'mirar', zoom: 'zoom', distancia: 9 });

  let vy = 0;
  const RADIO = 0.4;
  const sobre = (b, x, z) => Math.abs(x - b.x) < 1.5 + RADIO && Math.abs(z - b.z) < 1.5 + RADIO;
  const choca = (x, z, y) => bloques.some(b => sobre(b, x, z) && y < b.h - 0.05);
  const altura = (x, z) => Math.max(0, ...bloques.filter(b => sobre(b, x, z)).map(b => b.h));

  function mover(dt) {
    const p = jugador.position;
    const v = controles.vector('mover');
    const dir = direccionMundo(v, orbita.giro);
    const vel = (controles.activo('correr') ? 9 : 5) * dt;
    const nx = THREE.MathUtils.clamp(p.x + dir.x * vel, -LADO + 0.5, LADO - 0.5);
    const nz = THREE.MathUtils.clamp(p.z + dir.z * vel, -LADO + 0.5, LADO - 0.5);
    if (!choca(nx, p.z, p.y)) p.x = nx;
    if (!choca(p.x, nz, p.y)) p.z = nz;
    if (v.x || v.y) jugador.rotation.y = Math.atan2(-dir.x, -dir.z);

    const suelo = altura(p.x, p.z);
    const enSuelo = p.y <= suelo + 0.001;
    if (enSuelo && controles.presionado('saltar')) vy = 8;
    else if (enSuelo && vy < 0) vy = 0;
    vy -= 22 * dt;
    p.y += vy * dt;
    if (p.y < suelo) { p.y = suelo; vy = 0; }

    for (const m of monedas) {
      m.rotation.z += dt * 2;
      if (Math.hypot(m.position.x - p.x, m.position.z - p.z) < 0.9 && Math.abs(m.position.y - p.y - 0.8) < 1) {
        sumarPunto();
        const x = THREE.MathUtils.randFloatSpread(LADO * 1.8), z = THREE.MathUtils.randFloatSpread(LADO * 1.8);
        m.position.set(x, altura(x, z) + 0.8, z);
      }
    }
  }

  let antes = performance.now();
  renderer.setAnimationLoop(() => {
    const ahora = performance.now();
    const dt = Math.min(0.05, (ahora - antes) / 1000);
    antes = ahora;
    controles.actualizar(dt);
    cuadro();
    if (!marco.pausado) mover(dt);
    const p = jugador.position;
    orbita.actualizar({ x: p.x, y: p.y + 1, z: p.z });
    renderer.render(escena, camara);
  });
  return { jugador, orbita, camara };
}
