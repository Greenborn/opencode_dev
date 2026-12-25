/**
 * Imágenes para redes (JPEG 1200x630) e íconos, en `compartir/`. Solo de imágenes
 * públicas. Se crea una por pasada: lo consultado no queda en memoria.
 */
import { readFile } from 'node:fs/promises';
import { imagenIdValido } from './rutas.js';

const RECURSOS = new URL('../../recursos/', import.meta.url);
const PREDETERMINADA = 'compartir/predeterminada.jpg';
const BLANCO = '#ffffff';
const MAXIMO_BYTES = 300 * 1024;

export function crearCompartir(ctx, escritor) {
  const vistas = new Map();
  const usados = new Set();
  const errores = new Map();

  /** Datos de una imagen pública del gestor, o `null`. */
  async function publica(imagen_id) {
    if (!ctx.imagenes || imagen_id === null) return null;
    if (vistas.has(imagen_id)) return vistas.get(imagen_id);
    let salida = null;
    if (!imagenIdValido(imagen_id)) {
      ctx.logger.warn(`[tienda] estático: id de imagen inválido, se omite: ${JSON.stringify(imagen_id)}`);
    } else {
      try {
        const imagen = await ctx.imagenes.obtener(imagen_id);
        if (imagen.publica === true) salida = imagen;
        else ctx.logger.warn(`[tienda] estático: la imagen ${imagen_id} no es pública, se omite`);
      } catch (error) {
        if (error.codigo !== 'IMAGEN_NO_ENCONTRADA') throw error;
        ctx.logger.log(`[tienda] estático: ${error.message}`);
      }
    }
    vistas.set(imagen_id, salida);
    return salida;
  }

  async function generar(imagen_id, relativa, opciones) {
    if (await escritor.existe(relativa)) return true;
    try {
      const { optimizarImagen } = await import('@greenborn/express-greenborn-imagenes/optimizar');
      const { archivo } = await ctx.imagenes.guardada(imagen_id);
      const convertir = (calidad) => optimizarImagen(archivo, { ...opciones, calidad, ajuste: 'rellenar', fondo: BLANCO, ampliar: true, logger: ctx.logger });
      let { data } = await convertir(82);
      if (data.length > MAXIMO_BYTES) ({ data } = await convertir(65));
      await escritor.escribir(relativa, data);
      return true;
    } catch (error) {
      ctx.logger.error(`[tienda] estático: no se pudo generar ${relativa}:`, error);
      errores.set(relativa, error.message);
      return false;
    }
  }

  async function copiarRecurso(nombre, relativa) {
    usados.add(relativa);
    await escritor.escribir(relativa, await readFile(new URL(nombre, RECURSOS)));
    return `/${relativa}`;
  }

  return {
    errores,
    publica,

    /** Ruta del JPEG de 1200x630 de `imagen_id`, o `null` si no se puede publicar. */
    async paraCompartir(imagen_id) {
      if (!(await publica(imagen_id))) return null;
      const relativa = `compartir/${imagen_id}.jpg`;
      if (!(await generar(imagen_id, relativa, { ancho: 1200, alto: 630, formato: 'jpeg' }))) return null;
      usados.add(relativa);
      return `/${relativa}`;
    },

    predeterminada: () => copiarRecurso('compartir-predeterminada.jpg', PREDETERMINADA),

    /** `{ i32, i180 }` desde el ícono o logo; sin ellos, los neutros del paquete. */
    async iconos(imagen_id) {
      const salida = {};
      for (const lado of [32, 180]) {
        let ruta = null;
        if (await publica(imagen_id)) {
          const relativa = `compartir/icono-${imagen_id}-${lado}.png`;
          if (await generar(imagen_id, relativa, { ancho: lado, alto: lado, formato: 'png' })) {
            usados.add(relativa);
            ruta = `/${relativa}`;
          }
        }
        salida[`i${lado}`] = ruta ?? await copiarRecurso(`icono-predeterminado-${lado}.png`, `compartir/icono-predeterminado-${lado}.png`);
      }
      return salida;
    },

    /** Solo tras una pasada completa sin errores: borra lo que ya nadie usa. */
    async limpiar() {
      let borrados = 0;
      for (const nombre of await escritor.listar('compartir')) {
        const relativa = `compartir/${nombre}`;
        if (!usados.has(relativa) && await escritor.borrar(relativa)) borrados += 1;
      }
      return borrados;
    },
  };
}
