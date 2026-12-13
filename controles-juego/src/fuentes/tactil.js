// Controles en pantalla (joysticks y botones) y gestos sobre el juego: mirar, pellizco y toque.
// Cada dedo queda asignado a un solo papel desde que apoya hasta que se levanta.
import { crearEscuchas, limitar, registrar, zonaMuerta } from '../util.js';

const TOQUE_PX = 12;    // un toque no se mueve más que esto
const TOQUE_MS = 500;   // ni dura más que esto
const RECORRIDO = 0.7;  // recorrido de la perilla, en radios de la base
export const MODOS_JOYSTICK = ['flotante', 'fijo'];
export const MODOS_MOSTRAR = ['auto', 'siempre', 'nunca'];

/** ¿El evento cayó en un control en pantalla o en interfaz del juego (botones, campos, [data-cj-ignorar])? */
export function esControlPropio(el) {
  return !!(el && el.closest && el.closest('.cj-joystick, .cj-girar, [data-cj-ignorar], button, a, input, select, textarea, label'));
}

/** Posición de la perilla (px) y vector de salida según el desplazamiento del dedo. Puro. */
export function calcularJoystick(ox, oy, radio, zm) {
  const m = Math.hypot(ox, oy);
  const k = m > radio ? radio / m : 1;
  const v = zonaMuerta(ox / radio, oy / radio, zm);
  return { px: ox * k, py: oy * k, x: v.x, y: v.y, m: v.m };
}

/** ¿(x, y) cae en la zona de captura de un joystick flotante? Mitad de su lado, en la parte de abajo. Puro. */
export function enZona(x, y, ancho, alto, lado, altoZona) {
  if (x < 0 || x > ancho || y > alto || y < alto * (1 - altoZona)) return false;
  return lado === 'izquierda' ? x < ancho / 2 : x >= ancho / 2;
}

