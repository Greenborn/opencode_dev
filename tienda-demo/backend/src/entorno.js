/** Lectura de `.env` y rutas de la demo. Lo requerido se valida; no hay valores implícitos. */
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import dotenv from 'dotenv';
import { PERFILES } from './configuraciones/index.js';

export const RAIZ_BACK = fileURLToPath(new URL('..', import.meta.url));
export const RAIZ_DEMO = fileURLToPath(new URL('../..', import.meta.url));
export const RAIZ_FRONT = join(RAIZ_DEMO, 'frontend');
export const PLANTILLA = join(RAIZ_FRONT, 'index.html');
export const DIST = join(RAIZ_FRONT, 'dist');

/** Carga `backend/.env` sin pisar lo que ya venga del entorno. */
export function cargarEnv() {
  const resultado = dotenv.config({ path: join(RAIZ_BACK, '.env') });
  if (resultado.error) throw new Error(`No se pudo leer backend/.env (ejecutá "npm run preparar"): ${resultado.error.message}`);
  return process.env;
}

export function requerida(env, nombre) {
  const valor = env[nombre];
  if (typeof valor !== 'string' || valor === '') throw new Error(`Falta ${nombre} en backend/.env`);
  return valor;
}

export function puerto(env, nombre) {
  const valor = Number(requerida(env, nombre));
  if (!Number.isInteger(valor) || valor < 0 || valor > 65535) throw new Error(`${nombre} no es un puerto válido`);
  return valor;
}

/** La demo solo habla con simuladores locales: nunca con Mercado Pago ni el SGI reales. */
export function urlLocal(env, nombre) {
  const valor = requerida(env, nombre);
  const { hostname } = new URL(valor);
  if (!['127.0.0.1', 'localhost'].includes(hostname)) throw new Error(`${nombre} debe apuntar a localhost (simulador), no a ${hostname}`);
  return valor;
}

export function perfilDe(env) {
  const perfil = requerida(env, 'TIENDA_PERFIL');
  if (!Object.hasOwn(PERFILES, perfil)) throw new Error(`TIENDA_PERFIL debe ser uno de: ${Object.keys(PERFILES).join(', ')}`);
  return perfil;
}

/** Cada perfil tiene su base, sus imágenes y su carpeta pública. */
export function carpetasDe(perfil, raiz = RAIZ_DEMO) {
  const datos = join(raiz, 'datos', perfil);
  return {
    datos,
    base: join(datos, 'tienda.db'),
    imagenes: join(datos, 'imagenes'),
    comprobantes: join(datos, 'comprobantes'),
    trabajo: join(datos, 'trabajo'),
    publico: join(raiz, 'publico', perfil),
  };
}
