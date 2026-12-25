// Armazón de la demo: selector de escenarios, panel de opciones, HUD, pantalla, controles y bucle.
// Cada escenario vive en escenarios/<id>.js; lo común para armarlo está en comun/base.js.
import { crearMarco, WASD_Y_FLECHAS, BOTONES_GAMEPAD as G } from '@greenborn/controles-juego';
import { crearBucle } from '@greenborn/mapa-tiles/bucle';
import { ESCENARIOS } from './escenarios/index.js';
import { crearHud } from './hud.js';

const $ = id => document.getElementById(id);
const raiz = document.documentElement;

// ---------- Escenario pedido ----------
const parametros = new URLSearchParams(location.search);
const pedido = parametros.get('escenario');
const elegido = ESCENARIOS.find(e => e.id === pedido) ?? ESCENARIOS[0];
for (const e of ESCENARIOS) $('escenario').add(new Option(e.titulo, e.id, false, e === elegido));
// Recargar al cambiar garantiza que un escenario no deje memoria ni estado para el siguiente.
$('escenario').addEventListener('change', e => {
  parametros.set('escenario', e.target.value);
  location.assign(`?${parametros}`);
});
$('pTitulo').textContent = elegido.titulo;
$('pDescripcion').textContent = elegido.descripcion;
const { iniciar } = await elegido.cargar();

function mostrarPanel(visible) {
  $('panel').hidden = !visible;
  $('btnPanel').setAttribute('aria-expanded', String(visible));
}
$('btnPanel').addEventListener('click', () => mostrarPanel($('panel').hidden));
$('btnCerrar').addEventListener('click', () => mostrarPanel(false));

// ---------- Pantalla y controles ----------
const marco = crearMarco({
  contenedor: $('juego'),
  acciones: {
    mover: { tipo: 'vector', teclas: WASD_Y_FLECHAS, gamepad: 'izquierdo' },
    // Sensibilidad 1: el desplazamiento llega en píxeles, que es lo que usa la cámara del mapa.
    desplazar: { tipo: 'delta', mouse: true, tactil: true },
    zoom: { tipo: 'escala', mouse: true, tactil: true },
    saltar: { tipo: 'boton', teclas: ['Space'], gamepad: [G.A] },
  },
  mouse: { modo: 'arrastre', sensibilidad: 1 },
  // Mientras el escenario esté pendiente no hay nada que mover: sin joystick ni botones en pantalla.
  tactil: { ...(iniciar && elegido.tactil), sensibilidad: 1 },
  reanudarAlVolver: true,
});
const { controles, pantalla } = marco;
const lienzo = $('lienzo');
$('btnCompleta').hidden = !pantalla.soportaCompleta;
$('btnCompleta').addEventListener('click', () => pantalla.alternarCompleta());
pantalla.on('completa', ({ completa }) => { $('btnCompleta').textContent = completa ? 'Salir' : 'Completa'; });
$('btnHud').addEventListener('click', e => {
  $('hud').hidden = !$('hud').hidden;
  e.currentTarget.setAttribute('aria-expanded', String(!$('hud').hidden));
});

// ---------- Panel de opciones ----------
function elemento(etiqueta, propiedades) {
  return Object.assign(document.createElement(etiqueta), propiedades);
}