export function crearTactil({ acciones, entrada, contenedor, opciones, habilitado, alUsar, emitir, visible }) {
  const { joysticks = [], botones = [], sensibilidad = 0.005, vibrar = true } = opciones;
  const escuchas = crearEscuchas();
  const capa = document.createElement('div');
  capa.className = 'cj-tactil';
  contenedor.append(capa);

  const dedos = new Map();   // pointerId -> { papel, x, y, x0, y0, t, palanca | boton }
  const miradas = Object.keys(acciones).filter(a => acciones[a].tipo === 'delta' && acciones[a].tactil);
  const zooms = Object.keys(acciones).filter(a => acciones[a].tipo === 'escala' && acciones[a].tactil);
  let puedeVibrar = vibrar && typeof navigator.vibrate === 'function';
  let distancia = 0;
  let toque = null;

  function pulso(ms) {
    if (puedeVibrar) navigator.vibrate(ms);
  }
  function local(e) {
    const r = contenedor.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, ancho: r.width, alto: r.height };
  }
  const libres = () => [...dedos.values()].filter(d => d.papel === 'libre');

  // ---------- Joysticks ----------
  const palancas = joysticks.map((def, i) => {
    const { accion, lado = 'izquierda', modo = 'flotante', zonaMuerta: zm = 0.18, altoZona = 0.65, accionTope, umbralTope = 0.95 } = def;
    if (acciones[accion]?.tipo !== 'vector') throw new Error(`joystick ${i}: "${accion}" no es una acción vector`);
    if (accionTope !== undefined && acciones[accionTope]?.tipo !== 'boton') throw new Error(`joystick ${i}: "${accionTope}" no es una acción boton`);
    if (!['izquierda', 'derecha'].includes(lado)) throw new Error(`joystick ${i}: lado inválido "${lado}"`);
    if (!MODOS_JOYSTICK.includes(modo)) throw new Error(`joystick ${i}: modo inválido "${modo}"`);
    const base = document.createElement('div');
    base.className = `cj-joystick cj-${lado}`;
    const perilla = document.createElement('div');
    perilla.className = 'cj-perilla';
    base.append(perilla);
    capa.append(base);
    const p = { base, modo, lado, altoZona, id: null };
    const fuente = 'joystick:' + i;
    let cx = 0, cy = 0, radio = 1;

    p.mover = (x, y) => {
      const v = calcularJoystick(x - cx, y - cy, radio, zm);
      perilla.style.transform = `translate(${v.px.toFixed(1)}px, ${v.py.toFixed(1)}px)`;
      entrada.fijarVector(fuente, accion, v.x, v.y);
      const tope = accionTope !== undefined && v.m >= umbralTope;
      base.classList.toggle('cj-tope', tope);
      if (accionTope !== undefined) entrada.fijarBoton(fuente, accionTope, tope);
    };
    p.empezar = (e, flota) => {
      if (p.id !== null) return false;
      p.id = e.pointerId;
      const l = local(e);
      const rb = base.offsetWidth / 2;
      radio = Math.max(1, rb * RECORRIDO);
      if (flota) {
        // La base aparece bajo el dedo, corrida lo justo para entrar entera.
        cx = limitar(l.x, rb, Math.max(rb, l.ancho - rb));
        cy = limitar(l.y, rb, Math.max(rb, l.alto - rb));
        Object.assign(base.style, { left: cx - rb + 'px', top: cy - rb + 'px', right: 'auto', bottom: 'auto' });
      } else {
        // Medida con decimales: offsetLeft redondea y dejaría el centro corrido.
        const c = contenedor.getBoundingClientRect(), r = base.getBoundingClientRect();
        cx = r.left - c.left + r.width / 2; cy = r.top - c.top + r.height / 2;
      }
      base.classList.add('cj-activo');
      dedos.set(e.pointerId, { papel: 'joystick', palanca: p });
      pulso(8);
      p.mover(l.x, l.y);
      return true;
    };
    p.soltar = () => {
      p.id = null;
      perilla.style.transform = '';
      base.removeAttribute('style');
      base.classList.remove('cj-activo', 'cj-tope');
      entrada.fijarVector(fuente, accion, 0, 0);
      if (accionTope !== undefined) entrada.fijarBoton(fuente, accionTope, false);
    };
    // Sobre la base también vale el mouse: permite probar en escritorio con mostrar: 'siempre'.
    escuchas.en(base, 'pointerdown', e => {
      if (!habilitado() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      if (e.pointerType !== 'mouse') alUsar();
      p.empezar(e, false);
    });
    return p;
  });

  // ---------- Botones ----------
  botones.forEach((def, i) => {
    const { accion, texto, etiqueta = texto, tamano = 64, posicion } = def;
    if (acciones[accion]?.tipo !== 'boton') throw new Error(`botón ${i}: "${accion}" no es una acción boton`);
    if (!texto) throw new Error(`botón ${i} (${accion}): falta "texto"`);
    if (!posicion || !Object.keys(posicion).length) throw new Error(`botón ${i} (${accion}): falta "posicion"`);
    const el = document.createElement('button');
    el.type = 'button';
    el.tabIndex = -1;
    el.className = 'cj-boton';
    if (acciones[accion].enPausa) el.classList.add('cj-en-pausa');
    el.textContent = texto;
    el.setAttribute('aria-label', etiqueta);
    el.style.width = el.style.height = `calc(${tamano}px * var(--cj-escala, 1))`;
    const LADOS = { izquierda: 'left', derecha: 'right', arriba: 'top', abajo: 'bottom' };
    for (const [lado, px] of Object.entries(posicion)) {
      const css = LADOS[lado];
      if (!css) throw new Error(`botón ${i} (${accion}): posición desconocida "${lado}"`);
      el.style[css] = `calc(${px}px * var(--cj-escala, 1) + env(safe-area-inset-${css}, 0px))`;
    }
    capa.append(el);
    const b = { el, soltar(id) { entrada.fijarBoton('boton:' + i + ':' + id, accion, false); el.classList.remove('cj-activo'); } };
    escuchas.en(el, 'pointerdown', e => {
      if (!habilitado(accion) || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      if (e.pointerType !== 'mouse') alUsar();
      dedos.set(e.pointerId, { papel: 'boton', boton: b });
      el.classList.add('cj-activo');
      pulso(12);
      entrada.fijarBoton('boton:' + i + ':' + e.pointerId, accion, true);
    });
    // Anula el click emulado: caería sobre lo que se abra debajo del dedo (por ejemplo, el menú de pausa).
    escuchas.en(el, 'touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  // ---------- Gestos sobre el juego ----------
  escuchas.en(contenedor, 'pointerdown', e => {
    if (!habilitado() || dedos.has(e.pointerId) || esControlPropio(e.target)) return;
    const esMouse = e.pointerType === 'mouse';
    if (!esMouse) alUsar();   // puede hacer visible la capa: va antes de buscar joystick
    const l = local(e);
    if (!esMouse && visible()) {
      const p = palancas.find(q => q.modo === 'flotante' && q.id === null && enZona(l.x, l.y, l.ancho, l.alto, q.lado, q.altoZona));
      if (p && p.empezar(e, true)) return;
    }
    if (esMouse && e.button !== 0) return;
    toque = libres().length === 0 ? { id: e.pointerId, x: l.x, y: l.y, t: performance.now() } : null;
    dedos.set(e.pointerId, { papel: 'libre', mouse: esMouse, x: e.clientX, y: e.clientY });
    distancia = 0;
  });
  escuchas.en(window, 'pointermove', e => {
    const d = dedos.get(e.pointerId);
    if (!d || d.papel === 'boton') return;
    const l = local(e);
    if (d.papel === 'joystick') { d.palanca.mover(l.x, l.y); return; }
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    if (toque && toque.id === e.pointerId && Math.hypot(l.x - toque.x, l.y - toque.y) > TOQUE_PX) toque = null;
    if (d.mouse) return;   // la mirada con mouse la maneja mouse.js
    const sueltos = libres();
    if (sueltos.length === 2 && zooms.length) {
      const nueva = Math.hypot(sueltos[0].x - sueltos[1].x, sueltos[0].y - sueltos[1].y);
      if (distancia > 0 && nueva > 0) zooms.forEach(a => entrada.multiplicarEscala(a, nueva / distancia));
      distancia = nueva;
      return;
    }
    if (sueltos[0] === d) miradas.forEach(a => entrada.sumarDelta(a, dx * sensibilidad, dy * sensibilidad));
  });
  function levantar(e) {
    const d = dedos.get(e.pointerId);
    if (!d) return;
    dedos.delete(e.pointerId);
    if (d.papel === 'joystick') d.palanca.soltar();
    else if (d.papel === 'boton') d.boton.soltar(e.pointerId);
    else {
      distancia = 0;
      if (toque && toque.id === e.pointerId) {
        const t = toque;
        toque = null;
        if (e.type === 'pointerup' && performance.now() - t.t < TOQUE_MS) emitir('toque', { x: t.x, y: t.y });
      }
    }
  }
  escuchas.en(window, 'pointerup', levantar);
  escuchas.en(window, 'pointercancel', levantar);
  // iOS: zoom de página con dos dedos.
  escuchas.en(contenedor, 'gesturestart', e => e.preventDefault(), { passive: false });

  function soltarTodo() {
    for (const [id, d] of dedos) {
      if (d.papel === 'joystick') d.palanca.soltar();
      if (d.papel === 'boton') d.boton.soltar(id);
    }
    dedos.clear();
    distancia = 0;
    toque = null;
  }

  return {
    capa,
    pintar() {
      const v = visible();
      if (!v && !capa.classList.contains('cj-oculto')) soltarTodo();
      capa.classList.toggle('cj-oculto', !v);
      capa.classList.toggle('cj-pausado', !habilitado());
    },
    fijarModoJoystick(modo) {
      if (!MODOS_JOYSTICK.includes(modo)) throw new Error(`modo de joystick inválido: "${modo}"`);
      palancas.forEach(p => { p.modo = modo; });
    },
    fijarVibracion(si) {
      puedeVibrar = si && typeof navigator.vibrate === 'function';
      if (si && !puedeVibrar) registrar('vibración', 'no soportada');
    },
    soltarTodo,
    destruir() { soltarTodo(); escuchas.quitarTodas(); capa.remove(); },
  };
}
