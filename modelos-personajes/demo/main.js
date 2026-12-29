// Demo de @greenborn/modelos-personajes: elegir modelo y variante, ver sus animaciones y
// rotar, acercar y alejar la vista. Usa sólo la API pública del paquete.
import * as THREE from 'three';
import {
    crearMuneco, animarCaminata, crearPersonajeVoxel, animarCaminataVoxel,
    aplicarMuerte, aplicarInclinacion, aplicarAgachado,
    avanzarFase, escalaParaAlto, offsetPies, escalaVoxelParaAlto,
    personajeDesdeSemilla, personajePolicia, generadorSembrado, configurar,
} from '@greenborn/modelos-personajes';

const ALTO = 4.35;            // alto de pie (unidades de escena)
const ALTO_AGACHADO = 2.35;   // alto agachado
const VEL_CAMINAR = 8;        // bloques/s, como ANIMACION.VEL_CAMINATA
const VEL_CORRER = 12;
const DURACION_MUERTE = 3;    // s; el ciclo de muerte se repite

const PALETAS_HUMANOIDE = [
    { piel: '#e0a878', cuerpo: '#2e4a1a', piernas: '#2b3a55' },
    { piel: '#8d5524', cuerpo: '#7a2e2e', piernas: '#3b3b3b' },
    { piel: '#f1c27d', cuerpo: '#1c5fa8', piernas: '#1b1b1b' },
    { piel: '#c68642', cuerpo: '#5b3f8c', piernas: '#4a6b8a' },
];

const lienzo = document.getElementById('lienzo');
const selModelo = document.getElementById('modelo');
const selAnim = document.getElementById('animacion');
const etiquetaVariante = document.getElementById('etiquetaVariante');
const estado = document.getElementById('estado');

configurar({ COLOR_LUZ_CALIDA: [1.0, 0.86, 0.62] });

// --- estado de la demo ----------------------------------------------------
const st = {
    modelo: 'humanoide',   // 'humanoide' | 'voxel' | 'policia'
    variante: 0,           // índice: paleta (humanoide) o semilla (voxel/policía)
    anim: 'quieto',
    fase: 0,
    tMuerte: 0,
    actual: null,          // { root, modelo, partes, escalaPie, escalaAgachado, pieY, voxel }
};

// --- escena --------------------------------------------------------------
const escena = new THREE.Scene();
escena.background = new THREE.Color('#e4dccd');
escena.add(new THREE.AmbientLight(0xffffff, 1.1));
const sol = new THREE.DirectionalLight(0xffffff, 1.6);
sol.position.set(6, 12, 8);
escena.add(sol);

const piso = new THREE.Mesh(
    new THREE.CircleGeometry(9, 48),
    new THREE.MeshStandardMaterial({ color: '#c9bfa8', roughness: 1 }),
);
piso.rotation.x = -Math.PI / 2;
escena.add(piso);

const camara = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
const orbita = { yaw: 0.6, pitch: 0.25, dist: 14, objetivo: new THREE.Vector3(0, ALTO / 2, 0) };

function posicionarCamara() {
    const { yaw, pitch, dist, objetivo } = orbita;
    camara.position.set(
        objetivo.x + dist * Math.cos(pitch) * Math.sin(yaw),
        objetivo.y + dist * Math.sin(pitch),
        objetivo.z + dist * Math.cos(pitch) * Math.cos(yaw),
    );
    camara.lookAt(objetivo);
}

function encuadrarCamara() {
    orbita.yaw = 0.6;
    orbita.pitch = 0.25;
    orbita.dist = 14;
    posicionarCamara();
}

// Rotar: arrastrar con mouse o un dedo. Acercar/alejar: rueda del mouse.
let arrastrando = false;
let ultimoX = 0;
let ultimoY = 0;
lienzo.addEventListener('pointerdown', e => {
    arrastrando = true;
    ultimoX = e.clientX;
    ultimoY = e.clientY;
    lienzo.setPointerCapture(e.pointerId);
});
lienzo.addEventListener('pointermove', e => {
    if (!arrastrando) return;
    orbita.yaw -= (e.clientX - ultimoX) * 0.01;
    orbita.pitch = Math.min(1.45, Math.max(-0.15, orbita.pitch + (e.clientY - ultimoY) * 0.01));
    ultimoX = e.clientX;
    ultimoY = e.clientY;
    posicionarCamara();
});
lienzo.addEventListener('pointerup', () => { arrastrando = false; });
lienzo.addEventListener('pointercancel', () => { arrastrando = false; });
lienzo.addEventListener('wheel', e => {
    e.preventDefault();
    orbita.dist = Math.min(40, Math.max(4, orbita.dist * (1 + e.deltaY * 0.001)));
    posicionarCamara();
}, { passive: false });

// --- construcción del modelo elegido --------------------------------------
function escalaPara(modelo, alto) {
    return modelo === 'humanoide' ? escalaParaAlto(alto) : escalaVoxelParaAlto(alto);
}

function etiquetaDe() {
    if (st.modelo === 'humanoide') return `Paleta ${st.variante + 1} de ${PALETAS_HUMANOIDE.length}`;
    return `Semilla ${st.variante + 1}`;
}

