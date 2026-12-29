// Demo de @greenborn/modelos-personajes: elegir modelo y variante, ver sus animaciones y
// rotar, acercar y alejar la vista. Usa sólo la API pública del paquete.
import * as THREE from 'three';
import {
    crearMuneco, animarCaminata, crearPersonajeVoxel, animarCaminataVoxel,
    aplicarMuerte, aplicarInclinacion, aplicarAgachado,
    avanzarFase, escalaParaAlto, offsetPies, escalaVoxelParaAlto,
    personajeDesdeSemilla, personajePolicia, generadorSembrado, configurar, voxelesPersonaje,
} from '@greenborn/modelos-personajes';
import {
    VISTAS, voxelizarVistas, vistasDesdeVoxeles, partesAutomaticas, normalizarModeloVoxel,
    ponerVoxel, quitarVoxel, pintarVoxel, marcarParteVoxel, obtenerVoxel,
} from '@greenborn/modelos-personajes/generador';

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
    modelo: 'humanoide',   // 'humanoide' | 'voxel' | 'policia' | 'imagenes'
    variante: 0,           // índice: paleta (humanoide) o semilla (voxel/policía)
    anim: 'quieto',
    fase: 0,
    tMuerte: 0,
    actual: null,          // { root, modelo, partes, escalaPie, escalaAgachado, pieY, voxel }
    dims: { ancho: 12, profundidad: 8, alto: 32 },
    vistas: {},            // vistas cargadas (ImageData) por nombre
    voxeles: [],           // modelo voxel generado/editado
    editor: { capa: 0, herramienta: 'agregar', parte: 'body', color: '#e0a878' },
    editorSucio: true,
    needsRebuild: false,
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
function alturaVoxeles() {
    let maxZ = 0;
    for (const v of st.voxeles) if (v.z > maxZ) maxZ = v.z;
    return maxZ + 1 || 1;
}

function escalaPara(modelo, alto) {
    if (modelo === 'humanoide') return escalaParaAlto(alto);
    if (modelo === 'imagenes') return alto / alturaVoxeles();
    return escalaVoxelParaAlto(alto);
}

function etiquetaDe() {
    if (st.modelo === 'humanoide') return `Paleta ${st.variante + 1} de ${PALETAS_HUMANOIDE.length}`;
    if (st.modelo === 'imagenes') return `${st.voxeles.length} voxeles`;
    return `Semilla ${st.variante + 1}`;
}

