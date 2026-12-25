/** Parte pública de `pwa`; `activa` es el estado efectivo (ver servicios/pwa.js). */
export const pwaPublica = (pwa, activa) => ({
  activa,
  ofrecerInstalacion: pwa.ofrecerInstalacion,
  diasSinReofrecer: pwa.diasSinReofrecer,
  push: pwa.push && activa,
});

/** Lista cerrada de la configuración que puede ver cualquiera. */
export function configPublica(config) {
  const { marca, tema, textos, region, modulos, pwa, venta, clientes, precios, facturacion, envios } = config;
  return structuredClone({
    marca: {
      nombre: marca.nombre,
      urlPublica: marca.urlPublica,
      logoImagenId: marca.logoImagenId,
      contacto: { email: marca.contacto.email, whatsapp: marca.contacto.whatsapp },
      redes: marca.redes,
    },
    tema,
    textos,
    region,
    modulos,
    // La configuración fija sola no sabe si hay ícono: el efectivo lo pone el servicio.
    pwa: pwaPublica(pwa, false),
    venta,
    clientes,
    precios,
    facturacion,
    envios,
  });
}
