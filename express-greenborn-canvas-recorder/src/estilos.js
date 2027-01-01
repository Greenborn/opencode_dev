/**
 * Se ejecuta DENTRO de la página, después de `instalarReloj` con `porPasos` y
 * antes que cualquier script de la animación. Debe ser autocontenida:
 * Playwright la serializa con toString().
 *
 * Hace que las animaciones CSS, las transiciones, las de WAAPI y las SMIL de SVG
 * sigan el reloj virtual: quedan pausadas y en cada paso se les fija el tiempo.
 * Hasta el instante cero no avanzan.
 */
export function instalarEstilos() {
  const reloj = window.__grabadorReloj;
  if (!reloj) return;

  const MARGEN = 1e-6;
  const ObservadorReal = window.ResizeObserver;
  const proto = window.Animation.prototype;
  const descriptorTiempo = Object.getOwnPropertyDescriptor(proto, 'currentTime');
  const real = {
    play: proto.play,
    pause: proto.pause,
    reverse: proto.reverse,
    cancel: proto.cancel,
    finish: proto.finish,
  };
  const leerTiempo = (animacion) => descriptorTiempo.get.call(animacion);
  const fijarTiempo = (animacion, valor) => descriptorTiempo.set.call(animacion, valor);

  // Estado por animación. `autor` es lo último que pidió la página (pause o play)
  // y, como en el navegador, prevalece sobre `animation-play-state`.
  const estados = new WeakMap();
  const svgs = new WeakMap();
  const raices = new Set();
  let comenzado = false;
  // Último instante del reloj: ahí nacieron las animaciones que todavía no se habían visto.
  let anterior = 0;

  // Durante la carga corren con el tiempo real: sin esto una corta podría terminar
  // (y desaparecer) antes del primer paso.
  const retencion = new CSSStyleSheet();
  retencion.replaceSync('*, *::before, *::after { animation-play-state: paused !important; }');
  const retener = (raiz) => {
    raiz.adoptedStyleSheets = [...raiz.adoptedStyleSheets, retencion];
  };
  const soltar = (raiz) => {
    raiz.adoptedStyleSheets = [...raiz.adoptedStyleSheets].filter((hoja) => hoja !== retencion);
  };
  retener(document);

  // SMIL no responde a esa hoja: cada SVG se pausa con su API apenas aparece.
  const pausarSvgReal = window.SVGSVGElement?.prototype.pauseAnimations;
  const pausarSvgs = (raiz) => {
    for (const svg of raiz.querySelectorAll('svg')) {
      if (svg instanceof window.SVGSVGElement) pausarSvgReal.call(svg);
    }
  };
  const observadorSvg = pausarSvgReal && new MutationObserver((cambios) => {
    for (const { target } of cambios) pausarSvgs(target);
  });
  const vigilarSvgs = (raiz) => observadorSvg?.observe(raiz, { childList: true, subtree: true });
  vigilarSvgs(document);

  const attachShadowReal = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function attachShadow(opciones) {
    const raiz = attachShadowReal.call(this, opciones);
    raices.add(new WeakRef(raiz));
    if (!comenzado) {
      retener(raiz);
      vigilarSvgs(raiz);
    }
    return raiz;
  };

  function* documentos() {
    yield document;
    for (const referencia of raices) {
      const raiz = referencia.deref();
      if (raiz) yield raiz;
      else raices.delete(referencia);
    }
  }

  function estado(animacion) {
    let e = estados.get(animacion);
    if (!e) {
      e = { pos: 0, ultimo: null, autor: null, fijado: false, terminada: false };
      estados.set(animacion, e);
    }
    return e;
  }

  // Lo que la página cambia entre pasos vale desde el instante actual.
  function tomar(animacion, e) {
    const tiempo = leerTiempo(animacion);
    if (typeof tiempo === 'number') e.pos = tiempo;
    e.fijado = true;
    if (e.ultimo !== null) e.ultimo = reloj.ahora();
  }

  function reanudar(nombre) {
    return function reanudada() {
      real[nombre].call(this);
      const e = estado(this);
      e.autor = 'running';
      e.terminada = false;
      tomar(this, e);
      real.pause.call(this);
      // Fijar el tiempo aplica también el sentido que haya cambiado reverse().
      fijarTiempo(this, e.pos);
    };
  }
  proto.play = reanudar('play');
  proto.reverse = reanudar('reverse');
  proto.pause = function pause() {
    real.pause.call(this);
    const e = estado(this);
    e.autor = 'paused';
    tomar(this, e);
  };
  proto.cancel = function cancel() {
    real.cancel.call(this);
    estados.delete(this);
  };
  proto.finish = function finish() {
    real.finish.call(this);
    estado(this).terminada = true;
  };
  Object.defineProperty(proto, 'currentTime', {
    ...descriptorTiempo,
    set(valor) {
      fijarTiempo(this, valor);
      if (valor === null) return;
      const e = estado(this);
      e.terminada = false;
      tomar(this, e);
      // Una animación ya terminada volvería a correr con el tiempo real.
      if (this.playState !== 'paused') {
        real.pause.call(this);
        fijarTiempo(this, e.pos);
      }
    },
  });

  function pausadaPorCss(animacion) {
    if (!window.CSSAnimation || !(animacion instanceof window.CSSAnimation)) return false;
    const { target, pseudoElement } = animacion.effect ?? {};
    if (!target) return false;
    const estilo = getComputedStyle(target, pseudoElement);
    const indice = estilo.animationName.split(', ').lastIndexOf(animacion.animationName);
    const valores = estilo.animationPlayState.split(', ');
    return indice >= 0 && valores[indice % valores.length] === 'paused';
  }

  // Devuelve true si cambió algo que pueda emitir eventos.
  function sincronizarAnimacion(animacion, ahora, avanzar) {
    // Las ligadas al desplazamiento no dependen del tiempo.
    if (animacion.timeline !== document.timeline) return false;
    const e = estado(animacion);
    let cambio = false;
    if (e.ultimo === null) {
      e.ultimo = anterior;
      if (!e.fijado) e.pos = 0;
      cambio = true;
    }
    if (e.terminada) return false;
    // Se pausa apenas se la ve; el resto se hace en los pasos.
    if (!avanzar && !cambio) return false;
    const velocidad = animacion.playbackRate;
    const corre = comenzado && (e.autor ? e.autor === 'running' : !pausadaPorCss(animacion));
    if (avanzar) {
      if (corre) e.pos += (ahora - e.ultimo) * velocidad;
      e.ultimo = ahora;
    }
    if (animacion.playState !== 'paused') real.pause.call(animacion);
    const fin = animacion.effect?.getComputedTiming().endTime ?? Infinity;
    const llego = velocidad > 0 ? e.pos >= fin - MARGEN : velocidad < 0 && e.pos <= MARGEN;
    if (avanzar && corre && llego) {
      e.terminada = true;
      real.finish.call(animacion);
      return true;
    }
    const actual = leerTiempo(animacion);
    // Fijarlo aun sin cambios completa la pausa pendiente.
    fijarTiempo(animacion, e.pos);
    return cambio || actual === null || Math.abs(actual - e.pos) > MARGEN;
  }

  const protoSvg = window.SVGSVGElement?.prototype;
  const svgReal = protoSvg && {
    pauseAnimations: protoSvg.pauseAnimations,
    unpauseAnimations: protoSvg.unpauseAnimations,
    setCurrentTime: protoSvg.setCurrentTime,
  };
  // `pos` en segundos.
  function estadoSvg(svg) {
    let e = svgs.get(svg);
    if (!e) {
      e = { pos: 0, ultimo: null, pausado: false, fijado: false };
      svgs.set(svg, e);
    }
    return e;
  }
  if (protoSvg) {
    const pausar = (pausado) => function cambiarPausa() {
      const e = estadoSvg(this);
      e.pausado = pausado;
      if (e.ultimo !== null) e.ultimo = reloj.ahora();
      svgReal.pauseAnimations.call(this);
    };
    protoSvg.pauseAnimations = pausar(true);
    protoSvg.unpauseAnimations = pausar(false);
    protoSvg.setCurrentTime = function setCurrentTime(segundos) {
      svgReal.setCurrentTime.call(this, segundos);
      const e = estadoSvg(this);
      e.pos = Number(segundos);
      e.fijado = true;
      if (e.ultimo !== null) e.ultimo = reloj.ahora();
    };
  }

  function sincronizarSvg(svg, ahora, avanzar) {
    const e = estadoSvg(svg);
    const nuevo = e.ultimo === null;
    if (nuevo) {
      e.ultimo = anterior;
      svgReal.pauseAnimations.call(svg);
    }
    if (!avanzar && !nuevo) return false;
    if (avanzar) {
      if (comenzado && !e.pausado) e.pos += (ahora - e.ultimo) / 1000;
      e.ultimo = ahora;
    }
    const cambio = Math.abs(svg.getCurrentTime() - e.pos) > MARGEN;
    if (cambio) svgReal.setCurrentTime.call(svg, e.pos);
    // Solo hace falta un cuadro real si tiene animaciones SMIL.
    return (cambio || nuevo) && Boolean(svg.querySelector('animate, animateTransform, animateMotion, set'));
  }

  function sincronizar(ahora, avanzar) {
    let cambio = false;
    for (const raiz of documentos()) {
      for (const animacion of raiz.getAnimations()) {
        if (sincronizarAnimacion(animacion, ahora, avanzar)) cambio = true;
      }
      if (!protoSvg) continue;
      for (const svg of raiz.querySelectorAll('svg')) {
        if (svg instanceof window.SVGSVGElement && !svg.ownerSVGElement && sincronizarSvg(svg, ahora, avanzar)) {
          cambio = true;
        }
      }
    }
    anterior = ahora;
    return cambio;
  }

  // Los eventos de animación se emiten al dibujar un cuadro. requestAnimationFrame
  // está virtualizado; la primera observación de un ResizeObserver llega justo
  // después de esos eventos.
  const cuadroReal = () => new Promise((resolver) => {
    const observador = new ObservadorReal(() => {
      observador.disconnect();
      resolver();
    });
    observador.observe(document.documentElement);
  });

  async function paso(ahora) {
    // Lo que arranque un manejador de eventos se atiende en el mismo paso.
    for (let vuelta = 0; vuelta < 3 && sincronizar(ahora, true); vuelta += 1) await cuadroReal();
  }

  // Solo pausa lo recién creado por timers, antes de que siga corriendo en tiempo real.
  // Lo que se ve por primera vez nació en el instante anterior a este.
  reloj.alAvanzar((ahora) => {
    sincronizar(anterior, false);
    anterior = ahora;
  });
  reloj.antesDeCuadro(paso);
  reloj.despuesDeCuadro(paso);
  reloj.alComenzar(async (ahora) => {
    // Lo que existía arranca en cero, salvo que la página haya fijado su tiempo.
    anterior = ahora;
    for (const raiz of documentos()) {
      for (const animacion of raiz.getAnimations()) {
        const e = estado(animacion);
        e.ultimo = ahora;
        if (!e.fijado) e.pos = 0;
      }
      for (const svg of raiz.querySelectorAll('svg')) {
        if (!(svg instanceof window.SVGSVGElement)) continue;
        const e = estadoSvg(svg);
        if (!e.fijado) e.pos = 0;
        if (e.ultimo !== null) e.ultimo = ahora;
      }
    }
    // Primero se pausan por API y recién después se libera la hoja.
    sincronizar(ahora, false);
    for (const raiz of documentos()) soltar(raiz);
    comenzado = true;
    // Desde acá los SVG nuevos se pausan al sincronizar cada paso.
    observadorSvg?.disconnect();
    await paso(ahora);
  });
}
