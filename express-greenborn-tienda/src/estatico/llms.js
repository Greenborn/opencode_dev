/** `llms.txt`: descripción, mapa de contenidos para agentes y la condición de atribución. */
import { CONDICION, unaLinea } from './terminos.js';

const vinculo = ({ nombre, url }) => `- [${unaLinea(nombre).replace(/[[\]\\]/g, '\\$&')}](${url})`;

/** `secciones`: `[{ titulo, enlaces: [{ nombre, url }] }]`. */
export function armarLlms({ nombre, descripcion, atribucion, secciones }) {
  const partes = [
    `# ${unaLinea(nombre)}`,
    `> ${unaLinea(descripcion)}`,
    `## Condición de uso\n\n${CONDICION}\n\nAtribución sugerida: ${atribucion}`,
    ...secciones.filter((s) => s.enlaces.length > 0).map((s) => `## ${s.titulo}\n\n${s.enlaces.map(vinculo).join('\n')}`),
  ];
  return `${partes.join('\n\n')}\n`;
}
