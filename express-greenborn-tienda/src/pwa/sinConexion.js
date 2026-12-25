import { escapar } from './etiquetas.js';

/** Página `offline.html`: autocontenida y sin scripts. */
export function paginaSinConexion(estado) {
  return `<!doctype html>
<html lang="${escapar(estado.idioma)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="${escapar(estado.color_tema)}">
<title>Sin conexión | ${escapar(estado.nombre)}</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;text-align:center;padding:1rem;background:#fff;color:#212529}
a{display:inline-block;padding:.75rem 1.5rem;border-radius:.375rem;background:${escapar(estado.color_tema)};color:#fff;text-decoration:none}
</style>
</head>
<body>
<main>
<h1>${escapar(estado.nombre)}</h1>
<p>No hay conexión a internet. Revisá la red y volvé a intentar.</p>
<a href="">Reintentar</a>
</main>
</body>
</html>
`;
}
