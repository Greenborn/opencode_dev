import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** Fecha ISO-8601 UTC del reloj inyectado. */
export const ahoraIso = (ctx) => ctx.reloj().toISOString();

/** Agrega `actualizado_en` y, si `nuevo`, `creado_en`. */
export function sellar(ctx, datos, { nuevo = false } = {}) {
  const ahora = ahoraIso(ctx);
  return nuevo ? { ...datos, creado_en: ahora, actualizado_en: ahora } : { ...datos, actualizado_en: ahora };
}

/** Hooks de `createCrudRouter` que ponen las fechas y ejecutan `alCambiar` tras cada escritura. */
export function hooksSellado(ctx, { alCambiar = async () => {} } = {}) {
  return {
    antesCrear: async (req, datos) => sellar(ctx, datos, { nuevo: true }),
    antesEditar: async (req, datos) => sellar(ctx, datos),
    despuesCrear: async (req, fila) => alCambiar(req, 'crear', fila),
    despuesEditar: async (req, fila) => alCambiar(req, 'editar', fila),
    despuesEliminar: async (req, fila) => alCambiar(req, 'eliminar', fila),
  };
}

/** Usa la transacción dada o abre una nueva. */
export const enTransaccion = (ctx, trx, fn) => (trx ? fn(trx) : ctx.knex.transaction(fn));

/** Transacción de nivel superior (knex guarda en `parentTransaction` la que contiene a un punto de guardado). */
export const transaccionRaiz = (trx) => (trx.parentTransaction ? transaccionRaiz(trx.parentTransaction) : trx);

/**
 * Ejecuta `fn` recién cuando lo escrito con `trx` está confirmado: si es un punto de
 * guardado, espera además a las transacciones que lo contienen. No bloquea al llamador.
 */
export function despuesDelCommit(ctx, trx, fn) {
  trx.executionPromise.then(
    () => (trx.parentTransaction ? despuesDelCommit(ctx, trx.parentTransaction, fn) : fn()),
    (error) => ctx.logger.log(`[tienda] transacción revertida, no se avisa nada: ${error?.message}`),
  ).catch((error) => ctx.logger.error('[tienda] falló un aviso posterior al commit:', error));
}

const avisosPendientes = new WeakMap();

/**
 * Emite `evento` una sola vez cuando confirma la transacción que contiene a `trx`. Con
 * `variante_ids` se juntan los de todas las llamadas; si alguna no los da, va sin ids.
 */
export function avisarAlConfirmar(ctx, trx, evento, variante_ids) {
  const raiz = transaccionRaiz(trx);
  if (!avisosPendientes.has(raiz)) avisosPendientes.set(raiz, new Map());
  const pendientes = avisosPendientes.get(raiz);
  const nuevo = !pendientes.has(evento);
  if (nuevo) pendientes.set(evento, new Set());
  const ids = pendientes.get(evento);
  if (variante_ids === undefined) pendientes.set(evento, null);
  else if (ids !== null) variante_ids.forEach((id) => ids.add(id));
  if (!nuevo) return;
  despuesDelCommit(ctx, raiz, () => {
    const juntados = pendientes.get(evento);
    return ctx.eventos.emitir(evento, juntados === null ? {} : { variante_ids: [...juntados] });
  });
}

export const slugificar = (texto) => String(texto)
  .normalize('NFD').replace(/\p{M}/gu, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 150)
  .replace(/-+$/, '');

export const generarToken = (bytes = 32) => randomBytes(bytes).toString('base64url');

export const hashToken = (token) => createHash('sha256').update(String(token)).digest('hex');

export function compararSeguro(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Token de acceso de un pedido de invitado: se puede regenerar, no se guarda en claro. */
export const derivarTokenPedido = (secreto, codigo) =>
  createHmac('sha256', secreto).update(`pedido:${codigo}`).digest('base64url');

/** Código de un solo uso (6 dígitos) de una solicitud: se deriva al enviarlo, no se guarda. */
export const derivarCodigoVerificacion = (secreto, codigo, emitidoEn) =>
  String(createHmac('sha256', secreto).update(`solicitud:${codigo}:${emitidoEn}`).digest().readUInt32BE(0) % 1000000).padStart(6, '0');

export const reglasPaginacion = (maximo = 100, porDefecto = 20) => ({
  pagina: { tipo: 'entero', min: 1, porDefecto: 1 },
  por_pagina: { tipo: 'entero', min: 1, max: maximo, porDefecto },
});

/** Pagina un query builder ya filtrado y ordenado: `{ items, total, pagina, por_pagina }`. */
export async function paginar(consulta, { pagina, por_pagina }) {
  const [{ total }] = await consulta.clone().clearSelect().clearOrder().count({ total: '*' });
  const items = await consulta.clone().limit(por_pagina).offset((pagina - 1) * por_pagina);
  return { items, total: Number(total), pagina, por_pagina };
}
