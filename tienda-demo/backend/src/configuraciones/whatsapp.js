/** Comercio que toma pedidos y los cierra por WhatsApp: sin pago en línea. */
export default {
  mercadoPago: false,
  tienda: {
    marca: {
      nombre: 'Almacén La Tranquera',
      urlPublica: 'http://localhost:5175',
      contacto: { email: 'pedidos@latranquera.example', whatsapp: '5492490000003' },
    },
    tema: { colorPrimario: '#1f6f43', colorSecundario: '#5c4a32' },
    venta: { modo: 'whatsapp' },
    clientes: { invitado: true, registroLocal: false, ingresoGoogle: false },
    facturacion: { solicitar: 'nunca' },
    envios: { zona: false, retiro: true, convenir: true },
    modulos: { cupones: false, tablero: true },
    pwa: { activa: false },
  },
};
