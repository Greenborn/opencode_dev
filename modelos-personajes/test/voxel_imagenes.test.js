import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
    VISTAS, voxelizarVistas, vistasDesdeVoxeles, partesAutomaticas, normalizarModeloVoxel,
    ponerVoxel, quitarVoxel, pintarVoxel, marcarParteVoxel, obtenerVoxel, normalizarParte,
    rigDesdeVoxeles, voxelesPersonaje, generadorSembrado, personajeAleatorio,
} from '../src/geometria/index.js';
import {
    crearPersonajeVoxel, animarCaminataVoxel, piezasVoxelRigidas,
} from '../src/three/voxel.js';
import * as generador from '../src/geometria/voxel_imagenes.js';

function vista(ancho, alto, rgb = [255, 0, 0], alfa = 255) {
    const datos = new Uint8ClampedArray(ancho * alto * 4);
    for (let i = 0; i < ancho * alto; i++) {
        datos[i * 4] = rgb[0]; datos[i * 4 + 1] = rgb[1]; datos[i * 4 + 2] = rgb[2]; datos[i * 4 + 3] = alfa;
    }
    return { ancho, alto, datos };
}

function seis(ancho, profundidad, alto, rgb) {
    return {
        frente: vista(ancho, alto, rgb), atras: vista(ancho, alto, rgb),
        izquierda: vista(profundidad, alto, rgb), derecha: vista(profundidad, alto, rgb),
        arriba: vista(ancho, profundidad, rgb), abajo: vista(ancho, profundidad, rgb),
    };
}

function quitarPixel(v, col, fila) {
    const i = (fila * v.ancho + col) * 4;
    v.datos[i + 3] = 0;
}

const norm = a => a.map(v => `${v.x},${v.y},${v.z}`).sort().join('|');

test('generador: se puede importar por separado sin three ni DOM', () => {
    assert.equal(typeof generador.voxelizarVistas, 'function');
    assert.deepEqual(Object.keys(generador).length > 0, true);
});

test('generador: 6 vistas llenas voxelizan una caja completa con dimensiones pedidas', () => {
    const vox = voxelizarVistas(seis(2, 3, 4), { ancho: 2, profundidad: 3, alto: 4 });
    assert.equal(vox.length, 2 * 3 * 4);
    assert.ok(vox.every(v => /^#[0-9a-f]{6}$/i.test(v.c)));
    assert.ok(vox.every(v => v.x >= 0 && v.x < 2 && v.y >= 0 && v.y < 3 && v.z >= 0 && v.z < 4));
});

test('generador: carving exige que las 6 siluetas marquen sólido', () => {
    const vistas = seis(2, 2, 2);
    quitarPixel(vistas.arriba, 0, 0);   // arriba: col=x=0, fila=prof-1-y=0 -> y=1
    const vox = voxelizarVistas(vistas, { ancho: 2, profundidad: 2, alto: 2 });
    assert.equal(vox.length, 6);
    assert.equal(obtenerVoxel(vox, 0, 1, 0), null);
    assert.equal(obtenerVoxel(vox, 0, 1, 1), null);
    assert.ok(obtenerVoxel(vox, 0, 0, 0));
});

test('generador: usa el color de las vistas y descarta fondo/alfa', () => {
    const vistas = seis(2, 2, 2, [255, 0, 0]);
    const vox = voxelizarVistas(vistas, { ancho: 2, profundidad: 2, alto: 2 });
    assert.ok(vox.every(v => v.c === '#ff0000'));
    const conFondo = seis(2, 2, 2, [255, 255, 255]);
    conFondo.frente.datos[0] = 10; // color distinto pero mismo blanco de fondo
    const vacio = voxelizarVistas(conFondo, { ancho: 2, profundidad: 2, alto: 2, fondo: '#ffffff' });
    assert.equal(vacio.length, 0);
});

test('generador: vistasDesdeVoxeles y vuelta conservan las posiciones ocupadas', () => {
    const caja = [];
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 3; z++) caja.push({ x, y, z, c: '#abcdef' });
    const dimsCaja = { ancho: 2, profundidad: 2, alto: 3 };
    const vistasCaja = vistasDesdeVoxeles(caja, dimsCaja);
    for (const nombre of VISTAS) assert.ok(vistasCaja[nombre].datos.some((x, i) => i % 4 === 3 && x > 0));
    assert.equal(norm(voxelizarVistas(vistasCaja, dimsCaja)), norm(caja));

    const base = personajeAleatorio(generadorSembrado(7));
    const vox = voxelesPersonaje(base);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const v of vox) {
        if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
        if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y;
        if (v.z < minZ) minZ = v.z; if (v.z > maxZ) maxZ = v.z;
    }
    const dims = { ancho: maxX - minX + 1, profundidad: maxY - minY + 1, alto: maxZ - minZ + 1 };
    const vistas = vistasDesdeVoxeles(vox, dims);
    for (const nombre of VISTAS) assert.ok(vistas[nombre].datos.some((x, i) => i % 4 === 3 && x > 0));
    const vuelta = new Set(voxelizarVistas(vistas, dims).map(v => `${v.x + minX},${v.y + minY},${v.z + minZ}`));
    assert.ok(vox.every(v => vuelta.has(`${v.x},${v.y},${v.z}`)));
    assert.ok(vuelta.size >= vox.length);
});