function construirModelo(reiniciar = true) {
    if (st.actual) escena.remove(st.actual.root);

    const root = new THREE.Group();
    let modelo;
    let partes;
    if (st.modelo === 'humanoide') {
        const r = crearMuneco({ colores: PALETAS_HUMANOIDE[st.variante % PALETAS_HUMANOIDE.length] });
        modelo = r.group;
        partes = r.partes;
    } else if (st.modelo === 'imagenes') {
        if (st.voxeles.length) {
            const r = crearPersonajeVoxel({ vox: st.voxeles });
            modelo = r.group;
            partes = r.partes;
        } else {
            modelo = new THREE.Group();
            partes = Object.fromEntries(['body', 'legA', 'legB', 'armA', 'armB'].map(k => [k, new THREE.Object3D()]));
        }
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
    if (reiniciar) {
        st.fase = 0;
        st.tMuerte = 0;
    } else {
        st.tMuerte = 0;
    }
    etiquetaVariante.textContent = etiquetaDe();
    estado.classList.remove('error');
    estado.textContent = `${nombreModelo()} · ${etiquetaDe()}`;
    st.needsRebuild = false;
}

function nombreModelo() {
    if (st.modelo === 'humanoide') return 'Muñeco articulado';
    if (st.modelo === 'policia') return 'Policía voxel';
    if (st.modelo === 'imagenes') return 'Personaje desde imágenes';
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

// --- generador desde 6 imágenes y editor voxel ----------------------------
const seccionImagenes = document.getElementById('seccionImagenes');
const seccionEditor = document.getElementById('seccionEditor');
const controlesVariante = document.getElementById('controlesVariante');
const estadoImagenes = document.getElementById('estadoImagenes');
const estadoEditor = document.getElementById('estadoEditor');
const inputsVista = [...document.querySelectorAll('input[data-vista]')];
const dimAncho = document.getElementById('dimAncho');
const dimProfundidad = document.getElementById('dimProfundidad');
const dimAlto = document.getElementById('dimAlto');
const quitarFondo = document.getElementById('quitarFondo');
const editorLienzo = document.getElementById('editorLienzo');
const herramienta = document.getElementById('herramienta');
const parteEditor = document.getElementById('parteEditor');
const colorEditor = document.getElementById('colorEditor');
const capaLabel = document.getElementById('capaLabel');

const COLORES_PARTE = { body: '#555555', legA: '#1c7ed6', legB: '#0ca678', armA: '#e03131', armB: '#f59f00' };

function actualizarSecciones() {
    const esImagenes = st.modelo === 'imagenes';
    seccionImagenes.classList.toggle('oculto', !esImagenes);
    seccionEditor.classList.toggle('oculto', !esImagenes);
    controlesVariante.classList.toggle('oculto', esImagenes);
}

function leerDims() {
    const lim = (el, min, max, def) => {
        const n = Number.parseInt(el.value, 10);
        return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
    };
    return {
        ancho: lim(dimAncho, 2, 32, 12),
        profundidad: lim(dimProfundidad, 2, 32, 8),
        alto: lim(dimAlto, 4, 48, 32),
    };
}

function mensajeImagenes(texto, error = false) {
    estadoImagenes.classList.toggle('error', error);
    estadoImagenes.textContent = texto;
}

function mensajeEditor(texto, error = false) {
    estadoEditor.classList.toggle('error', error);
    estadoEditor.textContent = texto;
}

function imagenAVista(file) {
    return createImageBitmap(file).then(bmp => {
        const c = document.createElement('canvas');
        c.width = bmp.width; c.height = bmp.height;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(bmp, 0, 0);
        const img = ctx.getImageData(0, 0, c.width, c.height);
        bmp.close?.();
        return { ancho: c.width, alto: c.height, datos: img.data };
    });
}

async function alElegirImagen(e) {
    const input = e.target;
    const nombre = input.dataset.vista;
    const file = input.files && input.files[0];
    const span = document.querySelector(`[data-estado="${nombre}"]`);
    if (!file) return;
    try {
        st.vistas[nombre] = await imagenAVista(file);
        if (span) span.textContent = '✓';
        const cargadas = VISTAS.filter(v => st.vistas[v]).length;
        mensajeImagenes(`Vistas cargadas: ${cargadas}/6`);
        if (cargadas === 6) voxelizarDesdeVistas();
    } catch (err) {
        console.error(err);
        mensajeImagenes(`No se pudo leer la imagen ${nombre}.`, true);
    }
}

function voxelizarDesdeVistas() {
    const dims = leerDims();
    st.dims = dims;
    const vistas = {};
    for (const v of VISTAS) if (st.vistas[v]) vistas[v] = st.vistas[v];
    const opciones = { ...dims, fondo: quitarFondo.checked ? '#ffffff' : null };
    const brutos = voxelizarVistas(vistas, opciones);
    st.voxeles = normalizarModeloVoxel(partesAutomaticas(brutos));
    st.editor.capa = Math.min(st.editor.capa, dims.alto - 1);
    if (!st.voxeles.length) {
        mensajeImagenes('Las 6 vistas no comparten ningún voxel sólido. Revisá el fondo o las siluetas.', true);
    } else {
        mensajeImagenes(`${st.voxeles.length} voxeles generados (${dims.ancho}×${dims.profundidad}×${dims.alto}).`);
    }
    mensajeEditor(`${st.voxeles.length} voxeles · partes automáticas aplicadas.`);
    editorLienzo.width = 0;
    st.editorSucio = true;
    if (st.modelo === 'imagenes') construirModelo();
}

function cargarEjemplo() {
    const dims = leerDims();
    dimAncho.value = dims.ancho; dimProfundidad.value = dims.profundidad; dimAlto.value = dims.alto;
    st.dims = dims;
    const voxOriginal = voxelesPersonaje(personajeDesdeSemilla(3));
    st.vistas = vistasDesdeVoxeles(voxOriginal, dims);
    for (const input of inputsVista) {
        const span = document.querySelector(`[data-estado="${input.dataset.vista}"]`);
        if (span) span.textContent = 'ejemplo';
    }
    st.editor.capa = 0;
    st.voxeles = normalizarModeloVoxel(partesAutomaticas(voxelizarVistas(st.vistas, { ...dims, fondo: null })));
    mensajeImagenes(`Ejemplo cargado: ${st.voxeles.length} voxeles.`);
    mensajeEditor(`${st.voxeles.length} voxeles.`);
    editorLienzo.width = 0;
    st.editorSucio = true;
    if (st.modelo === 'imagenes') construirModelo();
}

function dibujarEditor() {
    if (st.modelo !== 'imagenes') return;
    const { ancho, profundidad, alto } = st.dims;
    const capa = Math.min(alto - 1, Math.max(0, st.editor.capa));
    st.editor.capa = capa;
    const celda = Math.max(10, Math.min(26, Math.floor(260 / Math.max(ancho, profundidad))));
    const w = ancho * celda, h = profundidad * celda;
    if (editorLienzo.width !== w || editorLienzo.height !== h) {
        editorLienzo.width = w; editorLienzo.height = h;
    }
    const ctx = editorLienzo.getContext('2d');
    ctx.fillStyle = '#f7f3ea';
    ctx.fillRect(0, 0, w, h);
    for (let fila = 0; fila < profundidad; fila++) {
        const y = profundidad - 1 - fila;
        for (let x = 0; x < ancho; x++) {
            const px = x * celda, py = fila * celda;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(px, py, celda, celda);
            ctx.strokeStyle = '#ddd5c2';
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 0.5, py + 0.5, celda - 1, celda - 1);
            const v = obtenerVoxel(st.voxeles, x, y, capa);
            if (!v) continue;
            ctx.fillStyle = v.c;
            ctx.fillRect(px + 1, py + 1, celda - 2, celda - 2);
            ctx.strokeStyle = COLORES_PARTE[v.parte] || COLORES_PARTE.body;
            ctx.lineWidth = Math.max(2, Math.floor(celda / 7));
            ctx.strokeRect(px + 2, py + 2, celda - 4, celda - 4);
        }
    }
    capaLabel.textContent = `Capa ${capa} / ${alto - 1}`;
    estadoEditor.textContent = `${st.voxeles.length} voxeles · herramienta: ${herramienta.options[herramienta.selectedIndex].textContent}`;
    st.editorSucio = false;
}

function celdaDesdeEvento(e) {
    const r = editorLienzo.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left) / r.width * st.dims.ancho);
    const fila = Math.floor((e.clientY - r.top) / r.height * st.dims.profundidad);
    if (x < 0 || x >= st.dims.ancho || fila < 0 || fila >= st.dims.profundidad) return null;
    return { x, y: st.dims.profundidad - 1 - fila };
}

