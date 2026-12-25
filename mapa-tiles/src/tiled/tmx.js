// Importador de Tiled en XML: un lector mínimo arma la misma forma que el JSON y reutiliza la conversión de tmj.js.
// El lector recorre caracteres. No interpreta DOCTYPE ni resuelve entidades externas o propias.
import { ErrorMapaTiles } from '../nucleo/errores.js';
import { convertirMapa, leerJson } from './tmj.js';

const PROFUNDIDAD_MAXIMA = 200;
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const NOMBRE = /[^\s/>=<"'&]+/y;
const ESPACIOS = /\s*/y;

const invalido = mensaje => new ErrorMapaTiles('TILED_INVALIDO', mensaje);

function decodificarEntidades(texto) {
  if (!texto.includes('&')) return texto;
  return texto.replace(/&([^&;]*)(;?)/g, (todo, nombre, fin) => {
    if (fin === ';') {
      if (Object.hasOwn(ENTIDADES, nombre)) return ENTIDADES[nombre];
      const numerica = /^#(?:x([0-9a-fA-F]+)|(\d+))$/.exec(nombre);
      if (numerica) {
        const codigo = numerica[1] === undefined ? Number(numerica[2]) : parseInt(numerica[1], 16);
        if (codigo <= 0x10ffff) return String.fromCodePoint(codigo);
      }
    }
    throw invalido(`XML: entidad desconocida o mal formada (${todo.slice(0, 20)})`);
  });
}

/** @returns {{nombre:string, atributos:Object, hijos:Array, texto:string}} elemento raíz */
function leerXml(origen) {
  if (typeof origen !== 'string') throw invalido(`XML: se esperaba texto (${typeof origen})`);
  const xml = origen.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const pila = [];
  let raiz = null, i = 0;

  const saltarHasta = (fin, desde) => {
    const posicion = xml.indexOf(fin, desde);
    if (posicion < 0) throw invalido(`XML: falta "${fin}" (desde la posición ${desde})`);
    return posicion + fin.length;
  };
  const leer = expresion => {
    expresion.lastIndex = i;
    const hallado = expresion.exec(xml);
    if (!hallado) return '';
    i = expresion.lastIndex;
    return hallado[0];
  };
  const agregarTexto = texto => {
    if (pila.length > 0) pila[pila.length - 1].texto += texto;
    else if (texto.trim() !== '') throw invalido(`XML: texto fuera del elemento raíz (${texto.trim().slice(0, 20)})`);
  };

  while (i < xml.length) {
    if (xml[i] !== '<') {
      let fin = xml.indexOf('<', i);
      if (fin < 0) fin = xml.length;
      agregarTexto(decodificarEntidades(xml.slice(i, fin)));
      i = fin;
    } else if (xml.startsWith('<!--', i)) {
      i = saltarHasta('-->', i + 4);
    } else if (xml.startsWith('<![CDATA[', i)) {
      const fin = saltarHasta(']]>', i + 9);
      agregarTexto(xml.slice(i + 9, fin - 3));
      i = fin;
    } else if (xml.startsWith('<?', i)) {
      i = saltarHasta('?>', i + 2);
    } else if (xml.startsWith('<!', i)) {
      // DOCTYPE: se salta entero (con su subconjunto interno) sin interpretarlo.
      let corchetes = 0;
      for (i += 2; i < xml.length && (xml[i] !== '>' || corchetes > 0); i++) {
        if (xml[i] === '[') corchetes++;
        else if (xml[i] === ']') corchetes--;
      }
      if (i >= xml.length) throw invalido('XML: declaración sin cerrar');
      i++;
    } else if (xml[i + 1] === '/') {
      i += 2;
      const nombre = leer(NOMBRE);
      leer(ESPACIOS);
      const abierto = pila.pop();
      if (xml[i] !== '>' || abierto === undefined || abierto.nombre !== nombre) throw invalido(`XML: cierre inesperado </${nombre}>`);
      i++;
    } else {
      i++;
      const nombre = leer(NOMBRE);
      if (nombre === '') throw invalido(`XML: etiqueta mal formada (posición ${i})`);
      const atributos = Object.create(null);
      let cerrado = false;
      for (;;) {
        const espacio = leer(ESPACIOS);
        if (xml[i] === '>') { i++; break; }
        if (xml.startsWith('/>', i)) { i += 2; cerrado = true; break; }
        const atributo = leer(NOMBRE);
        if (espacio === '' || atributo === '') throw invalido(`XML: etiqueta <${nombre}> mal formada`);
        leer(ESPACIOS);
        if (xml[i] !== '=') throw invalido(`XML: atributo "${atributo}" sin valor`);
        i++;
        leer(ESPACIOS);
        const comilla = xml[i];
        if (comilla !== '"' && comilla !== "'") throw invalido(`XML: atributo "${atributo}" sin comillas`);
        const fin = saltarHasta(comilla, i + 1);
        const valor = xml.slice(i + 1, fin - 1);
        if (valor.includes('<') || atributo in atributos) throw invalido(`XML: atributo "${atributo}" inválido o repetido`);
        atributos[atributo] = decodificarEntidades(valor.replace(/[\t\n]/g, ' '));
        i = fin;
      }
      const elemento = { nombre, atributos, hijos: [], texto: '' };
      if (pila.length > 0) pila[pila.length - 1].hijos.push(elemento);
      else if (raiz === null) raiz = elemento;
      else throw invalido(`XML: hay más de un elemento raíz (<${nombre}>)`);
      if (!cerrado) {
        if (pila.length >= PROFUNDIDAD_MAXIMA) throw invalido('XML: demasiados niveles anidados');
        pila.push(elemento);
      }
    }
  }
  if (raiz === null || pila.length > 0) throw invalido(`XML: documento vacío o incompleto (${pila.length} elementos sin cerrar)`);
  return raiz;
}

// ---------- XML → forma del JSON de Tiled ----------

const hijo = (e, nombre) => e.hijos.find(h => h.nombre === nombre);
const hijos = (e, nombre) => e.hijos.filter(h => h.nombre === nombre);

function numero(texto, campo) {
  const valor = Number(texto);
  if (texto.trim() === '' || !Number.isFinite(valor)) throw invalido(`${campo} debe ser un número (${texto})`);
  return valor;
}
/** Copia los atributos presentes; los ausentes quedan sin definir y la conversión aplica su valor por defecto. */
function copiar(destino, e, textos, numeros = []) {
  for (const clave of textos) if (clave in e.atributos) destino[clave] = e.atributos[clave];
  for (const clave of numeros) if (clave in e.atributos) destino[clave] = numero(e.atributos[clave], `${e.nombre}.${clave}`);
  return destino;
}

function propiedadesDe(e, destino) {
  const nodo = hijo(e, 'properties');
  if (nodo === undefined) return destino;
  destino.properties = hijos(nodo, 'property').map(p => {
    const { name, type = 'string', value = p.texto } = p.atributos;
    if (type === 'int' || type === 'float' || type === 'object') return { name, value: numero(value, `propiedad ${name}`) };
    if (type === 'bool') return { name, value: value === 'true' };
    if (type === 'class') {
      const miembros = propiedadesDe(p, {}).properties;
      return { name, value: miembros === undefined ? {} : Object.fromEntries(miembros.map(m => [m.name, m.value])) };
    }
    return { name, value };
  });
  return destino;
}

function imagenDe(e, destino) {
  const imagen = hijo(e, 'image');
  if (imagen === undefined) return destino;
  destino.image = imagen.atributos.source;
  if ('width' in imagen.atributos) destino.imagewidth = numero(imagen.atributos.width, 'image.width');
  if ('height' in imagen.atributos) destino.imageheight = numero(imagen.atributos.height, 'image.height');
  if ('trans' in imagen.atributos) destino.transparentcolor = imagen.atributos.trans;
  return destino;
}

function puntosDe(texto) {
  return texto.trim().split(/\s+/).map(par => {
    const [x, y, ...resto] = par.split(',');
    if (y === undefined || resto.length > 0) throw invalido(`points inválido (${par})`);
    return { x: numero(x, 'points.x'), y: numero(y, 'points.y') };
  });
}

function objetoDe(e) {
  const o = copiar({}, e, ['name', 'type', 'class', 'template'], ['id', 'x', 'y', 'width', 'height', 'rotation', 'gid']);
  if (hijo(e, 'point')) o.point = true;
  if (hijo(e, 'ellipse')) o.ellipse = true;
  if (hijo(e, 'capsule')) o.capsule = true;
  if (hijo(e, 'text')) o.text = {};
  for (const clave of ['polygon', 'polyline']) {
    const trazo = hijo(e, clave);
    if (trazo === undefined) continue;
    const { points = '' } = trazo.atributos;
    o[clave] = puntosDe(points);
  }
  return propiedadesDe(e, o);
}

function tilesetDe(e) {
  const ts = copiar({}, e, ['source', 'name', 'objectalignment'], ['firstgid', 'tilewidth', 'tileheight', 'tilecount', 'columns', 'margin', 'spacing']);
  imagenDe(e, ts);
  if (hijo(e, 'tileoffset')) ts.tileoffset = {};
  const wang = hijo(e, 'wangsets');
  if (wang !== undefined) ts.wangsets = hijos(wang, 'wangset');
  ts.tiles = hijos(e, 'tile').map(t => {
    const tile = copiar({}, t, ['type', 'class'], ['id']);
    imagenDe(t, tile);
    if (hijo(t, 'objectgroup')) tile.objectgroup = {};
    const animacion = hijo(t, 'animation');
    if (animacion !== undefined) tile.animation = hijos(animacion, 'frame').map(f => copiar({}, f, [], ['tileid', 'duration']));
    return propiedadesDe(t, tile);
  });
  return ts;
}

/** Datos de <data> o <chunk>: texto codificado, o elementos <tile> sueltos (formato XML sin codificación). */
const datosDe = (e, codificacion) => codificacion === undefined
  ? hijos(e, 'tile').map(t => 'gid' in t.atributos ? numero(t.atributos.gid, 'tile.gid') : 0)
  : e.texto.trim();

const TIPOS_CAPA = { layer: 'tilelayer', objectgroup: 'objectgroup', imagelayer: 'imagelayer', group: 'group' };

function capasDe(e) {
  return e.hijos.filter(h => Object.hasOwn(TIPOS_CAPA, h.nombre)).map(h => {
    const capa = copiar({ type: TIPOS_CAPA[h.nombre] }, h, ['name', 'tintcolor'],
      ['width', 'height', 'x', 'y', 'opacity', 'offsetx', 'offsety', 'parallaxx', 'parallaxy']);
    if (h.atributos.visible === '0') capa.visible = false;
    propiedadesDe(h, capa);
    if (h.nombre === 'group') capa.layers = capasDe(h);
    else if (h.nombre === 'objectgroup') capa.objects = hijos(h, 'object').map(objetoDe);
    else if (h.nombre === 'imagelayer') {
      imagenDe(h, capa);
      capa.repeatx = h.atributos.repeatx === '1';
      capa.repeaty = h.atributos.repeaty === '1';
    } else {
      const data = hijo(h, 'data');
      if (data === undefined) throw invalido(`la capa "${h.atributos.name}" no tiene <data>`);
      copiar(capa, data, ['encoding', 'compression']);
      const chunks = hijos(data, 'chunk');
      if (chunks.length > 0) {
        capa.chunks = chunks.map(c => Object.assign(copiar({}, c, [], ['x', 'y', 'width', 'height']), { data: datosDe(c, capa.encoding) }));
      } else capa.data = datosDe(data, capa.encoding);
    }
    return capa;
  });
}

function mapaDe(raiz) {
  if (raiz.nombre !== 'map') throw invalido(`se esperaba <map> y llegó <${raiz.nombre}>`);
  const mapa = copiar({}, raiz, ['orientation', 'renderorder', 'staggeraxis', 'staggerindex', 'backgroundcolor'],
    ['width', 'height', 'tilewidth', 'tileheight', 'hexsidelength', 'parallaxoriginx', 'parallaxoriginy']);
  mapa.infinite = raiz.atributos.infinite === '1';
  mapa.tilesets = hijos(raiz, 'tileset').map(tilesetDe);
  mapa.layers = capasDe(raiz);
  return propiedadesDe(raiz, mapa);
}

/** Un tileset externo puede venir como .tsx (XML) o .tsj (JSON). */
function leerTileset(contenido, ruta) {
  if (typeof contenido !== 'string' || !/^\uFEFF?\s*</.test(contenido)) return leerJson(contenido, ruta);
  const raiz = leerXml(contenido);
  if (raiz.nombre !== 'tileset') throw invalido(`${ruta}: se esperaba <tileset> y llegó <${raiz.nombre}>`);
  return tilesetDe(raiz);
}

/** Igual que importarTMJ, para mapas en XML. Incluye un lector de XML mínimo: funciona en workers y en Node. */
export async function importarTMX(texto, { resolver } = {}) {
  return convertirMapa(mapaDe(leerXml(texto)), { resolver, leerTileset });
}
