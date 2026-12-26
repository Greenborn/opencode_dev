import express from 'express';
import MemoryCache from '@greenborn/greenborn-memory-cache';
import { validarConfig, errorConfig } from './config/validar.js';
import { crearBusEventos } from './eventos.js';
import { ErrorTienda } from './errores.js';
import { envolver, manejadorErrores } from './middlewares/errores.js';
import { crearLimites } from './middlewares/limite.js';
import { crearIdempotencia } from './middlewares/idempotencia.js';
import { crearRegistro } from './rutas/registro.js';
import { crearTareas } from './tareas/index.js';
import { derivarCodigoVerificacion, derivarTokenPedido } from './util/comun.js';

import { crearServicioAuditoria } from './servicios/auditoria.js';
import { crearServicioStock } from './servicios/stock.js';
import { crearServicioCatalogo } from './servicios/catalogo.js';
import { crearServicioImportacion } from './servicios/importacion.js';
import { crearServicioPrecios } from './servicios/precios.js';
import { crearServicioClientes } from './servicios/clientes.js';
import { crearServicioFacturacion } from './servicios/facturacion.js';
import { crearServicioEnvios } from './servicios/envios.js';
import { crearServicioMediosPago } from './servicios/mediosPago.js';
import { crearServicioContenidos } from './servicios/contenidos.js';
import { crearServicioConfiguracion } from './servicios/configuracion.js';
import { crearServicioCarrito } from './servicios/carrito.js';
import { crearServicioCheckout } from './servicios/checkout.js';
import { crearServicioPedidos } from './servicios/pedidos.js';
import { crearServicioCambioMedio } from './servicios/cambioMedio.js';
import { crearServicioTablero } from './servicios/tablero.js';
import { crearServicioPagos } from './servicios/pagos.js';
import { crearServicioNotificaciones } from './servicios/notificaciones.js';
import { crearServicioPwa } from './servicios/pwa.js';
import { crearServicioLegal } from './legal/versiones.js';
import { crearServicioSolicitudes } from './servicios/solicitudes.js';
import { crearRouterPwa } from './pwa/rutas.js';
import { montarPush } from './integraciones/push.js';

import { registrarAuditoria } from './rutas/auditoria.js';
import { registrarAvisos } from './rutas/avisos.js';
import { crearServicioAvisosFallidos } from './servicios/avisosFallidos.js';
import { registrarExportaciones } from './rutas/exportaciones.js';
import { registrarStock } from './rutas/stock.js';
import { registrarCatalogo } from './rutas/catalogo.js';
import { registrarPrecios } from './rutas/precios.js';
import { registrarClientes } from './rutas/clientes.js';
import { registrarEnvios } from './rutas/envios.js';
import { registrarContenidos } from './rutas/contenidos.js';
import { registrarConfiguracion } from './rutas/configuracion.js';
import { registrarCarrito } from './rutas/carrito.js';
import { registrarCheckout } from './rutas/checkout.js';
import { registrarPedidos } from './rutas/pedidos.js';
import { registrarTablero } from './rutas/tablero.js';
import { registrarPagos } from './rutas/pagos.js';
import { registrarWebhooks } from './rutas/webhooks.js';
import { registrarEstatico } from './rutas/estatico.js';
import { registrarSolicitudes } from './rutas/solicitudes.js';
import { crearEstatico } from './estatico/generador.js';
import { crearAlmacenComprobantes } from './pagos/comprobantes.js';

export { ErrorTienda };
export { TIENDA_MIGRATIONS_DIR } from './migrations.js';
export { PERMISOS, ROLES } from './permisos.js';
export { hashPassword, verificarPassword } from './util/password.js';
export { opcionesSsoTienda, crearAdministrador } from './servicios/sso.js';
export { manejadorErrores } from './middlewares/errores.js';
export { crearAvisosSgi } from './integraciones/sgi.js';
export { crearAvisosTelegram, EVENTOS_TELEGRAM } from './integraciones/telegram.js';
export { etiquetasPwa } from './pwa/etiquetas.js';

const SERVICIOS = {
  auditoria: crearServicioAuditoria,
  avisosFallidos: crearServicioAvisosFallidos,
  stock: crearServicioStock,
  catalogo: crearServicioCatalogo,
  importacion: crearServicioImportacion,
  precios: crearServicioPrecios,
  clientes: crearServicioClientes,
  facturacion: crearServicioFacturacion,
  envios: crearServicioEnvios,
  mediosPago: crearServicioMediosPago,
  contenidos: crearServicioContenidos,
  configuracion: crearServicioConfiguracion,
  carrito: crearServicioCarrito,
  checkout: crearServicioCheckout,
  pedidos: crearServicioPedidos,
  cambioMedio: crearServicioCambioMedio,
  tablero: crearServicioTablero,
  pagos: crearServicioPagos,
  notificaciones: crearServicioNotificaciones,
  pwa: crearServicioPwa,
  legal: crearServicioLegal,
  solicitudes: crearServicioSolicitudes,
};

