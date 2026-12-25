/**
 * Registro de eventos en el SGI sobre `@greenborn/express-greenborn-sgi-eventos`
 * (ver docs/PLAN_TIENDA_GENERICA.md, 3.15). El cliente se inyecta: la tienda no
 * depende del paquete en ejecución. Nada de esto puede hacer fallar una operación.
 * Cada evento lleva solo los campos listados: nunca datos personales ni secretos.
 */
import { createRequire } from 'node:module';

const { version } = createRequire(import.meta.url)('../../package.json');

const tomar = (datos, campos) => Object.fromEntries(campos.filter((c) => datos[c] !== undefined).map((c) => [c, datos[c]]));

const LOTE = ['lote_id', 'lista_id', 'accion', 'tipo', 'valor', 'total'];

/** Evento interno -> tipo en el SGI, texto fijo (solo códigos y cantidades) y campos permitidos. */
const EVENTOS_SGI = {
  'categoria.creada': ['categoria_creada', (d) => `Categoría creada: ${d.categoria_id}`, ['categoria_id', 'nombre', 'slug', 'padre_id']],
  'categoria.actualizada': ['categoria_actualizada', (d) => `Categoría actualizada: ${d.categoria_id}`, ['categoria_id', 'nombre', 'slug', 'activa']],
  'producto.creado': ['producto_creado', (d) => `Producto creado: ${d.producto_id}`, ['producto_id', 'nombre', 'slug', 'estado', 'variantes']],
  'producto.actualizado': ['producto_actualizado', (d) => `Producto actualizado: ${d.producto_id}`, ['producto_id', 'nombre', 'estado', 'campos', 'variante_id']],
  'precio.modificado': ['precio_modificado', (d) => `Precio modificado: variante ${d.variante_id}`, ['variante_id', 'sku', 'lista_id', 'anterior_cent', 'nuevo_cent']],
  'precios.lote_aplicado': ['precios_masivos', (d) => `Cambio masivo de precios (${d.accion}): ${d.total}`, LOTE],
  'precios.lote_revertido': ['precios_masivos', (d) => `Cambio masivo de precios (${d.accion}): ${d.total}`, LOTE],
  'importacion.aplicada': ['importacion_catalogo', (d) => `Importación de catálogo: ${d.filas} filas`, ['filas', 'altas', 'variantes', 'actualizaciones']],
  'solicitud.arco': ['solicitud_arco', (d) => `Solicitud ARCO: ${d.codigo}`, ['solicitud_id', 'codigo', 'derecho', 'creado_en', 'vence_en']],
  'solicitud.arrepentimiento': ['solicitud_arrepentimiento', (d) => `Solicitud de arrepentimiento: ${d.codigo}`, ['solicitud_id', 'codigo', 'pedido_id', 'total_cent', 'moneda', 'creado_en']],
  'pedido.confirmado': ['compra_efectuada', (d) => `Compra efectuada: ${d.codigo}`, ['pedido_id', 'codigo', 'total_cent', 'moneda', 'medio_pago', 'estado_pago', 'unidades']],
};

export function crearAvisosSgi({ sgi, ventanaLoginMs = 5 * 60 * 1000, logger = console } = {}) {
  if (typeof sgi?.evento !== 'function') throw new Error('crearAvisosSgi: sgi es obligatorio (objeto de express-greenborn-sgi-eventos)');
  if (!Number.isSafeInteger(ventanaLoginMs) || ventanaLoginMs <= 0) {
    throw new Error('crearAvisosSgi: ventanaLoginMs debe ser un entero mayor que cero');
  }

  async function enviar(tipo, mensaje, datos) {
    try {
      return await sgi.evento(tipo, mensaje, datos);
    } catch (error) {
      logger.error(`[tienda] no se pudo registrar ${tipo} en el SGI: ${error.message}`);
      return false;
    }
  }

  let ventana = null;

  function cerrarVentana() {
    const { inicio, fin, intentos, bloqueado } = ventana;
    ventana = null;
    if (intentos === 1) return;
    const motivo = bloqueado ? 'bloqueado' : 'credenciales';
    enviar('login_invalido', `Intentos de ingreso inválidos: ${intentos}`, { motivo, intentos, inicio, fin });
  }

  /** Un aviso al primer intento de la ventana y, si hubo más, un resumen al cerrarla. */
  function intentoInvalido(motivo) {
    if (ventana) {
      ventana.intentos += 1;
      if (motivo === 'bloqueado') ventana.bloqueado = true;
      return;
    }
    const ahora = new Date().getTime();
    ventana = {
      inicio: new Date(ahora).toISOString(),
      fin: new Date(ahora + ventanaLoginMs).toISOString(),
      intentos: 1,
      bloqueado: motivo === 'bloqueado',
    };
    setTimeout(cerrarVentana, ventanaLoginMs).unref();
    const { inicio, fin } = ventana;
    enviar('login_invalido', 'Intento de ingreso inválido', { motivo, intentos: 1, inicio, fin });
  }

  return {
    /** Para `crearTienda({ alEvento })`. Los eventos que no se registran se ignoran. */
    async alEvento(evento, datos) {
      if (!Object.hasOwn(EVENTOS_SGI, evento)) return false;
      const [tipo, mensaje, campos] = EVENTOS_SGI[evento];
      return enviar(tipo, mensaje(datos), tomar(datos, campos));
    },

    /** Middleware para `POST /api/user/login`, montado antes de `sso.router`. No toca la respuesta. */
    observarLogin(_req, res, next) {
      res.once('finish', () => {
        try {
          if (res.statusCode === 401) intentoInvalido('credenciales');
          else if (res.statusCode === 429) intentoInvalido('bloqueado');
        } catch (error) {
          logger.error(`[tienda] no se pudo observar el ingreso: ${error.message}`);
        }
      });
      next();
    },

    /** Llamar en el callback de `listen`, con la tienda ya lista. */
    async servidorIniciado({ modo_venta, entorno, puerto } = {}) {
      return enviar('servidor_iniciado', `Servidor de tienda iniciado (versión ${version})`, { version, modo_venta, entorno, puerto });
    },
  };
}