function construirModelo() {
    if (st.actual) escena.remove(st.actual.root);

    const root = new THREE.Group();
    let modelo;
    let partes;
    if (st.modelo === 'humanoide') {
        const r = crearMuneco({ colores: PALETAS_HUMANOIDE[st.variante % PALETAS_HUMANOIDE.length] });
        modelo = r.group;
        partes = r.partes;
    } else {
        // Semillas 0..n: recorren el catálogo aleatorio con generador sembrado (reproducible).
        const cfg = st.modelo === 'policia'
            ? personajePolicia(generadorSembrado(st.variante))
            : personajeDesdeSemilla(st.variante);
        const r = crearPersonajeVoxel(cfg);
        modelo = r.group;
        partes = r.partes;
    }

    const escalaPie = escalaPara(st.modelo, ALTO);
    const escalaAgachado = escalaPara(st.modelo, ALTO_AGACHADO);
    modelo.scale.setScalar(escalaPie);
    const pieY = st.modelo === 'humanoide' ? offsetPies(escalaPie) : 0;
    root.position.y = pieY;
    root.add(modelo);
    escena.add(root);

    st.actual = { root, modelo, partes, escalaPie, escalaAgachado, pieY };
    st.fase = 0;
    st.tMuerte = 0;
    etiquetaVariante.textContent = etiquetaDe();
    estado.classList.remove('error');
    estado.textContent = `${nombreModelo()} · ${etiquetaDe()}`;
}

function nombreModelo() {
    if (st.modelo === 'humanoide') return 'Muñeco articulado';
    if (st.modelo === 'policia') return 'Policía voxel';
    return 'Personaje voxel';
}

// --- animación ------------------------------------------------------------
// Estados: quieto, caminar, correr, agachado y muerte. Cada uno aplica la pose completa cada frame.
function animar(dt) {
    const a = st.actual;
    if (!a) return;
    const { modelo, partes, root, pieY, escalaPie, escalaAgachado } = a;
    const voxel = st.modelo !== 'humanoide';

    if (st.anim === 'muerte') {
        st.tMuerte = (st.tMuerte + dt) % DURACION_MUERTE;
        aplicarMuerte(modelo, root, pieY, st.tMuerte, ALTO);
        // Las piernas y brazos quedan en reposo mientras cae.
        if (voxel) animarCaminataVoxel(partes, 0, 0); else animarCaminata(partes, 0, 0);
        modelo.scale.y = escalaPie;
        return;
    }

    root.position.y = pieY;
    aplicarInclinacion(modelo, st.anim === 'correr', dt);

    let fuerza = 0;
    if (st.anim === 'caminar' || st.anim === 'correr') {
        const velocidad = st.anim === 'correr' ? VEL_CORRER : VEL_CAMINAR;
        const r = avanzarFase(st.fase, velocidad, dt);
        st.fase = r.fase;
        fuerza = r.fuerza;
    }
    if (voxel) animarCaminataVoxel(partes, st.fase, fuerza);
    else animarCaminata(partes, st.fase, fuerza);

    aplicarAgachado(modelo, st.anim === 'agachado' ? escalaAgachado : escalaPie, dt);
}

// --- controles ------------------------------------------------------------
selModelo.addEventListener('change', () => {
    st.modelo = selModelo.value;
    st.variante = 0;
    construirModelo();
});

selAnim.addEventListener('change', () => {
    st.anim = selAnim.value;
    st.tMuerte = 0;
});

function cambiarVariante(delta) {
    const total = st.modelo === 'humanoide' ? PALETAS_HUMANOIDE.length : 24;
    st.variante = (st.variante + delta + total) % total;
    construirModelo();
}

document.getElementById('anterior').addEventListener('click', () => cambiarVariante(-1));
document.getElementById('siguiente').addEventListener('click', () => cambiarVariante(1));
document.getElementById('aleatorio').addEventListener('click', () => {
    st.variante = Math.floor(Math.random() * (st.modelo === 'humanoide' ? PALETAS_HUMANOIDE.length : 1000));
    construirModelo();
});
document.getElementById('encuadrar').addEventListener('click', encuadrarCamara);

// --- bucle ----------------------------------------------------------------
const renderer = new THREE.WebGPURenderer({ canvas: lienzo, antialias: true, forceWebGL: true });

function redimensionar() {
    const w = lienzo.clientWidth;
    const h = lienzo.clientHeight;
    renderer.setSize(w, h, false);
    camara.aspect = w / h;
    camara.updateProjectionMatrix();
}

let ultimoT = performance.now();
function frame(ahora) {
    const dt = Math.min(0.05, (ahora - ultimoT) / 1000);
    ultimoT = ahora;
    animar(dt);
    renderer.render(escena, camara);
    requestAnimationFrame(frame);
}

async function arrancar() {
    try {
        await renderer.init();
    } catch (err) {
        console.error('No se pudo iniciar el renderer WebGPU/WebGL:', err);
        estado.classList.add('error');
        estado.textContent = 'No se pudo iniciar three.js (se requiere WebGPU o WebGL).';
        return;
    }
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio, 2));
    window.addEventListener('resize', redimensionar);
    redimensionar();
    posicionarCamara();
    construirModelo();
    requestAnimationFrame(frame);
}

arrancar();
