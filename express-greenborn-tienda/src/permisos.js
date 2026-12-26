const ABM = ['listar', 'ver', 'crear', 'editar', 'eliminar'];
const de = (recurso, acciones) => acciones.map((a) => `tienda_${recurso}.${a}`);

export const PERMISOS = Object.freeze([
  ...de('productos', [...ABM, 'importar']),
  ...de('marcas', ABM),
  ...de('categorias', ABM),
  ...de('atributos', ABM),
  ...de('stock', ['ver', 'ajustar']),
  ...de('precios', ['ver', 'editar', 'masivo']),
  ...de('promociones', ABM),
  ...de('cupones', ABM),
  ...de('pedidos', ['ver', 'gestionar']),
  ...de('pagos', ['confirmar', 'reembolsar']),
  ...de('clientes', ['ver', 'editar']),
  ...de('envios', ABM),
  ...de('medios_pago', ABM),
  ...de('contenidos', ABM),
  ...de('solicitudes', ['listar', 'ver', 'editar']),
  ...de('configuracion', ['ver', 'editar']),
  ...de('tablero', ['ver']),
  ...de('auditoria', ['ver']),
  ...de('avisos', ['ver', 'reintentar']),
]);

const empiezan = (...recursos) => PERMISOS.filter((p) => recursos.some((r) => p.startsWith(`tienda_${r}.`)));

/**
 * El orden importa: en una base vacía CLIENTE queda con id 3, que es el
 * `defaultRoleId` de sso-back, para que un alta por defecto no reciba permisos.
 */
export const ROLES = Object.freeze([
  { nombre: 'TIENDA_ADMIN', descripcion: 'Acceso total a la tienda', permisos: PERMISOS },
  { nombre: 'TIENDA_CATALOGO', descripcion: 'Catálogo, stock y precios', permisos: empiezan('productos', 'marcas', 'categorias', 'atributos', 'stock', 'precios') },
  { nombre: 'CLIENTE', descripcion: 'Cliente de la tienda', permisos: [] },
  {
    nombre: 'TIENDA_PEDIDOS',
    descripcion: 'Pedidos y clientes, sin reembolsos',
    permisos: [...empiezan('pedidos', 'clientes', 'solicitudes'), 'tienda_pagos.confirmar'],
  },
]);
