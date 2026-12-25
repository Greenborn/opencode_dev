/** Ropa con pago en línea (simulador de Mercado Pago), envíos por zona y retiro. */
export default {
  mercadoPago: true,
  tienda: {
    marca: {
      nombre: 'Hilo Austral',
      // Mercado Pago exige HTTPS. El simulador devuelve al comprador a http://localhost:5175.
      urlPublica: 'https://localhost:5175',
      contacto: { email: 'hola@hiloaustral.example', whatsapp: '5492490000001' },
    },
    tema: { colorPrimario: '#7a2e5d', colorSecundario: '#4a5568' },
    venta: { modo: 'online', reservaMinutos: 60 },
    clientes: { invitado: true, registroLocal: true, ingresoGoogle: false },
    facturacion: { solicitar: 'opcional' },
    envios: { zona: true, retiro: true, convenir: false },
    pwa: { activa: false },
  },
};
