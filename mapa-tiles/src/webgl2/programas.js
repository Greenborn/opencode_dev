// Compilación de variantes por #define, bajo demanda. Interno, compartido con las pasadas.
import { ErrorMapaTiles } from '../nucleo/errores.js';
import { SHADERS } from './shaders.js';

const UNIFORM = /\buniform\s+(?:(?:highp|mediump|lowp)\s+)?\w+\s+(\w+)/g;

function armar(fuente, defines) {
  let cabecera = '#version 300 es\n';
  for (const [nombre, valor] of Object.entries(defines)) {
    if (valor === false) continue;
    cabecera += valor === true ? `#define ${nombre}\n` : `#define ${nombre} ${valor}\n`;
  }
  return cabecera + fuente;
}

const numerar = codigo => codigo.split('\n').map((linea, i) => `${i + 1}: ${linea}`).join('\n');

/**
 * @param {WebGL2RenderingContext} gl
 * @returns {Object} {
 *   registrar(nombre, {vertice, fragmento})  agrega los shaders de una pasada;
 *   preparar(nombre, defines)  envía a compilar sin consultar el resultado, para compilar en paralelo;
 *   obtener(nombre, defines) → { programa, u }  `u`: ubicación de cada uniform declarado (null si no se usa);
 *   olvidar()  tras perder el contexto, sin llamar a gl; destruir() }
 *   En `defines`, `true` define el nombre, `false` lo omite y otro valor lo define con ese valor.
 */
export function crearProgramas(gl) {
  const fuentes = new Map(Object.entries(SHADERS));
  const variantes = new Map();

  function compilar(tipo, codigo) {
    const shader = gl.createShader(tipo);
    gl.shaderSource(shader, codigo);
    gl.compileShader(shader);
    return shader;
  }

  function preparar(nombre, defines = {}) {
    let clave = nombre;
    for (const d of Object.keys(defines).sort()) clave += `|${d}=${defines[d]}`;
    let variante = variantes.get(clave);
    if (variante !== undefined) return variante;
    const fuente = fuentes.get(nombre);
    if (fuente === undefined) throw new ErrorMapaTiles('SHADER_INVALIDO', `no hay shaders registrados con el nombre "${nombre}"`);
    // Se pide al compilar la primera variante, también después de recuperar el contexto.
    if (variantes.size === 0) gl.getExtension('KHR_parallel_shader_compile');
    const codigos = [armar(fuente.vertice, defines), armar(fuente.fragmento, defines)];
    const shaders = [compilar(gl.VERTEX_SHADER, codigos[0]), compilar(gl.FRAGMENT_SHADER, codigos[1])];
    const programa = gl.createProgram();
    for (const shader of shaders) gl.attachShader(programa, shader);
    gl.linkProgram(programa);
    variante = { clave, nombre, programa, u: null, shaders, codigos };
    variantes.set(clave, variante);
    return variante;
  }

  function borrar(variante) {
    if (variante.shaders !== null) for (const shader of variante.shaders) gl.deleteShader(shader);
    gl.deleteProgram(variante.programa);
  }

  function fallar(variante, mensaje) {
    borrar(variante);
    variantes.delete(variante.clave);
    throw new ErrorMapaTiles('SHADER_INVALIDO', `${variante.clave}: ${mensaje}`);
  }

  /** Consulta el resultado (espera a la GPU) y resuelve los uniforms. */
  function terminar(variante) {
    const { programa, shaders, codigos } = variante;
    if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) {
      for (let i = 0; i < shaders.length; i++) {
        if (!gl.getShaderParameter(shaders[i], gl.COMPILE_STATUS)) {
          fallar(variante, `error de compilación: ${gl.getShaderInfoLog(shaders[i])}\n${numerar(codigos[i])}`);
        }
      }
      fallar(variante, `error de enlace: ${gl.getProgramInfoLog(programa)}\n${numerar(codigos[0])}\n${numerar(codigos[1])}`);
    }
    const u = {};
    for (const codigo of codigos) {
      for (const [, uniform] of codigo.matchAll(UNIFORM)) u[uniform] = gl.getUniformLocation(programa, uniform);
    }
    for (const shader of shaders) gl.deleteShader(shader);
    variante.u = u;
    variante.shaders = variante.codigos = null;
  }

  return {
    registrar(nombre, fuente) {
      if (typeof fuente?.vertice !== 'string' || typeof fuente.fragmento !== 'string') {
        throw new ErrorMapaTiles('OPCION_INVALIDA', `registrar("${nombre}") necesita { vertice, fragmento }`);
      }
      fuentes.set(nombre, fuente);
    },
    preparar(nombre, defines) { preparar(nombre, defines); },
    obtener(nombre, defines) {
      const variante = preparar(nombre, defines);
      if (variante.u === null) terminar(variante);
      return variante;
    },
    olvidar() { variantes.clear(); },
    destruir() {
      for (const variante of variantes.values()) borrar(variante);
      variantes.clear();
    },
  };
}
