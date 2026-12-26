/**
 * Esquema de `tienda.config.js`. Todos los valores por defecto están acá.
 * Las reglas usan el formato de `middlewares/validar.js`.
 */
const texto = (extra = {}) => ({ tipo: 'texto', ...extra });
const booleano = (porDefecto) => ({ tipo: 'booleano', porDefecto });
const entero = (porDefecto, min = 0, max) => ({ tipo: 'entero', porDefecto, min, max });
const opcion = (valores, porDefecto) => ({ tipo: 'opcion', valores, porDefecto });
const seccion = (campos) => ({ tipo: 'objeto', campos, seccion: true });

export const COLOR = /^#[0-9a-fA-F]{6}$/;
// Sin ; { } para que un valor no pueda inyectar CSS al aplicarse como variable.
export const FUENTE = /^[A-Za-z0-9 ,'"_-]+$/;
export const RADIO = /^\d+(\.\d+)?(px|rem|em|%)?$/;
export const WHATSAPP = /^\d{8,15}$/;
export const USUARIO_X = /^@[A-Za-z0-9_]{1,15}$/;
const UNA_LINEA = /^[^\r\n]*$/;

const limite = (maximo, minutos) => seccion({ maximo: entero(maximo, 1), ventanaMs: entero(minutos * 60 * 1000, 1000) });

export const ESQUEMA = {
  marca: {
    tipo: 'objeto',
    requerido: true,
    campos: {
      nombre: texto({ requerido: true, max: 100 }),
      urlPublica: texto({ requerido: true, max: 300 }),
      logoImagenId: texto({ nulo: true, porDefecto: null, max: 64 }),
      contacto: {
        tipo: 'objeto',
        requerido: true,
        campos: {
          email: { tipo: 'email', requerido: true },
          whatsapp: texto({ nulo: true, porDefecto: null, patron: WHATSAPP }),
        },
      },
      redes: seccion({
        instagram: texto({ nulo: true, porDefecto: null }),
        facebook: texto({ nulo: true, porDefecto: null }),
        tiktok: texto({ nulo: true, porDefecto: null }),
      }),
    },
  },
  // Metatags y atribución: fuera de la configuración pública, solo los leen el generador y el panel.
  seo: seccion({
    titulo: texto({ nulo: true, porDefecto: null, max: 120 }),
    descripcion: texto({ nulo: true, porDefecto: null, max: 320 }),
    imagenId: texto({ nulo: true, porDefecto: null, max: 64 }),
    twitter: texto({ nulo: true, porDefecto: null, patron: USUARIO_X }),
    atribucion: texto({ nulo: true, porDefecto: null, max: 300, patron: UNA_LINEA }),
    terminos: texto({ nulo: true, porDefecto: null, max: 20000 }),
  }),
  // Textos legales (BORRADOR), responsable y plazos orientativos: sin revisión de abogado.
  legal: seccion({
    privacidad: texto({ nulo: true, porDefecto: null, max: 50000 }),
    terminos: texto({ nulo: true, porDefecto: null, max: 50000 }),
    arco: texto({ nulo: true, porDefecto: null, max: 50000 }),
    responsable: seccion({
      nombre: texto({ nulo: true, porDefecto: null, max: 200, patron: UNA_LINEA }),
      documento: texto({ nulo: true, porDefecto: null, max: 40, patron: UNA_LINEA }),
      domicilio: texto({ nulo: true, porDefecto: null, max: 300, patron: UNA_LINEA }),
      email: { tipo: 'email', nulo: true, porDefecto: null },
    }),
    plazos: seccion({
      accesoDiasCorridos: entero(10, 1, 90),
      rectificacionDiasHabiles: entero(5, 1, 60),
      arrepentimientoDiasCorridos: entero(10, 1, 90),
    }),
    arrepentimientoDesde: opcion(['entrega', 'confirmacion'], 'entrega'),
    feriados: { tipo: 'lista', porDefecto: [], max: 200, elemento: texto({ patron: /^\d{4}-\d{2}-\d{2}$/ }) },
  }),
  tema: seccion({
    colorPrimario: texto({ patron: COLOR, porDefecto: '#0d6efd' }),
    colorSecundario: texto({ patron: COLOR, porDefecto: '#6c757d' }),
    fuente: texto({ patron: FUENTE, porDefecto: 'system-ui', max: 120 }),
    radioBorde: texto({ patron: RADIO, porDefecto: '0.375rem', max: 16 }),
  }),
  textos: seccion({
    aviso: texto({ nulo: true, porDefecto: null }),
    inicio: texto({ nulo: true, porDefecto: null, max: 2000 }),
    pie: texto({ nulo: true, porDefecto: null, max: 2000 }),
  }),
  region: seccion({
    moneda: opcion(['ARS'], 'ARS'),
    locale: texto({ porDefecto: 'es-AR', max: 20 }),
    zonaHoraria: texto({ porDefecto: 'America/Argentina/Buenos_Aires', max: 60 }),
  }),
  modulos: seccion({
    promociones: booleano(true),
    cupones: booleano(true),
    resenas: booleano(false),
    paginas: booleano(true),
    banners: booleano(true),
    tablero: booleano(true),
    pwa: booleano(true),
  }),
  pwa: seccion({
    activa: booleano(false),
    ofrecerInstalacion: booleano(true),
    nombreCorto: texto({ nulo: true, porDefecto: null, max: 30 }),
    iconoImagenId: texto({ nulo: true, porDefecto: null, max: 64 }),
    colorFondo: texto({ patron: COLOR, porDefecto: '#ffffff' }),
    diasSinReofrecer: entero(30, 1, 3650),
    push: booleano(false),
  }),
  venta: seccion({
    modo: opcion(['online', 'whatsapp', 'catalogo'], 'online'),
    mostrarPrecios: opcion(['todos', 'registrados'], 'todos'),
    reservaMinutos: entero(60, 1, 60 * 24 * 30),
    maximoItemsCarrito: entero(100, 1, 500),
    // Tope de unidades (suma de cantidades) de un pedido.
    maximoUnidadesPedido: entero(500, 1, 100000),
    // Vencimiento de las reservas sin pago previo (efectivo, WhatsApp, a convenir).
    reservaAConfirmarHoras: entero(24 * 7, 1, 24 * 365),
    // Plazo para revisar un comprobante informado, contado desde que se sube.
    comprobanteRevisionHoras: entero(24 * 14, 1, 24 * 365),
    // Anticipación del aviso al comercio antes de que venza una de esas reservas.
    avisoVencimientoHoras: entero(48, 1, 24 * 30),
    // Antigüedad máxima de las órdenes de Mercado Pago que se vuelven a consultar.
    conciliacionDias: entero(30, 1, 365),
  }),
  clientes: seccion({
    invitado: booleano(true),
    registroLocal: booleano(true),
    ingresoGoogle: booleano(false),
  }),
  precios: seccion({
    incluyenIva: booleano(true),
    ivaPredeterminadoBp: entero(2100, 0, 10000),
    mostrarSinImpuestos: booleano(true),
  }),
  facturacion: seccion({
    solicitar: opcion(['siempre', 'opcional', 'nunca'], 'siempre'),
    exigirDocumentoDesdeCent: entero(0, 0),
  }),
  envios: seccion({
    zona: booleano(true),
    retiro: booleano(true),
    convenir: booleano(true),
  }),
  limites: seccion({
    checkout: limite(10, 10),
    registro: limite(5, 60),
    recuperacion: limite(5, 60),
    cambioPassword: limite(5, 15),
    cupon: limite(10, 10),
    solicitud: limite(5, 60),
    consultaPedido: limite(30, 10),
    cambioMedio: limite(30, 10),
    consultaSolicitud: limite(20, 10),
    carrito: limite(60, 10),
    cotizacion: limite(120, 10),
    cotizacionEnvio: limite(120, 10),
  }),
};

/** Módulos declarados pero sin implementar: activarlos detiene el arranque. */
export const MODULOS_NO_DISPONIBLES = ['resenas'];
