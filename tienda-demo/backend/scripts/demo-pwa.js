/**
 * Compila el front, publica el HTML y levanta el back en el 5175 (un solo origen), porque
 * `vite dev` no registra el service worker. Perfil: TIENDA_PERFIL, o ferretería.
 */
import { execFileSync } from 'node:child_process';
import { RAIZ_FRONT } from '../src/entorno.js';

const perfil = process.env.TIENDA_PERFIL === undefined ? 'ferreteria' : process.env.TIENDA_PERFIL;
const env = { ...process.env, TIENDA_PERFIL: perfil, PORT: '5175' };
execFileSync('npm', ['run', 'build'], { cwd: RAIZ_FRONT, env, stdio: 'inherit' });
Object.assign(process.env, env);
const { conEstatico } = await import('./estatico.js');
const { DIST } = await import('../src/entorno.js');
await conEstatico((estatico) => estatico.publicar({ compilado: DIST }));
if (process.exitCode === 1) throw new Error('No se pudo publicar el HTML estático');
await import('../src/index.js');
