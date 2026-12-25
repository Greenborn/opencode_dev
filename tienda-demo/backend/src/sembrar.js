/** Carga los datos de ejemplo en una base vacía. Inserta directo: no genera eventos de SGI. */
import { crearAdministrador } from '@greenborn/express-greenborn-tienda';
import { DATOS } from './datos/index.js';
import { banner, dibujar } from './imagenes.js';

export async function sembrar({ demo, perfil, admin }) {
  const { knex, imagenes, tienda } = demo;
  const datos = DATOS[perfil];
  const existentes = await knex('tienda_productos').count({ n: '*' });
  if (Number(existentes[0].n) > 0) return false;

  const ahora = new Date().toISOString();
  const sellos = { creado_en: ahora, actualizado_en: ahora };
  const insertar = async (tabla, fila) => {
    const [{ id }] = await knex(tabla).insert(fila).returning('id');
    return id;
  };
  const guardarImagen = async (buffer, nombre) => (await imagenes.guardar(buffer, { nombre, acceso: 'publico' })).id;

  const { usuario_id } = await crearAdministrador({ knex, email: admin.email, password: admin.password });
  const logoId = await guardarImagen(await dibujar('logo', { color: datos.colores.color, fondo: '#ffffff' }), 'logo.png');

  const marcas = {};
  for (const m of datos.marcas) marcas[m.slug] = await insertar('tienda_marcas', { ...m, ...sellos });
  const categorias = {};
  for (const [orden, { padre, ...c }] of datos.categorias.entries()) {
    categorias[c.slug] = await insertar('tienda_categorias', { ...c, padre_id: padre === undefined ? null : categorias[padre], orden, ...sellos });
  }
  const atributos = {};
  for (const [orden, { valores, ...a }] of datos.atributos.entries()) {
    const id = await insertar('tienda_atributos', { ...a, orden, ...sellos });
    atributos[a.codigo] = { id, valores: {} };
    for (const [i, [valor, color_hex]] of valores.entries()) {
      atributos[a.codigo].valores[valor] = await insertar('tienda_atributo_valores', { atributo_id: id, valor, color_hex, orden: i, ...sellos });
    }
  }

  const lista = await knex('tienda_listas_precios').where({ es_predeterminada: true }).first('id');
  for (const p of datos.productos) {
    const producto_id = await insertar('tienda_productos', {
      nombre: p.nombre, slug: p.slug, descripcion_md: p.descripcion, marca_id: marcas[p.marca],
      categoria_principal_id: categorias[p.categoria], estado: 'publicado', destacado: p.destacado === true,
      iva_bp: 2100, publicado_en: ahora, ...sellos,
    });
    await knex('tienda_producto_categorias').insert({ producto_id, categoria_id: categorias[p.categoria] });
    const usados = p.variantes[0].valores === undefined ? [] : Object.keys(p.variantes[0].valores);
    for (const [orden, codigo] of usados.entries()) {
      await knex('tienda_producto_atributos').insert({ producto_id, atributo_id: atributos[codigo].id, orden });
    }
    for (const v of p.variantes) {
      const pares = usados.map((codigo) => [atributos[codigo].id, atributos[codigo].valores[v.valores[codigo]]]);
      const variante_id = await insertar('tienda_variantes', {
        producto_id, sku: v.sku, stock_fisico: v.stock, es_predeterminada: pares.length === 0,
        // Mismo formato que usa el panel: "atributo:valor" ordenado por atributo.
        clave_combinacion: [...pares].sort((a, b) => a[0] - b[0]).map(([a, b]) => `${a}:${b}`).join('|'),
        ...sellos,
      });
      for (const [atributo_id, valor_id] of pares) await knex('tienda_variante_valores').insert({ variante_id, atributo_id, valor_id });
      await knex('tienda_precios').insert({ lista_id: lista.id, variante_id, precio_cent: v.precio_cent, ...sellos });
    }
    const imagen_id = await guardarImagen(await dibujar(p.forma, datos.colores), `${p.slug}.png`);
    await knex('tienda_producto_imagenes').insert({ producto_id, imagen_id, alt: p.nombre, orden: 0, ...sellos });
  }

  for (const { categoria, ...promo } of datos.promociones) {
    const promocion_id = await insertar('tienda_promociones', { ...promo, ...sellos });
    await knex('tienda_promocion_alcances').insert({ promocion_id, tipo: 'categoria', referencia_id: categorias[categoria] });
  }
  for (const cupon of datos.cupones) await knex('tienda_cupones').insert({ ...cupon, ...sellos });
  for (const [orden, medio] of datos.medios.entries()) await knex('tienda_medios_pago').insert({ ...medio, orden, ...sellos });
  for (const [orden, { zonas, ...metodo }] of datos.envios.entries()) {
    const metodo_id = await insertar('tienda_envio_metodos', { ...metodo, orden, ...sellos });
    if (zonas === undefined) continue;
    for (const [i, { cp, ...zona }] of zonas.entries()) {
      const zona_id = await insertar('tienda_envio_zonas', { ...zona, metodo_id, orden: i, ...sellos });
      for (const [cp_desde, cp_hasta] of cp) await knex('tienda_envio_zona_cp').insert({ zona_id, cp_desde, cp_hasta });
    }
  }
  for (const pagina of datos.paginas) await knex('tienda_paginas').insert({ ...pagina, publicada: true, ...sellos });
  const imagenBanner = await guardarImagen(await banner(datos.colores), 'banner.png');
  await knex('tienda_banners').insert({ ...datos.banner, imagen_id: imagenBanner, ...sellos });

  const guardar = (clave, valor) => tienda.servicios.configuracion.guardar({ clave, valor, usuario_id });
  await guardar('marca.logoImagenId', logoId);
  await guardar('seo.imagenId', imagenBanner);
  await guardar('textos.inicio', datos.textos.inicio);
  await guardar('textos.aviso', datos.textos.aviso);
  return true;
}
