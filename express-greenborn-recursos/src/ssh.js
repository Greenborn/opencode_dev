import { execFile } from 'node:child_process';

// Intentos de inicio de sesión SSH leídos del journal de sshd (OpenSSH 9.8+ registra desde
// `sshd-session`, por eso se filtran ambos identificadores). Solo lectura: no escribe nada.
const IDENTIFICADORES = ['sshd', 'sshd-session'];
const TIMEOUT_JOURNAL_MS = 10_000;
const MAX_BUFFER = 64 * 1024 * 1024;
const CACHE_MS = 30_000;
export const MINUTOS_DEFECTO = 60;
export const MINUTOS_MAX = 1440;
export const LIMITE_EVENTOS_DEFECTO = 500;
export const LIMITE_EVENTOS_MAX = 2000;

const RE_FALLIDO = /Failed (?:password|publickey|keyboard-interactive\/pam|none) for (?:invalid user )?(\S+) from (\S+) port/;
const RE_ACEPTADO = /Accepted (?:password|publickey|keyboard-interactive\/pam) for (\S+) from (\S+) port/;

// Convierte una línea de `journalctl -o short-iso` en un evento. Devuelve null si no es un intento.
// "Invalid user X from IP" no se cuenta: OpenSSH registra después la línea "Failed ... for invalid user X"
// del mismo intento, y contar las dos duplicaría los fallidos de usuarios inexistentes.
export function parsearLineaSsh(linea) {
  const espacio = linea.indexOf(' ');
  if (espacio < 0) return null;
  const fecha = linea.slice(0, espacio);
  const ms = Date.parse(fecha);
  if (Number.isNaN(ms)) return null;
  const texto = linea.slice(espacio + 1);
  let m = texto.match(RE_FALLIDO);
  if (m) return { ms, tipo: 'fallido', usuario: m[1], ip: m[2] };
  m = texto.match(RE_ACEPTADO);
  if (m) return { ms, tipo: 'aceptado', usuario: m[1], ip: m[2] };
  return null;
}

// Ejecutor por defecto: journalctl sin shell (argumentos en array).
function journalctl(args) {
  return new Promise((resolve, reject) => {
    execFile('journalctl', args, { timeout: TIMEOUT_JOURNAL_MS, maxBuffer: MAX_BUFFER }, (err, stdout) => {
      if (err) reject(err);
      else resolve(stdout);
    });
  });
}

export function crearLectorSsh({ ejecutar = journalctl, ahora = () => Date.now() } = {}) {
  const cache = new Map();

  async function leer(minutos) {
    const ahora_ = ahora();
    const clave = String(minutos);
    const previo = cache.get(clave);
    if (previo && previo.expira > ahora_) return previo.eventos;

    const desdeSeg = Math.floor((ahora_ - minutos * 60_000) / 1000);
    const args = ['--since', `@${desdeSeg}`, '--no-pager', '-o', 'short-iso'];
    for (const id of IDENTIFICADORES) args.push('-t', id);
    const salida = await ejecutar(args);
    const eventos = [];
    for (const linea of String(salida).split('\n')) {
      const ev = parsearLineaSsh(linea);
      if (ev && ev.ms >= desdeSeg * 1000) eventos.push(ev);
    }
    cache.set(clave, { eventos, expira: ahora_ + CACHE_MS });
    return eventos;
  }

  // Un punto por minuto completo (incluidos los minutos sin intentos), para graficar sin huecos.
  async function intentosPorMinuto(minutos = MINUTOS_DEFECTO) {
    const n = Math.min(MINUTOS_MAX, Math.max(1, minutos));
    const eventos = await leer(n);
    const inicio = Math.floor(ahora() / 60_000) - (n - 1);
    const puntos = Array.from({ length: n }, (_, i) => ({
      minuto: new Date((inicio + i) * 60_000).toISOString(),
      fallidos: 0,
      aceptados: 0,
    }));
    let totalFallidos = 0;
    let totalAceptados = 0;
    for (const ev of eventos) {
      const i = Math.floor(ev.ms / 60_000) - inicio;
      if (i < 0 || i >= n) continue;
      if (ev.tipo === 'fallido') {
        puntos[i].fallidos += 1;
        totalFallidos += 1;
      } else {
        puntos[i].aceptados += 1;
        totalAceptados += 1;
      }
    }
    return { minutos: n, total_fallidos: totalFallidos, total_aceptados: totalAceptados, puntos };
  }

  // Detalle de cada intento (IP, usuario, tipo), del más reciente al más antiguo.
  async function eventos(minutos = MINUTOS_DEFECTO, limite = LIMITE_EVENTOS_DEFECTO) {
    const n = Math.min(MINUTOS_MAX, Math.max(1, minutos));
    const tope = Math.min(LIMITE_EVENTOS_MAX, Math.max(1, limite));
    const todos = await leer(n);
    const ordenados = [...todos].sort((a, b) => b.ms - a.ms);
    return {
      minutos: n,
      truncado: ordenados.length > tope,
      eventos: ordenados.slice(0, tope).map((ev) => ({ fecha: new Date(ev.ms).toISOString(), tipo: ev.tipo, usuario: ev.usuario, ip: ev.ip })),
    };
  }

  return { intentosPorMinuto, eventos };
}
