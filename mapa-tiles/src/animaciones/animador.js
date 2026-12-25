import { ID_MAXIMO } from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';

// La tabla tiene una entrada por id posible y se sube a la GPU por filas de 256.
const ENTRADAS = ID_MAXIMO + 1;
const BITS_FILA = 8;
const FILAS = ENTRADAS >> BITS_FILA;

const esId = id => Number.isInteger(id) && id >= 1 && id <= ID_MAXIMO;

function validar(atlas) {
  if (!atlas || !Array.isArray(atlas.animaciones)) {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `crearAnimador necesita un atlas con el arreglo animaciones; recibió ${atlas}`);
  }
  const vistos = new Set();
  for (const a of atlas.animaciones) {
    if (!esId(a.id)) throw new ErrorMapaTiles('OPCION_INVALIDA', `animación con id inválido: ${a.id}`);
    if (vistos.has(a.id)) throw new ErrorMapaTiles('OPCION_INVALIDA', `hay más de una animación para el id ${a.id}`);
    vistos.add(a.id);
    if (!Array.isArray(a.cuadros) || a.cuadros.length === 0) {
      throw new ErrorMapaTiles('OPCION_INVALIDA', `la animación del id ${a.id} no tiene cuadros`);
    }
    for (const c of a.cuadros) {
      if (!esId(c.id)) throw new ErrorMapaTiles('OPCION_INVALIDA', `la animación del id ${a.id} tiene un cuadro con id inválido: ${c.id}`);
      if (!Number.isFinite(c.ms) || c.ms <= 0) {
        throw new ErrorMapaTiles('OPCION_INVALIDA', `la animación del id ${a.id} tiene un cuadro con duración inválida: ${c.ms}`);
      }
    }
  }
}

class Animador {
  constructor(animaciones) {
    const cantidad = animaciones.length;
    let cantidadCuadros = 0;
    for (const a of animaciones) cantidadCuadros += a.cuadros.length;

    const tabla = new Uint16Array(ENTRADAS);
    for (let id = 0; id < ENTRADAS; id++) tabla[id] = id;

    this.tabla = tabla;
    this.version = 0;
    this.filaDesde = FILAS;
    this.filaHasta = -1;
    this.proximoCambio = Infinity;

    // Datos aplanados: los cuadros de la animación a van de primero[a] a primero[a + 1] - 1.
    this.ids = new Uint16Array(cantidad);
    this.primero = new Int32Array(cantidad + 1);
    this.duracion = new Float64Array(cantidad);
    this.idCuadro = new Uint16Array(cantidadCuadros);
    this.finCuadro = new Float64Array(cantidadCuadros); // tiempo acumulado al terminar el cuadro
    // Instante desde el que vale la tabla actual. En un TypedArray para no asignar al escribirlo.
    this.desde = new Float64Array([Infinity]); // fuerza el cálculo de la primera llamada

    let k = 0;
    for (let a = 0; a < cantidad; a++) {
      const { id, cuadros } = animaciones[a];
      this.ids[a] = id;
      this.primero[a] = k;
      let total = 0;
      for (const c of cuadros) {
        total += c.ms;
        this.idCuadro[k] = c.id;
        this.finCuadro[k] = total;
        k++;
      }
      this.duracion[a] = total;
    }
    this.primero[cantidad] = k;
  }

  actualizar(ms) {
    // La ventana [desde, proximoCambio) también detecta un reloj que retrocede.
    if (ms < this.proximoCambio && ms >= this.desde[0]) return false;

    const { tabla, ids, primero, duracion, idCuadro, finCuadro } = this;
    let cambio = false;
    let inicio = -Infinity;
    let proximo = Infinity;
    for (let a = 0; a < ids.length; a++) {
      let c = primero[a];
      const ultimo = primero[a + 1] - 1;
      let visible = idCuadro[c];
      if (c !== ultimo) {
        let t = ms % duracion[a];
        if (t < 0) t += duracion[a];
        const base = c;
        while (c < ultimo && t >= finCuadro[c]) c++;
        visible = idCuadro[c];
        const comienzo = ms - t + (c === base ? 0 : finCuadro[c - 1]);
        const fin = ms - t + finCuadro[c];
        if (comienzo > inicio) inicio = comienzo;
        if (fin < proximo) proximo = fin;
      }
      const id = ids[a];
      if (tabla[id] !== visible) {
        tabla[id] = visible;
        const fila = id >> BITS_FILA;
        if (fila < this.filaDesde) this.filaDesde = fila;
        if (fila > this.filaHasta) this.filaHasta = fila;
        cambio = true;
      }
    }
    this.desde[0] = inicio;
    this.proximoCambio = proximo;
    if (cambio) this.version++;
    return cambio;
  }

  limpiarFilas() {
    this.filaDesde = FILAS;
    this.filaHasta = -1;
  }
}

/**
 * Tabla id -> id visible que lee el shader: animar un tile no toca los chunks. Contrato en PLAN_MAPA_TILES.md, tarea T05.
 *
 * Nace con el primer cuadro de cada animación (instante 0). `filaDesde` y `filaHasta` son las filas de 256 ids
 * modificadas desde el último `limpiarFilas()`, ambas inclusive; sin filas pendientes, `filaHasta < filaDesde`
 * (32 y -1). `actualizar(ms)` recibe tiempo absoluto y devuelve true si la tabla cambió.
 * `proximoCambio` es el instante del siguiente cambio de cuadro (`Infinity` si no hay ninguno).
 * @returns {{tabla:Uint16Array, version:number, filaDesde:number, filaHasta:number, proximoCambio:number, actualizar:(ms:number)=>boolean, limpiarFilas:()=>void}}
 */
export function crearAnimador({ atlas }) {
  validar(atlas);
  const animador = new Animador(atlas.animaciones);
  animador.actualizar(0);
  return animador;
}
