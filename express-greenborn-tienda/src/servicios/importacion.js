// Dueño: agente 3A. Firmas y contrato en CONTRATO.md.
import { ErrorTienda, errorValidacion } from '../errores.js';
import { desdeDecimal } from '../dominio/dinero.js';
import { sellar, slugificar } from '../util/comun.js';
import { desneutralizar, leerCsv } from '../catalogo/csv.js';
import { crearAdminCatalogo } from '../catalogo/admin.js';
import { slugLibre } from '../catalogo/comun.js';

export const MAXIMO_FILAS = 2000;
export const COLUMNAS = Object.freeze([
  'sku', 'slug', 'nombre', 'descripcion', 'marca', 'categoria', 'atributos', 'precio', 'precio_tachado',
  'stock', 'estado', 'codigo_barras', 'peso_g',
]);
const ESTADOS = ['borrador', 'publicado', 'archivado'];
const LARGOS = { sku: 80, nombre: 200, descripcion: 20000, codigo_barras: 80 };

/** Marca para revertir la transacción de la vista previa sin tratarlo como falla. */
class Revertir extends Error {}

function filasDe(csv) {
  const [encabezado, ...filas] = leerCsv(csv);
  if (!encabezado || filas.length === 0) throw errorValidacion({ csv: 'El archivo no tiene filas' });
  const columnas = encabezado.map((c) => c.toLowerCase());
  const desconocidas = columnas.filter((c) => !COLUMNAS.includes(c));
  if (desconocidas.length > 0) throw errorValidacion({ csv: `Columnas desconocidas: ${desconocidas.join(', ')}` });
  if (new Set(columnas).size !== columnas.length) throw errorValidacion({ csv: 'Hay columnas repetidas' });
  if (!columnas.includes('sku')) throw errorValidacion({ csv: 'Falta la columna sku' });
  if (filas.length > MAXIMO_FILAS) throw errorValidacion({ csv: `Máximo ${MAXIMO_FILAS} filas` });
  return filas.map((celdas) => Object.fromEntries(
    columnas.map((c, i) => [c, celdas[i]]).filter(([, v]) => v !== undefined && v !== '')
      .map(([c, v]) => [c, desneutralizar(v)]),
  ));
}

const fallo = (campo, mensaje) => errorValidacion({ [campo]: mensaje });

function convertir(fila) {
  if (!fila.sku) throw fallo('sku', 'Es obligatorio');
  for (const [campo, max] of Object.entries(LARGOS)) {
    if (fila[campo] !== undefined && fila[campo].length > max) throw fallo(campo, `Máximo ${max} caracteres`);
  }
  const salida = { ...fila };
  for (const campo of ['precio', 'precio_tachado']) {
    if (fila[campo] === undefined) continue;
    const cent = desdeDecimal(fila[campo]);
    if (cent === null || cent < 0) throw fallo(campo, 'Importe inválido (ej. 1234,50)');
    salida[campo] = cent;
  }
  for (const campo of ['stock', 'peso_g']) {
    if (fila[campo] === undefined) continue;
    if (!/^\d{1,9}$/.test(fila[campo])) throw fallo(campo, 'Debe ser un entero mayor o igual a cero');
    salida[campo] = Number(fila[campo]);
  }
  if (fila.estado !== undefined && !ESTADOS.includes(fila.estado)) throw fallo('estado', `Debe ser uno de: ${ESTADOS.join(', ')}`);
  if (fila.atributos !== undefined) {
    salida.atributos = fila.atributos.split('|').map((par) => {
      const [nombre, valor, ...sobra] = par.split('=').map((x) => x.trim());
      if (!slugificar(nombre) || !valor || sobra.length > 0) throw fallo('atributos', 'Formato: Talle=M|Color=Rojo');
      return { nombre, valor };
    });
  }
  return salida;
}

