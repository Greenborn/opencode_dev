/** Panel: páginas y banners. */
import { ok } from '../respuesta.js';
import { validar } from '../middlewares/validar.js';
import { cuerpoImagen, guardarImagen, leerRecorte, reglasRecorte } from '../imagenes/subida.js';
import { campo, esEntero, hooksAbm } from './crud.js';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// Ruta interna o http(s): nunca `javascript:` ni `//otro-sitio`.
const ENLACE = /^(https?:\/\/|\/(?!\/))[^\s\\]*$/i;

function revisarNoNulos(fila, columnas, errores) {
  for (const c of columnas) if (fila[c] === null) errores[c] = 'No puede ser nulo';
  if (fila.orden !== undefined && fila.orden !== null && !esEntero(fila.orden)) errores.orden = 'Debe ser un entero';
}

export function registrarPaginas(admin, ctx) {
  admin.crud('/paginas', {
    recurso: 'tienda_contenidos',
    tabla: 'tienda_paginas',
    campos: [
      campo('id', 'ID', 'number'),
      campo('slug', 'Dirección', 'text', { required: true, maxLength: 160, searchable: true }),
      campo('titulo', 'Título', 'text', { required: true, maxLength: 200, searchable: true }),
      campo('contenido_md', 'Contenido', 'text', { form_type: 'markdown', required: true, maxLength: 50000 }),
      campo('tipo', 'Tipo', 'select', { options: [{ value: 'contenido', label: 'contenido' }, { value: 'legal', label: 'legal' }], filterable: true }),
      campo('publicada', 'Publicada', 'boolean', { filterable: true }),
      campo('orden', 'Orden', 'number'),
    ],
    hooks: hooksAbm(ctx, 'paginas', (fila) => {
      const errores = {};
      if (!SLUG.test(String(fila.slug))) errores.slug = 'Solo minúsculas, números y guiones';
      revisarNoNulos(fila, ['tipo', 'publicada', 'orden'], errores);
      return errores;
    }),
  });
}

export function registrarBanners(admin, ctx) {
  if (ctx.imagenes) {
    admin.post(
      '/banners/imagen',
      'tienda_contenidos.crear',
      cuerpoImagen('8mb'),
      validar({ query: reglasRecorte }),
      async (req, res) => {
        const imagen = await guardarImagen(ctx, req.body, { recorte: leerRecorte(req.datos.query) });
        ok(res, { imagen_id: imagen.id }, 201);
      },
    );
  }

  admin.crud('/banners', {
    recurso: 'tienda_contenidos',
    tabla: 'tienda_banners',
    campos: [
      campo('id', 'ID', 'number'),
      campo('titulo', 'Título', 'text', { required: true, maxLength: 200, searchable: true }),
      campo('imagen_id', 'Imagen', 'text', { maxLength: 64 }),
      campo('imagen_movil_id', 'Imagen móvil', 'text', { maxLength: 64 }),
      campo('enlace', 'Enlace', 'text', { maxLength: 500 }),
      campo('orden', 'Orden', 'number'),
      campo('desde', 'Desde', 'date'),
      campo('hasta', 'Hasta', 'date'),
      campo('activo', 'Activo', 'boolean', { filterable: true }),
    ],
    hooks: hooksAbm(ctx, 'banners', (fila, datos) => {
      const errores = {};
      if (fila.enlace && !ENLACE.test(fila.enlace)) errores.enlace = 'Debe ser una ruta (/...) o una URL http(s)';
      // Se guardan en UTC para poder compararlas como texto.
      for (const c of ['desde', 'hasta']) if (datos[c]) datos[c] = new Date(datos[c]).toISOString();
      const desde = datos.desde === undefined ? fila.desde : datos.desde;
      const hasta = datos.hasta === undefined ? fila.hasta : datos.hasta;
      if (desde && hasta && desde >= hasta) errores.hasta = 'Debe ser posterior a "desde"';
      revisarNoNulos(fila, ['activo', 'orden'], errores);
      return errores;
    }),
  });
}
