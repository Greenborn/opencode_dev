/** Estado efectivo de la PWA (docs/PLAN_TIENDA_GENERICA.md, 3.16). */
import { createHash } from 'node:crypto';
import { origenSeguro } from '../config/origen.js';

const MENSAJES = {
  modulo_deshabilitado: 'Esta tienda no ofrece la aplicación instalable',
  apagada: 'La aplicación instalable está apagada',
  sin_https: 'Se necesita HTTPS (o localhost)',
  sin_imagenes: 'La tienda no tiene gestor de imágenes para generar el ícono',
  sin_icono: 'Cargá un ícono o el logo de la tienda',
  icono_no_disponible: 'El ícono o logo configurado no existe o no es público',
};

export function crearServicioPwa(ctx) {
  async function revisarIcono(imagenId) {
    if (!ctx.imagenes) return 'sin_imagenes';
    if (imagenId === null) return 'sin_icono';
    try {
      const imagen = await ctx.imagenes.obtener(imagenId);
      // Los íconos son públicos: nunca se generan desde una imagen restringida (comprobantes).
      return imagen.publica === true ? null : 'icono_no_disponible';
    } catch (error) {
      if (error.codigo !== 'IMAGEN_NO_ENCONTRADA') throw error;
      ctx.logger.log(`[tienda] pwa: ${error.message}`);
      return 'icono_no_disponible';
    }
  }

  return {
    /** `valores`: resultado de `configuracion.vigente()`, para no releer la base. */
    async estado(valores) {
      const actuales = valores === undefined ? await ctx.servicios.configuracion.vigente() : valores;
      const { marca, tema, region, pwa } = actuales;
      const imagen_id = pwa.iconoImagenId === null ? marca.logoImagenId : pwa.iconoImagenId;
      let motivo = null;
      if (!ctx.config.modulos.pwa) motivo = 'modulo_deshabilitado';
      else if (!pwa.activa) motivo = 'apagada';
      else if (!origenSeguro(marca.urlPublica)) motivo = 'sin_https';
      else motivo = await revisarIcono(imagen_id);
      return {
        disponible: ctx.config.modulos.pwa,
        encendida: pwa.activa,
        activa: motivo === null,
        motivo,
        mensaje: motivo === null ? null : MENSAJES[motivo],
        push: pwa.push,
        nombre: marca.nombre,
        nombre_corto: pwa.nombreCorto === null ? marca.nombre : pwa.nombreCorto,
        idioma: region.locale,
        color_tema: tema.colorPrimario,
        color_fondo: pwa.colorFondo,
        imagen_id,
        version: createHash('sha256').update(`${imagen_id}|${pwa.colorFondo}`).digest('hex').slice(0, 12),
      };
    },
  };
}
