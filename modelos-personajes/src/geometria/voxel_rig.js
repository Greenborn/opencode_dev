// Rig del personaje voxel (lógica pura, apta para Worker): separa los voxels en cuerpo
// y cuatro extremidades con su pivote, como los huesos del muñeco articulado.
//
// Espacio del modelo: X = ancho (centrado), Y = altura (pies en 0), Z = profundidad (frente = +Z),
// igual que el muñeco articulado. Sin three.js: la geometría la arma src/three/voxel.js.

import { voxelesPersonaje } from './voxel.js';

/** Partes del rig, en orden fijo. */
export const PARTES_VOXEL = Object.freeze(['body', 'legA', 'legB', 'armA', 'armB']);

/** Alto del personaje en voxels (pies en 0, coronilla en 36). Para escalar: alto / ALTO_VOXEL. */
export const ALTO_VOXEL = 36;

// Pivotes en voxels, antes de centrar: [x, y, z]. z = altura: cadera 12, hombro 24.
const PIVOTE_VOXEL = { legA: [3, 4, 12], legB: [9, 4, 12], armA: [-1, 4, 24], armB: [13, 4, 24] };

/** Parte a la que pertenece un voxel (sobre las coordenadas originales, sin rotar). */
export function parteDeVoxel(v) {
    if (v.z <= 11 && v.x >= 0 && v.x < 12) return v.x < 6 ? 'legA' : 'legB';
    if (v.z >= 10 && v.z <= 23 && v.x < 0) return 'armA';
    if (v.z >= 10 && v.z <= 23 && v.x >= 12) return 'armB';
    return 'body';
}

/** Centro del personaje en voxels (promedio de los centros de voxel). */
export function marcoVoxel(vox) {
    let mx = 0, my = 0;
    for (const v of vox) { mx += v.x + 0.5; my += v.y + 0.5; }
    return { mx: mx / vox.length, my: my / vox.length };
}

/** Posición en el espacio del modelo del centro de un voxel. */
export function posModeloVoxel(v, marco) {
    return [v.x + 0.5 - marco.mx, v.z + 0.5, v.y + 0.5 - marco.my];
}

/** Pivote de cada parte en el espacio del modelo (cuerpo: origen). */
export function pivotesVoxel(vox) {
    const m = marcoVoxel(vox);
    const out = { body: [0, 0, 0] };
    for (const k of ['legA', 'legB', 'armA', 'armB']) {
        const [x, y, z] = PIVOTE_VOXEL[k];
        out[k] = [x - m.mx, z, y - m.my];
    }
    return out;
}

/**
 * Pivotes calculados a partir de la caja de cada parte (para modelos arbitrarios):
 * extremidad = centro X/Y de su caja y borde superior (cadera u hombro); cuerpo = origen.
 */
export function pivotesPorPartes(porParte, marco) {
    const out = { body: [0, 0, 0] };
    for (const k of ['legA', 'legB', 'armA', 'armB']) {
        const lista = porParte[k] || [];
        if (!lista.length) { out[k] = [0, 0, 0]; continue; }
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxZ = -Infinity;
        for (const v of lista) {
            if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
            if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y;
            if (v.z > maxZ) maxZ = v.z;
        }
        const cx = (minX + maxX + 1) / 2, cy = (minY + maxY + 1) / 2;
        out[k] = [cx - marco.mx, maxZ + 1, cy - marco.my];
    }
    return out;
}

/**
 * Ángulos (rad, sobre X) de cada parte en la caminata. Misma forma que animarCaminata del
 * muñeco articulado: piernas en contrafase, brazos en contrafase con su pierna, amplitud × fuerza.
 * El muñeco voxel no tiene rodillas ni codos.
 * `out` (opcional): objeto a reutilizar. Con cientos de personajes por cuadro evita crear
 * basura (y pausas del GC); se devuelve el mismo objeto, sobrescrito en cada llamada.
 */
export function angulosVoxelCaminata(fase, fuerza = 1, out = {}) {
    const s = Math.sin(fase) * fuerza;
    out.body = 0; out.legA = -s * 0.8; out.legB = s * 0.8; out.armA = s * 0.7; out.armB = -s * 0.7;
    return out;
}

/** Escala para que el personaje mida `alto` unidades. */
export function escalaVoxelParaAlto(alto) {
    return alto / ALTO_VOXEL;
}

/** Clave de caché de una cfg (sólo los campos que cambian la geometría). */
export function claveVoxel(cfg = {}) {
    return JSON.stringify([cfg.piel, cfg.pelo, cfg.pelocolor, cfg.remera, cfg.pantalon, cfg.calzado, cfg.policia === true]);
}

/** Voxels del personaje agrupados por parte, con el marco y los pivotes. */
export function rigVoxel(cfg = {}) {
    const vox = voxelesPersonaje(cfg);
    const marco = marcoVoxel(vox);
    const porParte = Object.fromEntries(PARTES_VOXEL.map(k => [k, []]));
    for (const v of vox) porParte[parteDeVoxel(v)].push(v);
    return { vox, marco, pivotes: pivotesVoxel(vox), porParte };
}

/** Clave de caché estable de un modelo voxel explícito (voxeles + partes). */
export function claveModeloVoxel(vox, partes = null) {
    const lista = (vox || []).map(v => {
        let p = v.parte;
        if (!p && partes) {
            if (typeof partes === 'function') p = partes(v);
            else if (typeof partes === 'object') p = partes[v.x + ',' + v.y + ',' + v.z];
        }
        return [v.x, v.y, v.z, v.c, p || 'body'];
    }).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    return 'm:' + JSON.stringify(lista);
}

/**
 * Rig a partir de voxeles explícitos (p. ej. generados desde imágenes o editados).
 * La parte de cada voxel sale de `v.parte` o del mapa/función `partes`; si falta, es 'body'.
 * Los pivotes se calculan de la caja de cada extremidad (pivotesPorPartes).
 */
export function rigDesdeVoxeles(vox, partes = null) {
    const lista = vox || [];
    const marco = marcoVoxel(lista);
    const porParte = Object.fromEntries(PARTES_VOXEL.map(k => [k, []]));
    for (const v of lista) {
        let p = v.parte;
        if (!p && partes) {
            if (typeof partes === 'function') p = partes(v);
            else if (typeof partes === 'object') p = partes[v.x + ',' + v.y + ',' + v.z];
        }
        if (!PARTES_VOXEL.includes(p)) p = 'body';
        porParte[p].push(v);
    }
    return { vox: lista, marco, pivotes: pivotesPorPartes(porParte, marco), porParte };
}
