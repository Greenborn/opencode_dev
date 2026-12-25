/** Ferretería: transferencia y retiro en el local. Arranca con la PWA encendida. */
export default {
  mercadoPago: false,
  tienda: {
    marca: {
      nombre: 'Ferretería El Tornillo Curvo',
      urlPublica: 'http://localhost:5175',
      contacto: { email: 'mostrador@tornillocurvo.example', whatsapp: null },
    },
    tema: { colorPrimario: '#8a4b00', colorSecundario: '#33475b' },
    venta: { modo: 'online', reservaMinutos: 60 * 48 },
    clientes: { invitado: true, registroLocal: true, ingresoGoogle: false },
    facturacion: { solicitar: 'opcional' },
    envios: { zona: false, retiro: true, convenir: false },
    modulos: { cupones: false },
    pwa: { activa: true, nombreCorto: 'Tornillo', colorFondo: '#fff7ec' },
  },
};
