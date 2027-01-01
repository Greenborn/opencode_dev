/**
 * Se ejecuta DENTRO de la página, antes que cualquier script de la animación.
 * Debe ser autocontenida: Playwright la serializa con toString().
 *
 * Reemplaza el tiempo del navegador (performance.now, Date, timers y
 * requestAnimationFrame) por un reloj virtual que solo avanza cuando el
 * grabador lo pide. Así cada cuadro corresponde a un instante exacto aunque
 * capturarlo tarde más que su duración.
 *
 * Con `porPasos` además expone `window.__grabadorReloj` (enganches para sonido y
 * estilos), espera las cargas pendientes antes de avanzar y cede una macrotarea
 * entre pasos. `epoca` fija el origen de `Date`.
 */
export function instalarReloj({ refresco, audio = false, porPasos = false, epoca }) {
  const FechaReal = Date;
  const ahoraReal = performance.now.bind(performance);
  const rafReal = window.requestAnimationFrame.bind(window);
  const temporizadorReal = window.setTimeout.bind(window);
  const limpiarTemporizadorReal = window.clearTimeout.bind(window);
  // Sonido retenido hasta que empiece la captura en vivo.
  let enVivo = false;
  const contextos = [];
  const medios = new Set();
  const MINIMO_EN_VIVO = 200;
  const inicioEpoch = epoca ?? FechaReal.now();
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
      medios.add(this);
      return Promise.resolve();
    };
  }

  const pausarReal = HTMLMediaElement.prototype.pause;
  function retenerMedios() {
    HTMLMediaElement.prototype.pause = function pause() {
      medios.delete(this);
      return pausarReal.call(this);
    };
    // `autoplay` no pasa por play(): se detiene al arrancar y se relanza con la captura.
    document.addEventListener('play', (evento) => {
      if (enVivo) return;
      pausarReal.call(evento.target);
      evento.target.currentTime = 0;
      medios.add(evento.target);
    }, true);
  }

  // Las animaciones CSS corren con el tiempo real: quedan pausadas durante la carga.
  let pausaCss = null;
  function retenerCss() {
    pausaCss = new CSSStyleSheet();
    pausaCss.replaceSync('*, *::before, *::after { animation-play-state: paused !important; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, pausaCss];
  }

  if (audio) {
    retenerAudio();
    retenerMedios();
    retenerCss();
  }

  const microtareas = async () => {
    for (let i = 0; i < 10; i += 1) await null;
  };

  // Reloj por pasos (`porPasos`).
  const ESPERA_PENDIENTES_MS = 5000;
  const pendientes = new Set();
  const enganches = { alAvanzar: [], antesDeCuadro: [], despuesDeCuadro: [], alComenzar: [] };
  let ultimoAvisado = -1;
  let ceder = microtareas;

  async function avisar(nombre, instante) {
    for (const fn of enganches[nombre]) {
      try {
        await fn(instante);
      } catch (error) {
        informar(error);
      }
    }
  }

  // Los enganches ven `ahora` ya actualizado y terminan antes de que corra la animación.
  async function avisarAvance(instante) {
    if (instante <= ultimoAvisado) return;
    ultimoAvisado = instante;
    await avisar('alAvanzar', instante);
  }

  async function esperarPendientes() {
    if (!pendientes.size) return;
    let corte;
    let vencido = false;
    const limite = new Promise((resolver) => {
      corte = temporizadorReal(() => {
        vencido = true;
        resolver();
      }, ESPERA_PENDIENTES_MS);
    });
    // Lo que continúa tras una carga puede pedir otra: se repite hasta que no quede ninguna.
    while (pendientes.size && !vencido) {
      await Promise.race([Promise.allSettled([...pendientes]), limite]);
      await ceder();
    }
    limpiarTemporizadorReal(corte);
    if (vencido && pendientes.size) {
      // Se abandonan: si no, cada paso siguiente volvería a esperar el tope entero.
      pendientes.clear();
      informar(new Error(`Una carga tardó más de ${ESPERA_PENDIENTES_MS} ms: la grabación sigue sin esperarla`));
    }
  }

  // Sigue una promesa sin ocultar su rechazo si la animación no lo atiende.
  const seguir = (promesa) => {
    pendientes.add(promesa);
    return promesa.finally(() => pendientes.delete(promesa));
  };

  function pendiente(promesa) {
    const seguida = Promise.resolve(promesa);
    pendientes.add(seguida);
    const quitar = () => pendientes.delete(seguida);
    seguida.then(quitar, quitar);
    return promesa;
  }

  function envolver(objeto, nombre) {
    const real = objeto?.[nombre];
    if (typeof real !== 'function') return;
    objeto[nombre] = function envuelta(...args) {
      return seguir(real.apply(this, args));
    };
  }

  function instalarPasos() {
    const canal = new MessageChannel();
    const enviar = canal.port2.postMessage.bind(canal.port2);
    const enEspera = [];
    canal.port1.onmessage = () => enEspera.shift()();
    ceder = () => new Promise((resolver) => {
      enEspera.push(resolver);
      enviar(null);
    });

    const fetchReal = window.fetch;
    window.fetch = (...args) => {
      const respuesta = fetchReal.apply(window, args);
      // Pendiente hasta leer el cuerpo de una copia. Un fallo le llega a la animación por `respuesta`.
      pendiente(respuesta.then((r) => r.clone().arrayBuffer()).catch(() => {}));
      return respuesta.then((r) => r);
    };
    for (const nombre of ['arrayBuffer', 'blob', 'bytes', 'formData', 'json', 'text']) {
      envolver(window.Response?.prototype, nombre);
    }
    envolver(window.BaseAudioContext?.prototype, 'decodeAudioData');
    envolver(window, 'createImageBitmap');
    envolver(window.HTMLImageElement?.prototype, 'decode');

    window.requestIdleCallback = (manejador, opciones) => {
      let restante = 50;
      // timeRemaining baja en cada consulta: con el reloj quieto, un bucle no terminaría.
      const plazo = { didTimeout: false, timeRemaining: () => Math.max(0, restante--) };
      const espera = Math.min(paso, Number(opciones?.timeout) || paso);
      return window.setTimeout(() => manejador(plazo), espera);
    };
    window.cancelIdleCallback = cancelarTemporizador;
    Object.defineProperty(document.timeline, 'currentTime', { configurable: true, get: () => ahora });

    const registrar = (nombre) => (fn) => {
      enganches[nombre].push(fn);
    };
    window.__grabadorReloj = Object.freeze({
      ahora: () => ahora,
      ahoraReal,
      alAvanzar: registrar('alAvanzar'),
      antesDeCuadro: registrar('antesDeCuadro'),
      despuesDeCuadro: registrar('despuesDeCuadro'),
      alComenzar: registrar('alComenzar'),
      pendiente,
    });
  }

  function proximoTemporizador(limite) {
    let elegido = null;
    for (const [id, t] of temporizadores) {
      if (t.vence <= limite && (!elegido || t.vence < elegido.t.vence)) elegido = { id, t };
    }
    return elegido;
  }

  async function ejecutarTemporizadores(limite) {
    for (;;) {
      if (porPasos) await esperarPendientes();
      const sig = proximoTemporizador(limite);
      if (!sig) return;
      const { id, t } = sig;
      ahora = Math.max(ahora, t.vence);
      if (porPasos) {
        await avisarAvance(ahora);
        // Un enganche puede haber disparado un evento que canceló el timer.
        if (!temporizadores.has(id)) continue;
      }
      if (t.repetir) t.vence = ahora + t.espera;
      else temporizadores.delete(id);
      try {
        if (typeof t.manejador === 'function') t.manejador.apply(window, t.args);
        else (0, eval)(String(t.manejador));
      } catch (error) {
        informar(error);
      }
      await ceder();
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
    await ceder();
  }

  // Devuelve false si cortó antes de llegar por superar `maximoRealMs` (solo por pasos).
  async function avanzarHasta(objetivo, maximoRealMs = Infinity) {
    const margen = 1e-6;
    const comienzo = ahoraReal();
    while (proximoTick * paso <= objetivo + margen) {
      const instante = proximoTick * paso;
      await ejecutarTemporizadores(instante);
      ahora = instante;
      proximoTick += 1;
      if (porPasos) {
        await avisarAvance(instante);
        await avisar('antesDeCuadro', instante);
      }
      await ejecutarCuadro();
      if (porPasos) {
        await avisar('despuesDeCuadro', instante);
        const faltan = proximoTick * paso <= objetivo + margen || instante + margen < objetivo;
        if (faltan && ahoraReal() - comienzo >= maximoRealMs) {
          await esperarPendientes();
          return false;
        }
      }
    }
    await ejecutarTemporizadores(objetivo);
    ahora = Math.max(ahora, objetivo);
    if (porPasos) {
      await avisarAvance(ahora);
      await avisar('despuesDeCuadro', ahora);
      await esperarPendientes();
    }
    return true;
  }

  function buscar(selector) {
    const elemento = document.querySelector(selector);
    if (!(elemento instanceof HTMLCanvasElement)) return null;
    return elemento.width > 0 && elemento.height > 0 ? elemento : null;
  }

  // Errores de las opciones, detectables solo dentro de la página.
  function comprobar(selector, fondo) {
    let elemento;
    try {
      elemento = document.querySelector(selector);
    } catch (error) {
      console.log(error.message);
      return `selector no es un selector CSS válido: "${selector}"`;
    }
    if (elemento && !(elemento instanceof HTMLCanvasElement)) {
      return `El selector "${selector}" no apunta a un elemento canvas`;
    }
    if (fondo && !CSS.supports('color', fondo)) return `fondo no es un color CSS válido: "${fondo}"`;
    return null;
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

  if (porPasos) instalarPasos();

  // Uso interno del grabador.
  window.__grabadorCanvasControl = {
    estado: ({ selector, fondo }) => {
      const invalido = comprobar(selector, fondo);
      return invalido ? { invalido } : { hayCanvas: Boolean(buscar(selector)), listo };
    },
    cargarFuentes: async () => {
      const fuentes = [...document.fonts];
      const resultados = await Promise.allSettled(fuentes.map((fuente) => fuente.load()));
      return resultados.flatMap((r, i) => (r.status === 'rejected' ? [`"${fuentes[i].family}": ${r.reason.message}`] : []));
    },
    avanzarUnTick: async () => {
      await avanzarHasta(proximoTick * paso);
    },
    // Por pasos: fija el instante cero de la grabación y lo devuelve.
    comenzarPorPasos: async () => {
      if (proximoTick === 0) await avanzarHasta(0);
      await avisar('alComenzar', ahora);
      await esperarPendientes();
      return ahora;
    },
    // Por pasos: puede volver antes de llegar a `instante`, para atender la cancelación.
    avanzarA: async (instante, { maximoRealMs } = {}) => {
      await avanzarHasta(instante, maximoRealMs);
      return { instante: ahora, terminada };
    },
    // Hace avanzar el reloj al ritmo real durante `duracion` ms, liberando el sonido.
    reproducir: async (duracion) => {
      if (proximoTick === 0) await avanzarHasta(0);
      const base = ahora;
      enVivo = true;
      document.adoptedStyleSheets = [...document.adoptedStyleSheets].filter((hoja) => hoja !== pausaCss);
      for (const animacion of document.getAnimations()) animacion.currentTime = 0;
      for (const elemento of document.querySelectorAll('audio, video')) {
        if (!elemento.paused) elemento.currentTime = 0;
      }
      for (const contexto of contextos) resumirReal.call(contexto).catch(informar);
      for (const elemento of medios) reproducirReal.call(elemento).catch(informar);
      // La captura solo emite cuadros cuando algo cambia: con la imagen quieta la pista
      // de video quedaría más corta que el audio. Este punto casi invisible evita eso.
      const latido = document.createElement('div');
      latido.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;z-index:2147483647;pointer-events:none;background:#808080';
      document.documentElement.append(latido);
      let par = false;
      const inicio = ahoraReal();
      let transcurrido = 0;
      // El mínimo evita una grabación vacía si terminar() se llamó durante la carga.
      const minimo = Math.min(MINIMO_EN_VIVO, duracion);
      while (transcurrido < duracion && (!terminada || transcurrido < minimo)) {
        await new Promise((resolver) => rafReal(resolver));
        par = !par;
        latido.style.opacity = par ? '0.01' : '0.02';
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
      // Primero opaco: un fondo semitransparente dejaría estela del cuadro anterior.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, salida.width, salida.height);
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
