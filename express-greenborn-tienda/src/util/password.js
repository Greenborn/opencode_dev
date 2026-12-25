import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derivar = promisify(scrypt);
const PARAMETROS = { N: 16384, r: 8, p: 1 };
const LARGO = 64;

/** `scrypt$N$r$p$sal$hash`: los parámetros viajan con el hash. */
export async function hashPassword(password) {
  if (typeof password !== 'string' || password === '') throw new Error('hashPassword: la contraseña es obligatoria');
  const sal = randomBytes(16);
  const hash = await derivar(password, sal, LARGO, PARAMETROS);
  const { N, r, p } = PARAMETROS;
  return ['scrypt', N, r, p, sal.toString('base64'), hash.toString('base64')].join('$');
}

export async function verificarPassword(password, guardado) {
  if (typeof password !== 'string' || typeof guardado !== 'string') return false;
  const [algoritmo, N, r, p, sal, hash] = guardado.split('$');
  if (algoritmo !== 'scrypt' || !hash) return false;
  const esperado = Buffer.from(hash, 'base64');
  const obtenido = await derivar(password, Buffer.from(sal, 'base64'), esperado.length, { N: Number(N), r: Number(r), p: Number(p) });
  return timingSafeEqual(obtenido, esperado);
}