function validarDependencias({ knex, sso, secretoPedidos, logger }) {
  if (['log', 'info', 'warn', 'error'].some((m) => typeof logger?.[m] !== 'function')) {
    throw errorConfig('logger', 'debe exponer log, info, warn y error');
  }
  if (typeof knex !== 'function') throw errorConfig('knex', 'es obligatorio (instancia de Knex)');
  for (const metodo of ['authMiddleware', 'authMiddlewareOptional', 'requirePermission']) {
    if (typeof sso?.[metodo] !== 'function') throw errorConfig('sso', `debe exponer ${metodo} (objeto de createSsoAuth)`);
  }
  if (!sso.rbac) throw errorConfig('sso', 'debe crearse con rbac: true para que funcionen los permisos');
  if (typeof secretoPedidos !== 'string' || secretoPedidos.length < 32) {
    throw errorConfig('secretoPedidos', 'es obligatorio (mínimo 32 caracteres, desde .env)');
  }
}

async function verificarBase(knex) {
  if (!String(knex.client.config.client).includes('sqlite')) return;
  const [fila] = await knex.raw('PRAGMA foreign_keys');
  if (fila?.foreign_keys !== 1) throw errorConfig('knex', 'SQLite debe tener "PRAGMA foreign_keys = ON" en cada conexión');
}

/** Arma la tienda. Opciones y contexto en README.md y CONTRATO.md. */
export function crearTienda(opciones = {}) {
  const { knex, sso, imagenes = null, mercadoPago = null, enviarEmail = null, notificaciones = null, alEvento = null, logger = console, secretoPedidos, reloj = () => new Date() } = opciones;
  validarDependencias({ knex, sso, secretoPedidos, logger });
  const config = validarConfig(opciones.config, { mercadoPago, enviarEmail, notificaciones });
  // Sin `comprobantes` la tienda solo admite comprobantes en imagen.
  const comprobantes = opciones.comprobantes === undefined ? null : crearAlmacenComprobantes(opciones.comprobantes);

  const cache = new MemoryCache({ ttlMs: 60 * 1000 });
  const ctx = {
    knex, sso, imagenes, comprobantes, mercadoPago, enviarEmail, notificaciones, logger, config, cache, reloj,
    eventos: crearBusEventos({ alEvento, logger }),
    auth: { requerido: sso.authMiddleware, opcional: sso.authMiddlewareOptional },
    tokens: {
      derivarPedido: (codigo) => derivarTokenPedido(secretoPedidos, codigo),
      codigoVerificacion: (codigo, emitidoEn) => derivarCodigoVerificacion(secretoPedidos, codigo, emitidoEn),
    },
    limite: crearLimites({ config, reloj }),
    idempotencia: crearIdempotencia({ knex, reloj, logger }),
    servicios: {},
    receptorMp: null, // lo asigna rutas/webhooks.js
    estatico: null, // lo asigna tienda.estatico()
  };
  for (const [nombre, crear] of Object.entries(SERVICIOS)) ctx.servicios[nombre] = crear(ctx);

  const listo = verificarBase(knex);
  // El fallo se informa acá y en cada petición (ver el primer middleware).
  listo.catch((error) => logger.error(`[tienda] ${error.message}`));

  const router = express.Router();
  router.use(envolver(async (req, res, next) => {
    await listo;
    res.set('X-Robots-Tag', 'noindex');
    next();
  }));
  const rutas = crearRegistro(ctx, router);
  const registros = [
    registrarAuditoria, registrarAvisos, registrarStock, registrarCatalogo, registrarPrecios, registrarClientes,
    registrarEnvios, registrarContenidos, registrarConfiguracion, registrarPagos, registrarEstatico, registrarSolicitudes, registrarExportaciones,
  ];
  if (config.venta.modo !== 'catalogo') registros.push(registrarCarrito, registrarCheckout, registrarPedidos);
  if (config.modulos.tablero) registros.push(registrarTablero);
  for (const registrar of registros) registrar(rutas, ctx);
  if (config.pwa.push) montarPush(ctx, router);
  router.use((req, res) => res.status(404).json({ status: false, codigo: 'NO_ENCONTRADO', message: 'No encontrado' }));
  router.use(manejadorErrores(logger));

  const webhooks = express.Router();
  registrarWebhooks(webhooks, ctx);
  webhooks.use(manejadorErrores(logger));

  return {
    router,
    webhooks,
    /** HTML estático en carpeta pública (3.20): `{ iniciar, publicar, regenerar, estado, middleware, detener }`. */
    estatico(parametros) {
      if (ctx.estatico) throw new Error('[tienda] estatico() solo puede llamarse una vez');
      if (ctx.comprobantes && typeof parametros?.directorio === 'string') ctx.comprobantes.exigirFueraDe(parametros.directorio);
      ctx.estatico = crearEstatico(ctx, parametros);
      return ctx.estatico;
    },
    pwa: (parametros) => crearRouterPwa(ctx, listo, parametros),
    tareas: crearTareas(ctx, listo),
    servicios: ctx.servicios,
    eventos: ctx.eventos,
    config,
    contexto: ctx,
    rutas: rutas.lista,
    listo,
    cerrar() {
      cache.destroy();
    },
  };
}
