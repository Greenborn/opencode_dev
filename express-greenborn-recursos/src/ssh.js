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
export const TOP_IPS_DEFECTO = 10;
export const TOP_IPS_MAX = 50;

const RE_FALLIDO = /Failed (?:password|publickey|keyboard-interactive\/pam|none) for (?:invalid user )?(\S+) from (\S+) port/;
const RE_ACEPTADO = /Accepted (?:password|publickey|keyboard-interactive\/pam) for (\S+) from (\S+) port/;

// Ruido de bots y escáneres: líneas que sshd escribe sin llegar a autenticar. Tipo propio 'escaneo',
// separado de fallido/aceptado (no altera sus conteos). `motivo` indica qué línea lo originó.
// `usuario` y `ip` son el número de grupo de la regex (usuario null si la línea no lo trae).
const PATRONES_ESCANEO = [
  { motivo: 'usuario_invalido', re: /(?:Connection closed by|Disconnected from) invalid user (\S+) (\S+) port/, usuario: 1, ip: 2 },
  { motivo: 'sin_identificacion', re: /Did not receive identification string from (\S+) port/, usuario: null, ip: 1 },
  { motivo: 'protocolo_invalido', re: /Bad protocol version identification '.*?' from (\S+) port/, usuario: null, ip: 1 },
  { motivo: 'demasiados_intentos', re: /Too many authentication failures for (?:invalid user )?(\S+) from (\S+) port/, usuario: 1, ip: 2 },
];
export const MOTIVOS_ESCANEO = PATRONES_ESCANEO.map((p) => p.motivo);

// Separa la fecha ISO del inicio de la línea de `journalctl -o short-iso`. Null si no tiene fecha válida.
function fechaYTexto(linea) {
  const espacio = linea.indexOf(' ');
  if (espacio < 0) return null;
  const ms = Date.parse(linea.slice(0, espacio));
  if (Number.isNaN(ms)) return null;
  return { ms, texto: linea.slice(espacio + 1) };
}

// Convierte una línea de `journalctl -o short-iso` en un evento. Devuelve null si no es un intento.
// "Invalid user X from IP" no se cuenta: OpenSSH registra después la línea "Failed ... for invalid user X"
// del mismo intento, y contar las dos duplicaría los fallidos de usuarios inexistentes.
export function parsearLineaSsh(linea) {
  const partes = fechaYTexto(linea);
  if (!partes) return null;
  const { ms, texto } = partes;
  let m = texto.match(RE_FALLIDO);
  if (m) return { ms, tipo: 'fallido', usuario: m[1], ip: m[2] };
  m = texto.match(RE_ACEPTADO);
  if (m) return { ms, tipo: 'aceptado', usuario: m[1], ip: m[2] };
  return null;
}

// Convierte una línea de ruido de bots/escáneres en un evento tipo 'escaneo'. Null si no es ruido.
export function parsearRuidoSsh(linea) {
  const partes = fechaYTexto(linea);
  if (!partes) return null;
  const { ms, texto } = partes;
  for (const p of PATRONES_ESCANEO) {
    const m = texto.match(p.re);
    if (m) return { ms, tipo: 'escaneo', motivo: p.motivo, usuario: p.usuario ? m[p.usuario] : null, ip: m[p.ip] };
  }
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

  // Devuelve { intentos, escaneos }: intentos fallidos/aceptados y ruido de escáneres, por separado.
  async function leer(minutos) {
    const ahora_ = ahora();
    const clave = String(minutos);
    const previo = cache.get(clave);
    if (previo && previo.expira > ahora_) return previo.datos;

    const desdeSeg = Math.floor((ahora_ - minutos * 60_000) / 1000);
    const args = ['--since', `@${desdeSeg}`, '--no-pager', '-o', 'short-iso'];
    for (const id of IDENTIFICADORES) args.push('-t', id);
    const salida = await ejecutar(args);
    const intentos = [];
    const escaneos = [];
    for (const linea of String(salida).split('\n')) {
      const ev = parsearLineaSsh(linea);
      if (ev) {
        if (ev.ms >= desdeSeg * 1000) intentos.push(ev);
        continue;
      }
      const ruido = parsearRuidoSsh(linea);
      if (ruido && ruido.ms >= desdeSeg * 1000) escaneos.push(ruido);
    }
    const datos = { intentos, escaneos };
    cache.set(clave, { datos, expira: ahora_ + CACHE_MS });
    return datos;
  }

  // Un punto por minuto completo (incluidos los minutos sin intentos), para graficar sin huecos.
  async function intentosPorMinuto(minutos = MINUTOS_DEFECTO) {
    const n = Math.min(MINUTOS_MAX, Math.max(1, minutos));
    const { intentos } = await leer(n);
    const inicio = Math.floor(ahora() / 60_000) - (n - 1);
    const puntos = Array.from({ length: n }, (_, i) => ({
      minuto: new Date((inicio + i) * 60_000).toISOString(),
      fallidos: 0,
      aceptados: 0,
    }));
    let totalFallidos = 0;
    let totalAceptados = 0;
    for (const ev of intentos) {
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
    const { intentos } = await leer(n);
    const ordenados = [...intentos].sort((a, b) => b.ms - a.ms);
    return {
      minutos: n,
      truncado: ordenados.length > tope,
      eventos: ordenados.slice(0, tope).map((ev) => ({ fecha: new Date(ev.ms).toISOString(), tipo: ev.tipo, usuario: ev.usuario, ip: ev.ip })),
    };
  }

  // Resumen del ruido de bots/escáneres en la ventana: total por motivo, IPs distintas y top de IPs.
  async function escaneos(minutos = MINUTOS_DEFECTO, top = TOP_IPS_DEFECTO) {
    const n = Math.min(MINUTOS_MAX, Math.max(1, minutos));
    const tope = Math.min(TOP_IPS_MAX, Math.max(1, top));
    const { escaneos: lista } = await leer(n);
    const porMotivo = Object.fromEntries(MOTIVOS_ESCANEO.map((m) => [m, 0]));
    const porIp = new Map();
    for (const ev of lista) {
      porMotivo[ev.motivo] += 1;
      porIp.set(ev.ip, (porIp.get(ev.ip) ?? 0) + 1);
    }
    const topIps = [...porIp]
      .sort((a, b) => b[1] - a[1])
      .slice(0, tope)
      .map(([ip, total]) => ({ ip, total }));
    return { minutos: n, total: lista.length, por_motivo: porMotivo, ips_distintas: porIp.size, top_ips: topIps };
  }

  return { intentosPorMinuto, eventos, escaneos };
}