/** Controles nativos que un escenario agrega al panel. Devuelven el control creado. */
const opciones = {
  /**
   * @param {Object} o
   * @param {'rango'|'selector'|'casilla'|'boton'} o.tipo
   * @param {string} o.etiqueta
   * @param {*} [o.valor]  valor inicial (booleano en 'casilla')
   * @param {number} [o.minimo] @param {number} [o.maximo] @param {number} [o.paso]  solo 'rango'
   * @param {Array<string|{valor:string,texto:string}>} [o.lista]  solo 'selector'
   * @param {(valor:*)=>void} o.alCambiar  número en 'rango', texto en 'selector', booleano en 'casilla'
   */
  agregar({ tipo, etiqueta, valor, minimo, maximo, paso = 1, lista, alCambiar }) {
    if (typeof alCambiar !== 'function') throw new Error(`opciones.agregar: falta alCambiar (${etiqueta})`);
    let control;
    if (tipo === 'boton') {
      control = elemento('button', { type: 'button', textContent: etiqueta });
      control.addEventListener('click', () => alCambiar());
      $('opciones').append(control);
      return control;
    }
    const fila = elemento('label', { className: `opcion ${tipo}` });
    const texto = elemento('span', { textContent: etiqueta });
    if (tipo === 'selector') {
      control = elemento('select');
      for (const item of lista) {
        const { valor: v, texto: t } = typeof item === 'string' ? { valor: item, texto: item } : item;
        control.add(new Option(t, v, false, v === valor));
      }
      control.addEventListener('change', () => alCambiar(control.value));
      fila.append(texto, control);
    } else if (tipo === 'casilla') {
      control = elemento('input', { type: 'checkbox', checked: valor === true });
      control.addEventListener('change', () => alCambiar(control.checked));
      fila.append(control, texto);
    } else if (tipo === 'rango') {
      control = elemento('input', { type: 'range' });
      Object.assign(control, { min: minimo, max: maximo, step: paso });
      control.value = valor;
      const salida = elemento('output', { textContent: control.value });
      control.addEventListener('input', () => {
        salida.textContent = control.value;
        alCambiar(Number(control.value));
      });
      fila.append(texto, control, salida);
    } else {
      throw new Error(`opciones.agregar: tipo desconocido (${tipo})`);
    }
    $('opciones').append(fila);
    return control;
  },
  /** Línea de texto que el escenario actualiza (contadores, distancia...). @returns {(texto:string)=>void} */
  informe() {
    const linea = elemento('p', { className: 'informe' });
    $('opciones').append(linea);
    return texto => { if (linea.textContent !== texto) linea.textContent = texto; };
  },
};

// Intervalos entre cuadros, para la calidad adaptativa y el gráfico del HUD.
const oyentes = new Set();
const cuadros = {
  suscribir(fn) {
    oyentes.add(fn);
    return () => oyentes.delete(fn);
  },
};

// ---------- Escenario ----------
let escenario = null;
function informar(estado, texto, abrir) {
  raiz.dataset.estado = estado;
  $('pEstado').textContent = texto;
  mostrarPanel(abrir);
}
if (iniciar === null) {
  informar('pendiente', `Pendiente de implementar. Depende de las tareas ${elegido.tareas.join(', ')} de PLAN_MAPA_TILES.md. El mapa todavía no se dibuja.`, true);
} else {
  try {
    escenario = await iniciar({ lienzo, marco, controles, pantalla, contenedor: $('juego'), cuadros, opciones });
    // En pantallas chicas o con joystick el panel taparía el mapa: queda detrás del botón.
    informar('listo', elegido.ayuda, innerWidth >= 700 && innerHeight > 480 && !elegido.tactil);
  } catch (e) {
    console.error('[demo]', e);
    informar('error', e.message, true);
  }
}

// ---------- Bucle ----------
let anterior = 0, destino = null;
function medirCuadro(ahora) {
  const ms = ahora - anterior;
  anterior = ahora;
  // Al volver de una pestaña oculta el salto no es un cuadro lento.
  if (ms > 0 && ms < 250) {
    hud.registrar(ms);
    for (const fn of oyentes) fn(ms);
  }
  destino(ahora);
}

const bucle = crearBucle({
  actualizar(paso) {
    controles.actualizar(paso);
    if (escenario) escenario.actualizar(marco.pausado ? 0 : paso);
  },
  dibujar(ahora, alfa) {
    if (escenario) escenario.dibujar(ahora, alfa);
  },
  // Un escenario sin `hayCambios` se dibuja en todos los cuadros.
  hayCambios: () => escenario !== null && (escenario.hayCambios === undefined || escenario.hayCambios()),
  pedirCuadro(fn) {
    destino = fn;
    return requestAnimationFrame(medirCuadro);
  },
});
const { medidorCuadro, medidorCpu } = bucle;
const hud = crearHud({ medidorCuadro, medidorCpu, lienzo, controles });
setInterval(() => hud.actualizar(escenario ? escenario.metricas() : null), 500);
opciones.agregar({ tipo: 'casilla', etiqueta: 'Gráfico de tiempos de cuadro', valor: true, alCambiar: v => hud.verGrafico(v) });
bucle.iniciar();

// Solo para inspeccionar la demo desde la consola y desde las pruebas de navegador.
window.demo = {
  marco, medidorCuadro, medidorCpu, get escenario() { return escenario; },
  contexto: { lienzo, marco, controles, pantalla, contenedor: $('juego'), cuadros, opciones },
};
