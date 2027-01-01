/**
 * Sonido por pasos: la animación suena dentro de un `OfflineAudioContext` que
 * avanza junto con el reloj virtual, así que no importa cuánto tarde cada tick.
 */
import { open } from 'node:fs/promises';

/**
 * Se ejecuta DENTRO de la página, antes que cualquier script de la animación y
 * después de `instalarReloj({ porPasos: true, audio: false })`. Debe ser
 * autocontenida: Playwright la serializa con toString().
 *
 * Con `dibujar: false` (pasada de sonido) no se ejecutan los dibujos WebGL.
 * `window.__grabadorSonido.extraer()` mezcla todo, envía el PCM (s16le, estéreo,
 * 48 kHz) por `window.__grabadorSonidoTrozo` y devuelve `{ muestras, hubo, avisos }`.
 */
export function instalarSonidoPorPasos({ duracionMs, dibujar = true }) {
  const reloj = window.__grabadorReloj;
  const avisos = [];
  const avisar = (texto) => {
    if (avisos.length < 20 && !avisos.includes(texto)) avisos.push(texto);
  };

  if (!dibujar) {
    const nada = () => {};
    const DIBUJOS = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced',
      'drawRangeElements', 'clear'];
    for (const clase of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      if (!clase) continue;
      for (const nombre of DIBUJOS) {
        if (nombre in clase.prototype) clase.prototype[nombre] = nada;
      }
      const getExtensionReal = clase.prototype.getExtension;
      clase.prototype.getExtension = function getExtension(nombre) {
        const extension = getExtensionReal.call(this, nombre);
        if (extension && /^ANGLE_instanced_arrays$/i.test(nombre)) {
          extension.drawArraysInstancedANGLE = nada;
          extension.drawElementsInstancedANGLE = nada;
        }
        return extension;
      };
    }
  }

  const Offline = window.OfflineAudioContext;
  if (!Offline) return;

  const FRECUENCIA = 48000;
  const CUANTO = 128;
  const MAXIMO_CONTEXTOS = 16;
  // Margen de largo para lo que el reloj avance esperando el canvas.
  const MARGEN_ESPERA_MS = 30_000;
  const suspenderReal = Offline.prototype.suspend;
  const reanudarReal = Offline.prototype.resume;
  const renderizarReal = Offline.prototype.startRendering;
  const decodificarReal = window.BaseAudioContext.prototype.decodeAudioData;
  const tiempoReal = Object.getOwnPropertyDescriptor(window.BaseAudioContext.prototype, 'currentTime').get;

  const canal = new MessageChannel();
  const enviar = canal.port2.postMessage.bind(canal.port2);
  const enEspera = [];
  canal.port1.onmessage = () => enEspera.shift()();
  // Deja despachar los `ended` que produjo el tramo recién calculado.
  const ceder = () => new Promise((resolver) => {
    enEspera.push(resolver);
    enviar(null);
  });

  const contextos = [];
  const datos = new WeakMap();
  const propios = new WeakSet();
  let inicio = null;
  let extrayendo = false;

  const cambiarEstado = (contexto, estado) => {
    datos.get(contexto).estado = estado;
    queueMicrotask(() => {
      const evento = new Event('statechange');
      propios.add(evento);
      contexto.dispatchEvent(evento);
    });
  };

  const abrirTramo = (contexto) => {
    const d = datos.get(contexto);
    d.tramo = { inicioVirtual: reloj.ahora(), inicioPropio: contexto.currentTime, largo: null };
    d.tramos.push(d.tramo);
  };

  const cerrarTramo = (contexto) => {
    const d = datos.get(contexto);
    if (!d.tramo) return;
    d.tramo.largo = contexto.currentTime - d.tramo.inicioPropio;
    d.tramo = null;
  };

  const restante = () => {
    const ahora = reloj.ahora();
    if (inicio !== null) return inicio + duracionMs - ahora + 100;
    return duracionMs + Math.max(0, MARGEN_ESPERA_MS - ahora);
  };

  class Contexto extends Offline {
    constructor(opciones = {}) {
      const frecuencia = Number(opciones?.sampleRate) || FRECUENCIA;
      const mudo = contextos.length >= MAXIMO_CONTEXTOS;
      const largo = mudo ? CUANTO : Math.max(CUANTO, Math.ceil((restante() / 1000) * frecuencia));
      super({ numberOfChannels: 2, length: largo, sampleRate: frecuencia });
      datos.set(this, { estado: 'running', mudo, tramos: [], tramo: null, render: null, reanudaciones: new Set() });
      // Los cambios de estado nativos ocurren en cada tick y no son de la animación.
      this.addEventListener('statechange', (evento) => {
        if (!propios.has(evento)) evento.stopImmediatePropagation();
      }, true);
      contextos.push(this);
      if (mudo) avisar(`Se admiten hasta ${MAXIMO_CONTEXTOS} contextos de audio: los demás quedan en silencio`);
      abrirTramo(this);
      cambiarEstado(this, 'running');
    }

    get state() {
      return datos.get(this).estado;
    }

    get currentTime() {
      const d = datos.get(this);
      if (!d?.mudo) return tiempoReal.call(this);
      return d.tramos.reduce(
        (suma, t) => suma + (t.largo ?? (reloj.ahora() - t.inicioVirtual) / 1000), 0
      );
    }

    get baseLatency() {
      return CUANTO / this.sampleRate;
    }

    get outputLatency() {
      return 0;
    }

    // Quien lo consulta para saber si es un contexto offline debe ver uno en vivo.
    get startRendering() {
      return undefined;
    }

    getOutputTimestamp() {
      return { contextTime: this.currentTime, performanceTime: performance.now() };
    }

    suspend() {
      const d = datos.get(this);
      if (d.estado === 'closed') return Promise.reject(new DOMException('El contexto está cerrado', 'InvalidStateError'));
      if (d.estado === 'running') {
        cerrarTramo(this);
        cambiarEstado(this, 'suspended');
      }
      return Promise.resolve();
    }

    resume() {
      const d = datos.get(this);
      if (d.estado === 'closed') return Promise.reject(new DOMException('El contexto está cerrado', 'InvalidStateError'));
      if (d.estado === 'suspended' && !extrayendo) {
        abrirTramo(this);
        cambiarEstado(this, 'running');
        for (const fn of d.reanudaciones) fn();
      }
      return Promise.resolve();
    }

    close() {
      const d = datos.get(this);
      if (d.estado === 'closed') return Promise.reject(new DOMException('El contexto está cerrado', 'InvalidStateError'));
      cerrarTramo(this);
      cambiarEstado(this, 'closed');
      return Promise.resolve();
    }

    createMediaElementSource(elemento) {
      const nodo = this.createGain();
      Object.defineProperty(nodo, 'mediaElement', { value: elemento });
      if (elemento instanceof HTMLAudioElement) conectarElemento(elemento, this, nodo);
      else avisar('<video> no sigue el reloj de la grabación');
      return nodo;
    }

    createMediaStreamSource() {
      avisar('createMediaStreamSource no se admite: queda en silencio');
      return this.createGain();
    }

    createMediaStreamTrackSource() {
      avisar('createMediaStreamTrackSource no se admite: queda en silencio');
      return this.createGain();
    }

    createMediaStreamDestination() {
      avisar('createMediaStreamDestination no se admite');
      const nodo = this.createGain();
      Object.defineProperty(nodo, 'stream', { value: new MediaStream() });
      return nodo;
    }
  }

  window.AudioContext = Contexto;
  window.webkitAudioContext = Contexto;

  // Calcula el sonido de un contexto hasta el instante virtual dado.
  async function avanzar(contexto, instante) {
    const d = datos.get(contexto);
    if (d.mudo || d.estado !== 'running') return;
    const { inicioPropio, inicioVirtual } = d.tramo;
    const objetivo = inicioPropio + (instante - inicioVirtual) / 1000;
    // Múltiplo de 128 anterior, con tolerancia para el error de coma flotante.
    const cuantos = Math.floor((objetivo * contexto.sampleRate) / CUANTO + 1e-6);
    const actuales = Math.round(contexto.currentTime * contexto.sampleRate) / CUANTO;
    if (cuantos <= actuales) return;
    if (cuantos * CUANTO >= contexto.length) {
      if (contexto.currentTime * contexto.sampleRate < contexto.length) {
        if (instante < (inicio ?? 0) + duracionMs) avisar('Un contexto de audio quedó sin largo: parte del sonido falta');
        await terminar(contexto);
      }
      return;
    }
    // Chromium redondea hacia arriba al cuanto: se pide medio cuanto antes.
    const detenido = suspenderReal.call(contexto, (cuantos * CUANTO - CUANTO / 2) / contexto.sampleRate);
    if (d.render) reanudarReal.call(contexto).catch((error) => window.reportError(error));
    else d.render = renderizarReal.call(contexto);
    await detenido;
  }

  async function terminar(contexto) {
    const d = datos.get(contexto);
    if (!d.render) d.render = renderizarReal.call(contexto);
    else if (!d.terminado) reanudarReal.call(contexto).catch((error) => window.reportError(error));
    d.terminado = true;
    return d.render;
  }

  // ---- <audio> y new Audio(): se reproducen con un AudioBufferSourceNode ----

  const proto = HTMLAudioElement.prototype;
  const medio = HTMLMediaElement.prototype;
  const nativo = (nombre) => Object.getOwnPropertyDescriptor(medio, nombre);
  const elementos = [];
  const estados = new WeakMap();
  let decodificador = null;
  let contextoMedios = null;

  const urlDe = (el) => {
    const fuente = el.getAttribute('src') ?? el.querySelector('source[src]')?.getAttribute('src');
    return fuente ? new URL(fuente, document.baseURI).href : '';
  };

  const emitir = (el, ...nombres) => queueMicrotask(() => {
    for (const nombre of nombres) el.dispatchEvent(new Event(nombre));
  });

  function estadoDe(el) {
    let e = estados.get(el);
    if (!e) {
      e = {
        url: '', buffer: null, carga: null, sonando: false, terminado: false, posicion: 0, ancla: 0,
        fuente: null, ganancia: null, contexto: null, entrada: null, ultimoAviso: 0, autoplay: false,
      };
      estados.set(el, e);
      elementos.push(el);
    }
    return e;
  }

  const duracionDe = (e) => (e.buffer ? e.buffer.duration : NaN);

  function posicionDe(el) {
    const e = estadoDe(el);
    let posicion = e.posicion;
    if (e.sonando) posicion += ((reloj.ahora() - e.ancla) / 1000) * el.playbackRate;
    if (!e.buffer) return posicion;
    if (el.loop && e.sonando) return posicion % e.buffer.duration;
    return Math.min(posicion, e.buffer.duration);
  }

  function reanclar(el) {
    const e = estadoDe(el);
    e.posicion = posicionDe(el);
    e.ancla = reloj.ahora();
  }

  function cortarFuente(e) {
    if (!e.fuente) return;
    e.fuente.stop(e.contexto.currentTime);
    e.fuente = null;
  }

  function aplicarVolumen(el) {
    const e = estadoDe(el);
    e.ganancia?.gain.setValueAtTime(el.muted ? 0 : el.volume, e.contexto.currentTime);
  }

  function sonar(el) {
    const e = estadoDe(el);
    cortarFuente(e);
    if (!e.sonando || !e.buffer) return;
    if (!e.contexto) {
      contextoMedios ||= new Contexto();
      e.contexto = contextoMedios;
    }
    if (!e.ganancia) {
      e.ganancia = e.contexto.createGain();
      e.ganancia.connect(e.entrada || e.contexto.destination);
      datos.get(e.contexto).reanudaciones.add(() => sonar(el));
    }
    aplicarVolumen(el);
    const posicion = posicionDe(el);
    if (!el.loop && posicion >= e.buffer.duration) return;
    const fuente = e.contexto.createBufferSource();
    fuente.buffer = e.buffer;
    fuente.loop = el.loop;
    fuente.playbackRate.value = el.playbackRate;
    fuente.connect(e.ganancia);
    fuente.start(e.contexto.currentTime, posicion);
    e.fuente = fuente;
  }

  function conectarElemento(el, contexto, entrada) {
    const e = estadoDe(el);
    cortarFuente(e);
    e.ganancia?.disconnect();
    e.ganancia = null;
    e.contexto = contexto;
    e.entrada = entrada;
    sonar(el);
  }

  // Trae y decodifica la fuente actual; el reloj espera hasta que termine.
  function cargar(el) {
    const e = estadoDe(el);
    const url = urlDe(el);
    if (url === e.url) return e.carga;
    cortarFuente(e);
    if (e.url) {
      e.sonando = false;
      e.posicion = 0;
    }
    e.url = url;
    e.buffer = null;
    e.terminado = false;
    e.carga = null;
    if (!url) return null;
    decodificador ||= new Offline(2, 1, FRECUENCIA);
    e.carga = reloj.pendiente(fetch(url)
      .then((respuesta) => {
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
        return respuesta.arrayBuffer();
      })
      .then((bytes) => decodificarReal.call(decodificador, bytes))
      .then((buffer) => {
        if (e.url !== url) return false;
        e.buffer = buffer;
        emitir(el, 'durationchange');
        sonar(el);
        return true;
      })
      .catch((error) => {
        avisar(`No se pudo decodificar el audio "${url.slice(0, 120)}": ${error.message}`);
        if (e.url === url) e.sonando = false;
        return false;
      }));
    // Los eventos nativos de carga también deben llegar antes del tick siguiente.
    if (el.readyState < 4 && el.preload !== 'none') {
      reloj.pendiente(new Promise((resolver) => {
        for (const nombre of ['canplaythrough', 'error', 'emptied']) {
          el.addEventListener(nombre, resolver, { once: true });
        }
      }));
    }
    return e.carga;
  }

  proto.play = function play() {
    const e = estadoDe(this);
    const carga = cargar(this);
    if (!carga) return Promise.reject(new DOMException('El elemento no tiene una fuente', 'NotSupportedError'));
    if (!e.sonando) {
      if (e.terminado) e.posicion = 0;
      e.terminado = false;
      e.sonando = true;
      e.ancla = reloj.ahora();
      e.ultimoAviso = reloj.ahora();
      emitir(this, 'play', 'playing');
      sonar(this);
    }
    return carga.then((ok) => {
      if (!ok) throw new DOMException('No se pudo decodificar el audio', 'NotSupportedError');
    });
  };

  proto.pause = function pause() {
    const e = estadoDe(this);
    e.autoplay = false;
    if (!e.sonando) return;
    reanclar(this);
    e.sonando = false;
    cortarFuente(e);
    emitir(this, 'timeupdate', 'pause');
  };

  proto.load = function load() {
    const e = estadoDe(this);
    e.url = '';
    e.sonando = false;
    e.posicion = 0;
    cortarFuente(e);
    medio.load.call(this);
    cargar(this);
  };

  const definir = (nombre, get, set) => Object.defineProperty(proto, nombre, {
    configurable: true, enumerable: true, get, ...(set ? { set } : {}),
  });
  const alterar = (nombre, despues, antes) => {
    const real = nativo(nombre);
    definir(nombre, function obtener() {
      return real.get.call(this);
    }, function fijar(valor) {
      antes?.(this);
      real.set.call(this, valor);
      despues(this);
    });
  };

  definir('paused', function paused() {
    return !estadoDe(this).sonando;
  });
  definir('ended', function ended() {
    return estadoDe(this).terminado;
  });
  definir('duration', function duration() {
    return duracionDe(estadoDe(this));
  });
  definir('currentTime', function obtener() {
    return posicionDe(this);
  }, function fijar(valor) {
    const e = estadoDe(this);
    const tope = e.buffer ? e.buffer.duration : Infinity;
    e.posicion = Math.min(tope, Math.max(0, Number(valor) || 0));
    e.ancla = reloj.ahora();
    e.terminado = false;
    sonar(this);
    emitir(this, 'seeking', 'timeupdate', 'seeked');
  });
  alterar('volume', aplicarVolumen);
  alterar('muted', aplicarVolumen);
  // La posición acumulada se fija con la velocidad anterior.
  alterar('playbackRate', sonar, reanclar);
  alterar('loop', sonar, reanclar);
  alterar('src', cargar);

  // `autoplay` arrancaría en tiempo real: se quita el atributo y se reproduce acá.
  function autoreproducir(el) {
    const e = estadoDe(el);
    e.autoplay = true;
    const carga = cargar(el);
    carga?.then(() => {
      if (e.autoplay) el.play().catch((error) => avisar(`autoplay: ${error.message}`));
    });
  }
  const quitarAutoplay = (el) => {
    el.removeAttribute('autoplay');
    autoreproducir(el);
  };
  definir('autoplay', function obtener() {
    return estadoDe(this).autoplay;
  }, function fijar(valor) {
    if (valor) autoreproducir(this);
    else estadoDe(this).autoplay = false;
  });
  proto.setAttribute = function setAttribute(nombre, valor) {
    const clave = String(nombre).toLowerCase();
    if (clave === 'autoplay') return autoreproducir(this);
    Element.prototype.setAttribute.call(this, nombre, valor);
    if (clave === 'src') cargar(this);
    return undefined;
  };

  const AudioNativo = window.Audio;
  window.Audio = function Audio(src) {
    const el = new AudioNativo();
    el.preload = 'auto';
    if (src !== undefined) el.src = src;
    return el;
  };
  window.Audio.prototype = proto;

  const revisar = (nodo) => {
    if (!(nodo instanceof Element)) return;
    const audios = [...nodo.querySelectorAll('audio')];
    if (nodo instanceof HTMLAudioElement) audios.push(nodo);
    if (nodo.parentElement instanceof HTMLAudioElement) audios.push(nodo.parentElement);
    for (const el of audios) {
      if (el.hasAttribute('autoplay')) quitarAutoplay(el);
      else cargar(el);
    }
    if (nodo instanceof HTMLVideoElement || nodo.querySelector('video')) avisar('<video> no sigue el reloj de la grabación');
  };
  new MutationObserver((cambios) => {
    for (const cambio of cambios) cambio.addedNodes.forEach(revisar);
  }).observe(document, { childList: true, subtree: true });

  function actualizarElementos() {
    const ahora = reloj.ahora();
    for (const el of elementos) {
      const e = estados.get(el);
      if (!e.sonando || !e.buffer) continue;
      const bruto = e.posicion + ((ahora - e.ancla) / 1000) * el.playbackRate;
      const eventos = [];
      if (!el.loop && bruto >= e.buffer.duration - 1e-9) {
        e.posicion = e.buffer.duration;
        e.sonando = false;
        e.terminado = true;
        e.fuente = null;
        eventos.push('timeupdate', 'pause', 'ended');
      } else if (ahora - e.ultimoAviso >= 250) {
        e.ultimoAviso = ahora;
        eventos.push('timeupdate');
      }
      for (const nombre of eventos) el.dispatchEvent(new Event(nombre));
    }
  }

  reloj.alAvanzar(async (instante) => {
    for (const contexto of contextos) await avanzar(contexto, instante);
    await ceder();
    await ceder();
    actualizarElementos();
  });
  reloj.alComenzar((instante) => {
    inicio = instante;
  });

  const aBase64 = (bytes) => {
    let texto = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      texto += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(texto);
  };

  async function extraer() {
    extrayendo = true;
    if (document.querySelector('video')) avisar('<video> no sigue el reloj de la grabación');
    const desde = inicio ?? 0;
    const muestras = Math.max(0, Math.round(Math.min(duracionMs, reloj.ahora() - desde) * (FRECUENCIA / 1000)));
    for (const contexto of contextos) cerrarTramo(contexto);
    if (!muestras) return { muestras, hubo: false, avisos };

    const mezcla = new Offline(2, muestras, FRECUENCIA);
    for (const contexto of contextos) {
      const d = datos.get(contexto);
      // Sin render no llegó a sonar nada.
      if (d.mudo || !d.render) continue;
      const buffer = await terminar(contexto);
      for (const tramo of d.tramos) {
        let comienzo = (tramo.inicioVirtual - desde) / 1000;
        let desplazamiento = tramo.inicioPropio;
        let largo = tramo.largo;
        if (comienzo < 0) {
          desplazamiento -= comienzo;
          largo += comienzo;
          comienzo = 0;
        }
        if (largo <= 0 || desplazamiento >= buffer.duration) continue;
        const fuente = mezcla.createBufferSource();
        fuente.buffer = buffer;
        fuente.connect(mezcla.destination);
        fuente.start(comienzo, desplazamiento, largo);
      }
    }

    const resultado = await renderizarReal.call(mezcla);
    const canales = [resultado.getChannelData(0), resultado.getChannelData(1)];
    let hubo = false;
    for (let desdeMuestra = 0; desdeMuestra < muestras; desdeMuestra += FRECUENCIA) {
      const cantidad = Math.min(FRECUENCIA, muestras - desdeMuestra);
      const pcm = new DataView(new ArrayBuffer(cantidad * 4));
      for (let i = 0; i < cantidad; i += 1) {
        for (let c = 0; c < 2; c += 1) {
          const valor = Math.max(-1, Math.min(1, canales[c][desdeMuestra + i] || 0));
          const entero = Math.round(valor * 32767);
          if (entero) hubo = true;
          pcm.setInt16(i * 4 + c * 2, entero, true);
        }
      }
      await window.__grabadorSonidoTrozo(aBase64(new Uint8Array(pcm.buffer)));
    }
    return { muestras, hubo, avisos };
  }

  window.__grabadorSonido = Object.freeze({ extraer });
}

/**
 * Prepara en Node la recepción del PCM en `archivo`. Llamar antes de cargar la
 * página. El tope sale de la duración: lo que envía la página no es confiable.
 */
export async function recibirSonido(pagina, archivo, duracionMs) {
  const maximo = Math.ceil((duracionMs * 48000) / 1000) * 4;
  const destino = await open(archivo, 'w');
  let escritos = 0;
  await pagina.exposeFunction('__grabadorSonidoTrozo', async (trozo) => {
    if (typeof trozo !== 'string' || trozo.length > maximo * 2) throw new Error('Trozo de sonido inválido');
    const datos = Buffer.from(trozo, 'base64');
    escritos += datos.length;
    if (escritos > maximo) throw new Error('El sonido superó el tamaño máximo');
    await destino.write(datos);
  });
  return destino;
}
