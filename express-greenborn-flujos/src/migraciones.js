// Migración idempotente de las tablas de ejecuciones del motor.
// La tabla de definiciones (`flujos`) la posee el host y no se crea acá.

export function nombresTablas(prefijo) {
  return {
    ejecuciones: `${prefijo}_ejecuciones`,
    pasos: `${prefijo}_ejecucion_pasos`,
  };
}

function columnasEjecuciones() {
  return [
    ['id', (t) => t.increments('id')],
    ['flujo_id', (t) => t.integer('flujo_id').notNullable().index()],
    ['flujo_nombre', (t) => t.string('flujo_nombre', 150).notNullable()],
    ['estado', (t) => t.string('estado', 20).notNullable().index()],
    ['disparo', (t) => t.string('disparo', 20).notNullable()],
    ['nodo_inicio_id', (t) => t.string('nodo_inicio_id', 100).nullable()],
    ['usuario_id', (t) => t.integer('usuario_id').nullable()],
    ['iniciado_en', (t) => t.dateTime('iniciado_en').nullable()],
    ['terminado_en', (t) => t.dateTime('terminado_en').nullable()],
    ['paso_actual', (t) => t.integer('paso_actual').nullable()],
    ['total_pasos', (t) => t.integer('total_pasos').notNullable().defaultTo(0)],
    ['error', (t) => t.text('error').nullable()],
  ];
}

function columnasPasos(tablaEjecuciones) {
  return [
    ['id', (t) => t.increments('id')],
    ['ejecucion_id', (t) => t.integer('ejecucion_id').notNullable().index()
      .references('id').inTable(tablaEjecuciones).onDelete('CASCADE')],
    ['nodo_id', (t) => t.string('nodo_id', 100).notNullable()],
    ['orden', (t) => t.integer('orden').notNullable()],
    ['tipo', (t) => t.string('tipo', 30).notNullable()],
    ['estado', (t) => t.string('estado', 20).notNullable()],
    ['salida', (t) => t.text('salida').nullable()],
    ['codigo_salida', (t) => t.integer('codigo_salida').nullable()],
    ['iniciado_en', (t) => t.dateTime('iniciado_en').nullable()],
    ['terminado_en', (t) => t.dateTime('terminado_en').nullable()],
  ];
}

// Crea la tabla si no existe y agrega las columnas que falten.
async function asegurarTabla(db, nombre, columnas) {
  if (!(await db.schema.hasTable(nombre))) {
    await db.schema.createTable(nombre, (t) => {
      for (const [, definir] of columnas) definir(t);
    });
    return;
  }
  for (const [columna, definir] of columnas) {
    if (!(await db.schema.hasColumn(nombre, columna))) {
      await db.schema.alterTable(nombre, (t) => definir(t));
    }
  }
}

/**
 * Crea las tablas de ejecuciones y pasos si no existen. Se puede correr varias veces.
 * @param {import('knex').Knex} db
 * @param {{ prefijo?: string }} opciones
 */
export async function migrarFlujos(db, { prefijo = 'flujos' } = {}) {
  const nombres = nombresTablas(prefijo);
  await asegurarTabla(db, nombres.ejecuciones, columnasEjecuciones());
  await asegurarTabla(db, nombres.pasos, columnasPasos(nombres.ejecuciones));
  return nombres;
}