let pintando = false;
let ultimaCelda = '';

function aplicarHerramienta(x, y) {
    const z = st.editor.capa;
    const k = `${x},${y},${z}`;
    if (k === ultimaCelda) return;
    ultimaCelda = k;
    const existe = obtenerVoxel(st.voxeles, x, y, z);
    let nuevos = st.voxeles;
    switch (st.editor.herramienta) {
        case 'agregar':
            if (!existe) nuevos = ponerVoxel(st.voxeles, { x, y, z, c: st.editor.color, parte: st.editor.parte });
            break;
        case 'quitar':
            if (existe) nuevos = quitarVoxel(st.voxeles, x, y, z);
            break;
        case 'pintar':
            if (existe) nuevos = pintarVoxel(st.voxeles, x, y, z, st.editor.color);
            break;
        case 'marcar':
            if (existe) nuevos = marcarParteVoxel(st.voxeles, x, y, z, st.editor.parte);
            break;
    }
    if (nuevos !== st.voxeles) {
        st.voxeles = nuevos;
        st.needsRebuild = true;
        st.editorSucio = true;
        if (st.modelo === 'imagenes') etiquetaVariante.textContent = etiquetaDe();
    }
}

editorLienzo.addEventListener('pointerdown', e => {
    if (st.modelo !== 'imagenes') return;
    const c = celdaDesdeEvento(e);
    if (!c) return;
    pintando = true;
    ultimaCelda = '';
    editorLienzo.setPointerCapture(e.pointerId);
    aplicarHerramienta(c.x, c.y);
});
editorLienzo.addEventListener('pointermove', e => {
    if (!pintando) return;
    const c = celdaDesdeEvento(e);
    if (c) aplicarHerramienta(c.x, c.y);
});
const terminarPintar = () => { pintando = false; ultimaCelda = ''; };
editorLienzo.addEventListener('pointerup', terminarPintar);
editorLienzo.addEventListener('pointercancel', terminarPintar);

for (const input of inputsVista) input.addEventListener('change', alElegirImagen);
document.getElementById('voxelizar').addEventListener('click', voxelizarDesdeVistas);
document.getElementById('cargarEjemplo').addEventListener('click', cargarEjemplo);
herramienta.addEventListener('change', () => { st.editor.herramienta = herramienta.value; st.editorSucio = true; });
parteEditor.addEventListener('change', () => { st.editor.parte = parteEditor.value; });
colorEditor.addEventListener('input', () => { st.editor.color = colorEditor.value; });
document.getElementById('capaMenos').addEventListener('click', () => {
    st.editor.capa = Math.max(0, st.editor.capa - 1); st.editorSucio = true;
});
document.getElementById('capaMas').addEventListener('click', () => {
    st.editor.capa = Math.min(st.dims.alto - 1, st.editor.capa + 1); st.editorSucio = true;
});
document.getElementById('partesAuto').addEventListener('click', () => {
    if (!st.voxeles.length) return;
    st.voxeles = normalizarModeloVoxel(partesAutomaticas(st.voxeles));
    st.needsRebuild = true;
    st.editorSucio = true;
});

// --- controles ------------------------------------------------------------
selModelo.addEventListener('change', () => {
    st.modelo = selModelo.value;
    st.variante = 0;
    actualizarSecciones();
    if (st.modelo === 'imagenes' && !st.voxeles.length && !Object.keys(st.vistas).length) {
        cargarEjemplo();
    } else {
        construirModelo();
    }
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
    if (st.needsRebuild && st.modelo === 'imagenes') {
        construirModelo(false);
    }
    animar(dt);
    if (st.editorSucio) dibujarEditor();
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