export function crearServicioImportacion(ctx) {
  const admin = crearAdminCatalogo(ctx);
  const nuevo = (datos) => sellar(ctx, datos, { nuevo: true });
  const insertar = async (db, tabla, datos) => {
    const [{ id }] = await db(tabla).insert(nuevo(datos)).returning('id');
    return id;
  };

  async function marcaDe(db, nombre) {
    const slug = slugificar(nombre);
    if (!slug) throw fallo('marca', 'Nombre inválido');
    let existente = await db('tienda_marcas').where({ slug }).first('id');
    // El slug de una marca puede no derivar de su nombre (así sale en la exportación).
    if (!existente) existente = await db('tienda_marcas').where({ nombre }).first('id');
    return existente ? existente.id : insertar(db, 'tienda_marcas', { nombre, slug });
  }

  /** Ruta "Ropa > Remeras": busca cada nivel entre las hijas del anterior y crea lo que falte. */
  async function categoriaDe(db, ruta) {
    let padre_id = null;
    for (const nombre of ruta.split('>').map((x) => x.trim())) {
      if (!slugificar(nombre)) throw fallo('categoria', 'Formato: Padre > Hija');
      const hermanas = await db('tienda_categorias').where({ padre_id }).select('id', 'nombre');
      const existente = hermanas.find((c) => slugificar(c.nombre) === slugificar(nombre));
      padre_id = existente ? existente.id : await insertar(db, 'tienda_categorias', {
        padre_id, nombre, slug: await slugLibre(db, 'tienda_categorias', nombre),
      });
    }
    return padre_id;
  }

  async function atributosDe(db, pares) {
    const salida = [];
    for (const { nombre, valor } of pares) {
      const codigo = slugificar(nombre);
      let atributo = await db('tienda_atributos').where({ codigo }).first('id');
      if (!atributo) atributo = await db('tienda_atributos').where({ nombre }).first('id');
      const atributo_id = atributo ? atributo.id : await insertar(db, 'tienda_atributos', { nombre, codigo });
      const valores = await db('tienda_atributo_valores').where({ atributo_id }).select('id', 'valor');
      const existente = valores.find((v) => slugificar(v.valor) === slugificar(valor));
      const valor_id = existente ? existente.id : await insertar(db, 'tienda_atributo_valores', { atributo_id, valor });
      salida.push({ atributo_id, valor_id });
    }
    if (new Set(salida.map((p) => p.atributo_id)).size !== salida.length) throw fallo('atributos', 'Atributo repetido');
    return salida;
  }

  /** Aplica una fila. `nuevos` recuerda los productos creados en este archivo (clave: slug o nombre). */
  async function aplicarFila(db, fila, { usuario_id, nuevos }) {
    const existente = await db('tienda_variantes').where({ sku: fila.sku }).first();
    const producto = {};
    if (fila.nombre !== undefined) producto.nombre = fila.nombre;
    if (fila.descripcion !== undefined) producto.descripcion_md = fila.descripcion;
    if (fila.marca !== undefined) producto.marca_id = await marcaDe(db, fila.marca);
    if (fila.categoria !== undefined) producto.categoria_principal_id = await categoriaDe(db, fila.categoria);
    const pares = fila.atributos === undefined ? [] : await atributosDe(db, fila.atributos);
    const variante = {};
    if (fila.codigo_barras !== undefined) variante.codigo_barras = fila.codigo_barras;
    if (fila.peso_g !== undefined) variante.peso_g = fila.peso_g;

    let accion = 'actualizar';
    let producto_id;
    let variante_id;
    let grupo = null;
    if (existente) {
      ({ producto_id, id: variante_id } = existente);
      if (pares.length > 0) {
        const actuales = await db('tienda_variante_valores').where({ variante_id });
        if (actuales.length !== pares.length || !pares.every((p) => actuales.some((a) => a.valor_id === p.valor_id))) {
          throw fallo('atributos', 'La importación no cambia los atributos de una variante existente');
        }
      }
      if (Object.keys(variante).length > 0) await admin.editarVariante(producto_id, variante_id, variante, { trx: db });
    } else {
      const clave = fila.slug ? slugificar(fila.slug) : slugificar(fila.nombre ?? '');
      const destino = nuevos.has(clave) ? { id: nuevos.get(clave) }
        : fila.slug ? await db('tienda_productos').where({ slug: clave }).first('id') : null;
      const datos = { ...variante, sku: fila.sku, valor_ids: pares.map((p) => p.valor_id) };
      if (destino) {
        accion = 'variante';
        producto_id = destino.id;
        variante_id = (await admin.crearVariante(producto_id, datos, { trx: db })).id;
      } else {
        if (!fila.nombre) throw fallo('nombre', 'Es obligatorio para un producto nuevo');
        accion = 'crear';
        const { estado, ...resto } = { ...producto, estado: fila.estado };
        producto_id = await admin.crear({
          ...resto,
          ...(estado === undefined ? {} : { estado }),
          ...(fila.slug ? { slug: fila.slug } : {}),
          atributo_ids: pares.map((p) => p.atributo_id),
          variantes: [datos],
        }, { trx: db });
        ({ id: variante_id } = await db('tienda_variantes').where({ sku: fila.sku }).first('id'));
        grupo = clave;
      }
    }

    if (accion !== 'crear') {
      if (fila.estado !== undefined) producto.estado = fila.estado;
      if (Object.keys(producto).length > 0) await admin.editar(producto_id, producto, { trx: db });
    }

    let precio_cambiado = false;
    if (fila.precio !== undefined) {
      const datos = { variante_id, precio_cent: fila.precio, origen: 'importacion', usuario_id };
      if (fila.precio_tachado !== undefined) datos.precio_tachado_cent = fila.precio_tachado;
      const precio = await ctx.servicios.precios.fijarPrecio(datos, { trx: db, sinAviso: true });
      precio_cambiado = precio.anterior_cent !== precio.precio_cent;
    } else if (fila.precio_tachado !== undefined) {
      throw fallo('precio_tachado', 'Requiere la columna precio');
    }
    if (fila.stock !== undefined) {
      const { stock_fisico } = await db('tienda_variantes').where({ id: variante_id }).first('stock_fisico');
      if (stock_fisico !== fila.stock) {
        await ctx.servicios.stock.ajustar(
          { variante_id, nuevo_fisico: fila.stock, tipo: 'importacion', motivo: 'Importación CSV', usuario_id },
          { trx: db, sinAviso: true },
        );
      }
    }
    return { accion, producto_id, grupo, precio_cambiado };
  }

  /**
   * Procesa todas las filas en una transacción, cada una en su punto de guardado.
   * Con errores, o en la vista previa, no queda nada escrito.
   */
  async function procesar({ csv, usuario_id = null }, { guardar }) {
    const filas = filasDe(csv);
    const resumen = { total: filas.length, crear: 0, variante: 0, actualizar: 0, errores: 0 };
    const detalle = [];
    let conPrecios = false;
    let preciosCambiados = 0;
    try {
      await ctx.knex.transaction(async (trx) => {
        const nuevos = new Map();
        const skus = new Set();
        for (const [i, cruda] of filas.entries()) {
          const linea = { fila: i + 2, sku: cruda.sku ?? null, accion: null, errores: null };
          try {
            const fila = convertir(cruda);
            if (skus.has(fila.sku)) throw fallo('sku', 'Repetido en el archivo');
            skus.add(fila.sku);
            const { accion, producto_id, grupo, precio_cambiado } = await trx.transaction((db) => aplicarFila(db, fila, { usuario_id, nuevos }));
            if (grupo !== null) nuevos.set(grupo, producto_id);
            if (fila.precio !== undefined) conPrecios = true;
            if (precio_cambiado) preciosCambiados += 1;
            linea.accion = accion;
            resumen[accion] += 1;
          } catch (error) {
            // Los errores de datos se informan por fila; cualquier otro aborta la importación.
            if (!(error instanceof ErrorTienda) || error.http >= 500) throw error;
            ctx.logger.log(`[tienda] importación, fila ${linea.fila}: ${error.message}`);
            linea.errores = error.errores ?? { '': error.message };
            resumen.errores += 1;
          }
          detalle.push(linea);
        }
        if (!guardar || resumen.errores > 0) throw new Revertir();
      });
    } catch (error) {
      if (!(error instanceof Revertir)) throw error;
    }
    return { resumen, detalle, conPrecios, preciosCambiados };
  }

  return {
    async previsualizar({ csv }) {
      const { resumen, detalle } = await procesar({ csv }, { guardar: false });
      return { resumen, detalle };
    },

    async aplicar({ csv, usuario_id }) {
      const { resumen, detalle, conPrecios, preciosCambiados } = await procesar({ csv, usuario_id }, { guardar: true });
      if (resumen.errores > 0) {
        throw new ErrorTienda('IMPORTACION_CON_ERRORES', 'El archivo tiene errores: no se importó nada', { datos: { resumen, detalle } });
      }
      await ctx.eventos.emitir('catalogo.cambiado', {});
      if (conPrecios) await ctx.eventos.emitir('precios.cambiados', {});
      await ctx.eventos.emitir('importacion.aplicada', {
        filas: resumen.total, altas: resumen.crear, variantes: resumen.variante, actualizaciones: resumen.actualizar,
      });
      if (preciosCambiados > 0) await ctx.eventos.emitir('precios.lote_aplicado', { accion: 'importacion', total: preciosCambiados });
      return { resumen, detalle };
    },
  };
}
