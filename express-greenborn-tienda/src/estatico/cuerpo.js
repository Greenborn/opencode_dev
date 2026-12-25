/** Cuerpo breve sin JavaScript dentro de `#app`; Vue lo reemplaza al montar. Funciones puras. */
import { escapar, resumir, textoPlano } from './metatags.js';

export const texto = (valor) => escapar(valor);
const enlace = (ruta, texto) => `<a href="${escapar(ruta)}">${escapar(texto)}</a>`;

export function migas(lista) {
  const items = lista.map((m, i) => `<li>${i === lista.length - 1 ? escapar(m.nombre) : enlace(m.ruta, m.nombre)}</li>`);
  return `<nav aria-label="Migas"><ol>${items.join('')}</ol></nav>`;
}

/** Párrafos y títulos de un Markdown simple, sin HTML del origen. */
export function bloques(markdown, maximo = 20000) {
  return String(markdown).slice(0, maximo).split(/\n\s*\n/).map((bloque) => {
    const titulo = /^\s*#{1,6}\s+([^\n]*)(\n[\s\S]*)?$/.exec(bloque);
    const corrido = textoPlano(titulo ? titulo[2] ?? '' : bloque);
    const salida = corrido === '' ? '' : `<p>${escapar(corrido)}</p>`;
    return titulo ? `<h2>${escapar(textoPlano(titulo[1]))}</h2>${salida}` : salida;
  }).join('');
}

const pie = (terminos) => (terminos === null ? '' : `<footer>${enlace(terminos, 'Términos de uso de los datos')}</footer>`);

export const envolver = (contenido, terminos = null) => `<main class="container py-3 tienda-estatico">${contenido}${pie(terminos)}</main>`;

/** `imagen`: `{ src, srcset, alt }` o `null`. */
export function ficha({ lista, nombre, imagen, precio, disponible, descripcion }) {
  const partes = [migas(lista), `<h1>${escapar(nombre)}</h1>`];
  if (imagen !== null) {
    partes.push(`<img class="img-fluid" src="${escapar(imagen.src)}" srcset="${escapar(imagen.srcset)}" `
      + `sizes="(min-width: 768px) 50vw, 100vw" alt="${escapar(imagen.alt)}">`);
  }
  if (precio !== null) partes.push(`<p>${escapar(precio)}</p>`);
  partes.push(`<p>${disponible ? 'Disponible' : 'Sin stock'}</p>`);
  if (descripcion !== null) partes.push(`<p>${escapar(resumir(textoPlano(descripcion), 2000))}</p>`);
  return partes.join('');
}

/** `enlaces`: `[{ ruta, nombre }]`, sin precios. */
export function listado({ titulo, lista = null, texto = null, enlaces }) {
  const partes = [];
  if (lista !== null) partes.push(migas(lista));
  partes.push(`<h1>${escapar(titulo)}</h1>`);
  if (texto !== null) partes.push(`<p>${escapar(resumir(textoPlano(texto), 600))}</p>`);
  if (enlaces.length > 0) partes.push(`<ul>${enlaces.map((e) => `<li>${enlace(e.ruta, e.nombre)}</li>`).join('')}</ul>`);
  return partes.join('');
}
