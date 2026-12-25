const ICONOS = [
  ['192', 192, 'any'], ['512', 512, 'any'], ['192-maskable', 192, 'maskable'], ['512-maskable', 512, 'maskable'],
];

/** `estado`: resultado de `servicios.pwa.estado()`. */
export function armarManifest(estado) {
  return {
    id: '/',
    scope: '/',
    start_url: '/?origen=pwa',
    display: 'standalone',
    name: estado.nombre,
    short_name: estado.nombre_corto,
    lang: estado.idioma,
    theme_color: estado.color_tema,
    background_color: estado.color_fondo,
    icons: ICONOS.map(([tipo, lado, purpose]) => ({
      src: `/pwa/icono-${tipo}.png?v=${estado.version}`, sizes: `${lado}x${lado}`, type: 'image/png', purpose,
    })),
  };
}
