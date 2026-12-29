// Generador voxel a partir de 6 vistas ortogonales y edición de voxeles.
// Lógica pura, sin three.js ni DOM: se puede importar sola para probar.
//
// Convención de la grilla (igual que el personaje voxel del paquete):
//   x = ancho (0..ancho-1), y = profundidad (0..profundidad-1, frente en y máximo),
//   z = altura (0..alto-1, pies en z = 0).
// Vistas: frente (+y), atras (-y), derecha (+x), izquierda (-x), arriba (+z), abajo (-z).
// Cada vista es { ancho, alto, datos } como ImageData (RGBA, 4 bytes por pixel).
// Un voxel existe sólo si las 6 siluetas lo marcan como sólido (intersección/carving).

import { mezclar } from './color.js';

const HEX = /^#[0-9a-f]{6}$/i;

export const VISTAS = Object.freeze(['frente', 'atras', 'izquierda', 'derecha', 'arriba', 'abajo']);

/** Nombres de partes válidos (los mismos del rig voxel). */
export const PARTES_PERSONAJE = Object.freeze(['body', 'legA', 'legB', 'armA', 'armB']);

const clave = (x, y, z) => x + ',' + y + ',' + z;

function aHex(r, g, b) {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function colorDeHex(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Píxel (col, fila) de una vista reescalado a las dimensiones pedidas (`tw` × `th`).
 * Nearest neighbor para que las siluetas no se mezclen.
 */
function pixel(vista, col, fila, tw, th) {
    if (!vista || !vista.datos) return null;
    const sw = vista.ancho || 1, sh = vista.alto || 1;
    const sx = Math.min(sw - 1, Math.max(0, Math.floor((col + 0.5) * sw / tw)));
    const sy = Math.min(sh - 1, Math.max(0, Math.floor((fila + 0.5) * sh / th)));
    const i = (sy * sw + sx) * 4;
    const d = vista.datos;
    return { r: d[i], g: d[i + 1], b: d[i + 2], a: d[i + 3] };
}

function esSolido(px, opciones) {
    if (!px) return false;
    if (px.a <= (opciones.umbralAlfa ?? 16)) return false;
    const fondo = opciones.fondo;
    if (fondo && HEX.test(fondo)) {
        const [fr, fg, fb] = colorDeHex(fondo);
        const tol = opciones.toleranciaFondo ?? 24;
        if (Math.abs(px.r - fr) <= tol && Math.abs(px.g - fg) <= tol && Math.abs(px.b - fb) <= tol) return false;
    }
    return true;
}

function muestraVista(vistas, nombre, x, y, z, dims) {
    const { ancho, profundidad, alto } = dims;
    const v = vistas[nombre];
    switch (nombre) {
        case 'frente': return pixel(v, x, alto - 1 - z, ancho, alto);
        case 'atras': return pixel(v, ancho - 1 - x, alto - 1 - z, ancho, alto);
        case 'derecha': return pixel(v, y, alto - 1 - z, profundidad, alto);
        case 'izquierda': return pixel(v, profundidad - 1 - y, alto - 1 - z, profundidad, alto);
        case 'arriba': return pixel(v, x, profundidad - 1 - y, ancho, profundidad);
        case 'abajo': return pixel(v, ancho - 1 - x, profundidad - 1 - y, ancho, profundidad);
    }
    return null;
}

/**
 * Convierte 6 vistas ortogonales (RGBA) en voxeles [{ x, y, z, c }].
 * @param {object} vistas { frente, atras, izquierda, derecha, arriba, abajo }, cada una { ancho, alto, datos }.
 *   Una vista ausente/null no restringe el carving.
 * @param {object} [opciones]
 * @param {number} [opciones.ancho=12] ancho en voxeles (X)
 * @param {number} [opciones.profundidad=8] profundidad en voxeles (Y)
 * @param {number} [opciones.alto=32] alto en voxeles (Z)
 * @param {number} [opciones.umbralAlfa=16] alfa mínimo para considerar sólido un píxel
 * @param {string|null} [opciones.fondo=null] color de fondo a descartar, p. ej. '#ffffff'
 * @param {number} [opciones.toleranciaFondo=24] tolerancia por canal para `fondo`
 * @returns {{ x: number, y: number, z: number, c: string }[]}
 */
export function voxelizarVistas(vistas, opciones = {}) {
    const dims = {
        ancho: Math.max(1, Math.round(opciones.ancho ?? 12)),
        profundidad: Math.max(1, Math.round(opciones.profundidad ?? 8)),
        alto: Math.max(1, Math.round(opciones.alto ?? 32)),
    };
    const { ancho, profundidad, alto } = dims;
    const { frente, atras, izquierda, derecha, arriba, abajo } = vistas || {};
    const porVista = { frente, atras, izquierda, derecha, arriba, abajo };

    const ocupado = new Set();
    for (let z = 0; z < alto; z++) for (let y = 0; y < profundidad; y++) for (let x = 0; x < ancho; x++) {
        let solido = true;
        for (const nombre of VISTAS) {
            if (!porVista[nombre]) continue;
            const px = muestraVista(porVista, nombre, x, y, z, dims);
            if (!esSolido(px, opciones)) { solido = false; break; }
        }
        if (solido) ocupado.add(clave(x, y, z));
    }

    const out = [];
    for (let z = 0; z < alto; z++) for (let y = 0; y < profundidad; y++) for (let x = 0; x < ancho; x++) {
        if (!ocupado.has(clave(x, y, z))) continue;
        // Color: promedio de las caras expuestas de cada vista. Si está encerrado, frente.
        let r = 0, g = 0, b = 0, n = 0;
        const sumar = nombre => {
            const px = muestraVista(porVista, nombre, x, y, z, dims);
            if (!px) return;
            r += px.r; g += px.g; b += px.b; n++;
        };
        if (!ocupado.has(clave(x, y + 1, z))) sumar('frente');
        if (!ocupado.has(clave(x, y - 1, z))) sumar('atras');
        if (!ocupado.has(clave(x + 1, y, z))) sumar('derecha');
        if (!ocupado.has(clave(x - 1, y, z))) sumar('izquierda');
        if (!ocupado.has(clave(x, y, z + 1))) sumar('arriba');
        if (!ocupado.has(clave(x, y, z - 1))) sumar('abajo');
        if (!n) sumar('frente');
        const c = n ? aHex(r / n, g / n, b / n) : '#ffffff';
        out.push({ x, y, z, c });
    }
    return out;
}

/**
 * Proyecta voxeles a 6 vistas RGBA (útil para pruebas de ida y vuelta y para cargar un ejemplo).
 * Las siluetas y colores se escalan al tamaño pedido conservando la relación de aspecto de la caja.
 * @param {{x:number,y:number,z:number,c:string}[]} vox
 * @param {{ancho?:number,profundidad?:number,alto?:number}} [dims]
 * @returns {object} { frente, atras, izquierda, derecha, arriba, abajo } con { ancho, alto, datos }
 */
export function vistasDesdeVoxeles(vox, dims = {}) {
    const ancho = Math.max(1, Math.round(dims.ancho ?? 12));
    const profundidad = Math.max(1, Math.round(dims.profundidad ?? 8));
    const alto = Math.max(1, Math.round(dims.alto ?? 32));
    const lista = vox || [];
    if (!lista.length) {
        return Object.fromEntries(VISTAS.map(nombre => {
            const w = nombre === 'izquierda' || nombre === 'derecha' ? profundidad : ancho;
            const h = nombre === 'arriba' || nombre === 'abajo' ? profundidad : alto;
            return [nombre, { ancho: w, alto: h, datos: new Uint8ClampedArray(w * h * 4) }];
        }));
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const v of lista) {
        if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
        if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y;
        if (v.z < minZ) minZ = v.z; if (v.z > maxZ) maxZ = v.z;
    }
    const sx = maxX - minX + 1, sy = maxY - minY + 1, sz = maxZ - minZ + 1;
    const map = (valor, min, span, destino) => Math.min(destino - 1, Math.max(0, Math.floor((valor - min) / span * destino)));
    const mapa = new Map();
    for (const v of lista) {
        const ix = map(v.x, minX, sx, ancho);
        const iy = map(v.y, minY, sy, profundidad);
        const iz = map(v.z, minZ, sz, alto);
        mapa.set(clave(ix, iy, iz), v);
    }
    const medidas = {
        frente: [ancho, alto], atras: [ancho, alto],
        izquierda: [profundidad, alto], derecha: [profundidad, alto],
        arriba: [ancho, profundidad], abajo: [ancho, profundidad],
    };
    const salida = {};
    for (const nombre of VISTAS) {
        const [w, h] = medidas[nombre];
        salida[nombre] = { ancho: w, alto: h, datos: new Uint8ClampedArray(w * h * 4) };
    }
    const escribir = (nombre, col, fila, rgb, valor, mejor, prop) => {
        const t = salida[nombre];
        const i = fila * t.ancho + col;
        if (mejor.has(i) && !prop(valor, mejor.get(i))) return;
        mejor.set(i, valor);
        const p = i * 4;
        t.datos[p] = rgb[0]; t.datos[p + 1] = rgb[1]; t.datos[p + 2] = rgb[2]; t.datos[p + 3] = 255;
    };
    const mejorFrente = new Map(), mejorAtras = new Map(), mejorDer = new Map(), mejorIzq = new Map(), mejorArr = new Map(), mejorAb = new Map();
    for (const v of lista) {
        const ix = map(v.x, minX, sx, ancho);
        const iy = map(v.y, minY, sy, profundidad);
        const iz = map(v.z, minZ, sz, alto);
        const rgb = colorDeHex(HEX.test(v.c) ? v.c : '#ffffff');
        escribir('frente', ix, alto - 1 - iz, rgb, v.y, mejorFrente, (a, b) => a > b);
        escribir('atras', ancho - 1 - ix, alto - 1 - iz, rgb, v.y, mejorAtras, (a, b) => a < b);
        escribir('derecha', iy, alto - 1 - iz, rgb, v.x, mejorDer, (a, b) => a > b);
        escribir('izquierda', profundidad - 1 - iy, alto - 1 - iz, rgb, v.x, mejorIzq, (a, b) => a < b);
        escribir('arriba', ix, profundidad - 1 - iy, rgb, v.z, mejorArr, (a, b) => a > b);
        escribir('abajo', ancho - 1 - ix, profundidad - 1 - iy, rgb, v.z, mejorAb, (a, b) => a < b);
    }
    return salida;
}

/**
 * Demarca automáticamente las partes del cuerpo por zonas proporcionales:
 * piernas abajo (divididas por el centro), brazos a los costados en la zona media-alta, resto cuerpo.
 * Es una ayuda inicial: el editor permite corregir cualquier voxel.
 * @param {{x:number,y:number,z:number,c:string}[]} vox
 * @returns {{x:number,y:number,z:number,c:string,parte:string}[]}
 */
export function partesAutomaticas(vox) {
    if (!vox || !vox.length) return [];
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const v of vox) {
        if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
        if (v.z < minZ) minZ = v.z; if (v.z > maxZ) maxZ = v.z;
    }
    const ancho = maxX - minX + 1, alto = maxZ - minZ + 1;
    const cx = (minX + maxX) / 2;
    const bordeIzq = minX + ancho * 0.18, bordeDer = maxX + 1 - ancho * 0.18;
    return vox.map(v => {
        const h = (v.z - minZ + 0.5) / alto;
        let parte = 'body';
        if (h < 0.38) parte = v.x <= cx ? 'legA' : 'legB';
        else if (h >= 0.42 && h <= 0.80 && v.x < bordeIzq) parte = 'armA';
        else if (h >= 0.42 && h <= 0.80 && v.x >= bordeDer) parte = 'armB';
        return { ...v, parte };
    });
}

/** Normaliza el nombre de una parte (inválido -> 'body'). */
export function normalizarParte(parte) {
    return PARTES_PERSONAJE.includes(parte) ? parte : 'body';
}

/** Devuelve una copia del modelo con la parte asignada a cada voxel (si falta, 'body' o auto). */
export function normalizarModeloVoxel(vox, { auto = false } = {}) {
    const lista = auto && vox.some(v => !v.parte) ? partesAutomaticas(vox) : vox;
    return lista.map(v => ({ ...v, c: HEX.test(v.c) ? v.c : '#ffffff', parte: normalizarParte(v.parte) }));
}

/** Agrega un voxel o reemplaza el que ya existe en (x, y, z). Devuelve una lista nueva. */
export function ponerVoxel(vox, { x, y, z, c = '#ffffff', parte = 'body' }) {
    const nuevo = { x, y, z, c: HEX.test(c) ? c : '#ffffff', parte: normalizarParte(parte) };
    const out = vox.filter(v => !(v.x === x && v.y === y && v.z === z));
    out.push(nuevo);
    return out;
}

/** Quita el voxel de (x, y, z). Devuelve una lista nueva. */
export function quitarVoxel(vox, x, y, z) {
    return vox.filter(v => !(v.x === x && v.y === y && v.z === z));
}

/** Cambia el color del voxel de (x, y, z). Si no existe, devuelve la misma lista. */
export function pintarVoxel(vox, x, y, z, c) {
    if (!HEX.test(c)) return vox;
    return vox.map(v => (v.x === x && v.y === y && v.z === z) ? { ...v, c } : v);
}

/** Cambia la parte del voxel de (x, y, z). Si no existe, devuelve la misma lista. */
export function marcarParteVoxel(vox, x, y, z, parte) {
    const p = normalizarParte(parte);
    return vox.map(v => (v.x === x && v.y === y && v.z === z) ? { ...v, parte: p } : v);
}

/** Voxel en (x, y, z) o null. */
export function obtenerVoxel(vox, x, y, z) {
    return vox.find(v => v.x === x && v.y === y && v.z === z) || null;
}

/** Mezcla de colores auxiliar (re-exportada para consumidores del generador). */
export { mezclar };
