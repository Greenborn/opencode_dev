/**
 * Se ejecuta DENTRO de la página, antes que cualquier script de la animación.
 * Debe ser autocontenida: Playwright la serializa con toString().
 *
 * Reemplaza el tiempo del navegador (performance.now, Date, timers y
 * requestAnimationFrame) por un reloj virtual que solo avanza cuando el
 * grabador lo pide. Así cada cuadro corresponde a un instante exacto aunque
 * capturarlo tarde más que su duración.
 */
export function instalarReloj({ refresco, audio = false }) {
  const FechaReal = Date;
  const ahoraReal = performance.now.bind(performance);
  const rafReal = window.requestAnimationFrame.bind(window);
  // Sonido retenido hasta que empiece la captura en vivo.
  let enVivo = false;
  const contextos = [];
  const medios = [];
  const inicioEpoch = FechaReal.now();
  const paso = 1000 / refresco;
  const temporizadores = new Map();
  let cuadrosPedidos = new Map();
  let ahora = 0;
  let proximoTick = 0;
  let secuencia = 0;
  let listo = false;
  let terminada = false;
  let lienzo = null;
  let salida = null;

  const informar = (error) => window.reportError(error);

  performance.now = () => ahora;
  const fechaAhora = () => Math.floor(inicioEpoch + ahora);
  window.Date = new Proxy(FechaReal, {
    construct: (destino, args, nuevo) =>
      Reflect.construct(destino, args.length ? args : [fechaAhora()], nuevo),
    apply: () => new FechaReal(fechaAhora()).toString(),
    get: (destino, clave) => (clave === 'now' ? fechaAhora : Reflect.get(destino, clave)),
  });

  const programar = (repetir) => (manejador, demora, ...args) => {
    // Con demora mínima, un timer que se reprograma solo no bloquea el reloj.
    const espera = Math.max(repetir ? 4 : 1, Number(demora) || 0);
    secuencia += 1;
    temporizadores.set(secuencia, { manejador, args, espera, repetir, vence: ahora + espera });
    return secuencia;
  };
  const cancelarTemporizador = (id) => {
    temporizadores.delete(id);
  };
  window.setTimeout = programar(false);
  window.setInterval = programar(true);
  window.clearTimeout = cancelarTemporizador;
  window.clearInterval = cancelarTemporizador;
  window.requestAnimationFrame = (manejador) => {
    secuencia += 1;
    cuadrosPedidos.set(secuencia, manejador);
    return secuencia;
  };
  window.cancelAnimationFrame = (id) => {
    cuadrosPedidos.delete(id);
  };

  // Sin preserveDrawingBuffer, un canvas WebGL puede leerse vacío en los
  // cuadros en los que la animación no redibuja.
  const getContextReal = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function getContext(tipo, atributos) {
    if (tipo === 'webgl' || tipo === 'webgl2' || tipo === 'experimental-webgl') {
      return getContextReal.call(this, tipo, { ...atributos, preserveDrawingBuffer: true });
    }
    return getContextReal.call(this, tipo, atributos);
  };

  const AudioReal = window.AudioContext;
  const resumirReal = AudioReal?.prototype.resume;
  const reproducirReal = HTMLMediaElement.prototype.play;
  function retenerAudio() {
    if (!AudioReal) return;
    window.AudioContext = class extends AudioReal {
      constructor(...args) {
        super(...args);
        if (!enVivo) {
          contextos.push(this);
          this.suspend().catch(informar);
        }
      }

      // Sin efecto antes de empezar; no queda pendiente para no trabar a quien lo espere.
      resume() {
        return enVivo ? resumirReal.call(this) : Promise.resolve();
      }
    };
    window.webkitAudioContext = window.AudioContext;
    HTMLMediaElement.prototype.play = function play() {
      if (enVivo) return reproducirReal.call(this);
      medios.push(this);
      return Promise.resolve();
    };
  }
  if (audio) retenerAudio();

  const microtareas = async () => {
    for (let i = 0; i < 10; i += 1) await null;
  };

  function proximoTemporizador(limite) {
    let elegido = null;
    for (const [id, t] of temporizadores) {
      if (t.vence <= limite && (!elegido || t.vence < elegido.t.vence)) elegido = { id, t };
    }
    return elegido;
  }

  async function ejecutarTemporizadores(limite) {
    for (let sig = proximoTemporizador(limite); sig; sig = proximoTemporizador(limite)) {
      const { id, t } = sig;
      ahora = Math.max(ahora, t.vence);
      if (t.repetir) t.vence = ahora + t.espera;
      else temporizadores.delete(id);
      try {
        if (typeof t.manejador === 'function') t.manejador.apply(window, t.args);
        else (0, eval)(String(t.manejador));
      } catch (error) {
        informar(error);
      }
      await microtareas();
    }
  }

  async function ejecutarCuadro() {
    const lote = cuadrosPedidos;
    cuadrosPedidos = new Map();
    // Se recorre el Map vivo: cancelAnimationFrame dentro del lote debe surtir efecto.
    const cancelar = window.cancelAnimationFrame;
    window.cancelAnimationFrame = (id) => {
      lote.delete(id);
      cuadrosPedidos.delete(id);
    };
    for (const manejador of lote.values()) {
      try {
        manejador(ahora);
      } catch (error) {
        informar(error);
      }
    }
    window.cancelAnimationFrame = cancelar;
    await microtareas();
  }

  async function avanzarHasta(objetivo) {
    const margen = 1e-6;
    while (proximoTick * paso <= objetivo + margen) {
      const instante = proximoTick * paso;
      await ejecutarTemporizadores(instante);
      ahora = instante;
      proximoTick += 1;
      await ejecutarCuadro();
    }
    await ejecutarTemporizadores(objetivo);
    ahora = Math.max(ahora, objetivo);
  }

  function buscar(selector) {
    const elemento = document.querySelector(selector);
    if (!elemento) return null;
    if (!(elemento instanceof HTMLCanvasElement)) {
      throw new TypeError(`El selector "${selector}" no apunta a un elemento canvas`);
    }
    return elemento.width > 0 && elemento.height > 0 ? elemento : null;
  }

  function colorDeFondo(elemento) {
    for (let el = elemento; el; el = el.parentElement) {
      const color = getComputedStyle(el).backgroundColor;
      if (color && color !== 'transparent' && !/^rgba\(.*, 0\)$/.test(color)) return color;
    }
    return '#ffffff';
  }

  // API pública para la animación (opcional).
  window.__grabadorCanvas = Object.freeze({
    activo: true,
    listo: () => {
      listo = true;
    },
    terminar: () => {
      terminada = true;
    },
  });

  // Uso interno del grabador.
  window.__grabadorCanvasControl = {
    estado: (selector) => ({ hayCanvas: Boolean(buscar(selector)), listo }),
    avanzarUnTick: () => avanzarHasta(proximoTick * paso),
    // Hace avanzar el reloj al ritmo real durante `duracion` ms, liberando el sonido.
    reproducir: async (duracion) => {
      if (proximoTick === 0) await avanzarHasta(0);
      const base = ahora;
      enVivo = true;
      for (const animacion of document.getAnimations()) animacion.currentTime = 0;
      for (const elemento of document.querySelectorAll('audio, video')) {
        if (!elemento.paused) elemento.currentTime = 0;
      }
      for (const contexto of contextos) resumirReal.call(contexto).catch(informar);
      for (const elemento of medios) reproducirReal.call(elemento).catch(informar);
      const inicio = ahoraReal();
      let transcurrido = 0;
      while (transcurrido < duracion && !terminada) {
        await new Promise((resolver) => rafReal(resolver));
        transcurrido = ahoraReal() - inicio;
        const instante = base + transcurrido;
        await ejecutarTemporizadores(instante);
        ahora = Math.max(ahora, instante);
        // Si el servidor no da abasto se saltean cuadros en lugar de acumular atraso.
        proximoTick = Math.floor(ahora / paso) + 1;
        await ejecutarCuadro();
      }
      return Math.min(transcurrido, duracion);
    },
    preparar: async ({ selector, ladoMaximo, fondo }) => {
      if (proximoTick === 0) await avanzarHasta(0);
      lienzo = buscar(selector);
      if (!lienzo) return null;
      if (fondo && !CSS.supports('color', fondo)) throw new TypeError(`Color de fondo inválido: ${fondo}`);
      const escala = Math.min(1, ladoMaximo / Math.max(lienzo.width, lienzo.height));
      // H.264 y VP9 con yuv420p exigen dimensiones pares.
      const par = (n) => Math.max(2, Math.round((n * escala) / 2) * 2);
      salida = document.createElement('canvas');
      salida.width = par(lienzo.width);
      salida.height = par(lienzo.height);
      const ctx = salida.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingQuality = 'high';
      return {
        ancho: salida.width,
        alto: salida.height,
        inicio: ahora,
        fondo: fondo || colorDeFondo(lienzo),
      };
    },
    capturar: async ({ instante, selector, fondo }) => {
      await avanzarHasta(instante);
      if (!lienzo.isConnected) lienzo = buscar(selector) || lienzo;
      const ctx = salida.getContext('2d');
      ctx.fillStyle = fondo;
      ctx.fillRect(0, 0, salida.width, salida.height);
      if (lienzo.width > 0 && lienzo.height > 0) {
        ctx.drawImage(lienzo, 0, 0, salida.width, salida.height);
      }
      const url = salida.toDataURL('image/png');
      return { png: url.slice(url.indexOf(',') + 1), terminada };
    },
  };
}