test('editor: agregar, quitar, pintar y marcar parte devuelven listas nuevas', () => {
    const a = ponerVoxel([], { x: 1, y: 2, z: 3, c: '#112233', parte: 'armA' });
    assert.equal(a.length, 1);
    assert.deepEqual(a[0], { x: 1, y: 2, z: 3, c: '#112233', parte: 'armA' });
    const b = pintarVoxel(a, 1, 2, 3, '#ff0000');
    assert.notEqual(b, a);
    assert.equal(a[0].c, '#112233');
    assert.equal(b[0].c, '#ff0000');
    const c = marcarParteVoxel(b, 1, 2, 3, 'legB');
    assert.equal(c[0].parte, 'legB');
    assert.equal(marcarParteVoxel(c, 1, 2, 3, 'invalida')[0].parte, 'body');
    const d = ponerVoxel(c, { x: 1, y: 2, z: 3, c: '#00ff00', parte: 'body' });
    assert.equal(d.length, 1);
    assert.equal(d[0].c, '#00ff00');
    const e = quitarVoxel(d, 1, 2, 3);
    assert.equal(e.length, 0);
    assert.equal(obtenerVoxel(e, 1, 2, 3), null);
    assert.equal(normalizarParte('nada'), 'body');
});

test('partes automáticas demarca piernas, brazos y cuerpo', () => {
    // muñeco de bloques: piernas abajo, torso al medio y brazos a los costados
    const vox = [];
    for (let z = 0; z < 10; z++) for (const x of [0, 1, 4, 5]) for (let y = 0; y < 2; y++) vox.push({ x, y, z, c: '#000000' });
    for (let z = 10; z < 24; z++) for (let x = 1; x < 5; x++) for (let y = 0; y < 2; y++) vox.push({ x, y, z, c: '#000000' });
    for (let z = 10; z < 19; z++) for (const x of [0, 5]) for (let y = 0; y < 2; y++) vox.push({ x, y, z, c: '#000000' });
    const marcado = normalizarModeloVoxel(partesAutomaticas(vox));
    const cuentas = {};
    for (const v of marcado) cuentas[v.parte] = (cuentas[v.parte] || 0) + 1;
    assert.ok(cuentas.legA > 0 && cuentas.legB > 0 && cuentas.armA > 0 && cuentas.armB > 0 && cuentas.body > 0);
});

test('rig explícito: pivotes calculados y animación de caminata sobre el modelo importado', () => {
    const vox = [
        { x: 0, y: 0, z: 0, c: '#ff0000', parte: 'legA' },
        { x: 1, y: 0, z: 0, c: '#ff0000', parte: 'legB' },
        { x: 0, y: 0, z: 1, c: '#00ff00', parte: 'body' },
        { x: -1, y: 0, z: 2, c: '#0000ff', parte: 'armA' },
        { x: 1, y: 0, z: 2, c: '#0000ff', parte: 'armB' },
    ];
    const rig = rigDesdeVoxeles(vox);
    assert.equal(rig.porParte.legA.length, 1);
    assert.equal(rig.porParte.body.length, 1);
    assert.ok(rig.pivotes.legA[1] > 0);

    const modelo = { vox, partes: null };
    const { group, partes } = crearPersonajeVoxel(modelo, { material: new THREE.MeshBasicMaterial() });
    assert.equal(group.children.length, 5);
    const piezas = piezasVoxelRigidas(modelo);
    assert.equal(piezas.geometrias.length, 5);
    assert.equal(piezasVoxelRigidas(modelo).geometrias[0], piezas.geometrias[0]);
    animarCaminataVoxel(partes, 0.9, 1);
    assert.notEqual(partes.legA.rotation.x, 0);
    assert.ok(partes.legA.rotation.x < 0 && partes.legB.rotation.x > 0);
});

test('rig explícito: partes ausentes quedan con geometría vacía válida', () => {
    const vox = [{ x: 0, y: 0, z: 0, c: '#ffffff', parte: 'body' }];
    const { group } = crearPersonajeVoxel({ vox }, { material: new THREE.MeshBasicMaterial() });
    assert.equal(group.children.length, 5);
    const { geometrias } = piezasVoxelRigidas({ vox });
    assert.equal(geometrias[0].attributes.position.count > 0, true);
    assert.equal(geometrias[1].attributes.position.count, 0);
});
