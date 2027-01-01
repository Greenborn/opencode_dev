// Utilidades comunes de los tests. Requieren ffmpeg en el PATH y Chromium (CHROMIUM_PATH o el de Playwright).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before } from 'node:test';
import { chromium } from 'playwright-core';

export const navegador = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};
export const directorio = join(import.meta.dirname, 'animaciones');
export const logger = { warn() {}, error() {} };

export async function verificarEntorno() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    await (await chromium.launch(navegador)).close();
  } catch (error) {
    throw new Error(`Faltan requisitos de los tests (ffmpeg, ffprobe y Chromium; definir CHROMIUM_PATH=/usr/bin/chromium): ${error.message}`);
  }
}

/** Carpeta temporal del archivo de test, creada antes y borrada después. */
export function usarTemporal() {
  const carpeta = { ruta: null };
  before(async () => {
    await verificarEntorno();
    carpeta.ruta = await mkdtemp(join(tmpdir(), 'canvas-recorder-test-'));
  });
  after(async () => {
    if (carpeta.ruta) await rm(carpeta.ruta, { recursive: true, force: true });
  });
  return carpeta;
}

export async function escribirEjecutable(archivo, contenido) {
  await writeFile(archivo, contenido);
  await chmod(archivo, 0o755);
  return archivo;
}

export const sondear = (archivo) =>
  JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-count_frames', '-show_streams', '-of', 'json', archivo,
  ])).streams[0];

/** Fila central de un cuadro, como arreglo de [r, g, b]. */
export function fila(archivo, cuadro, ancho, y = 20) {
  const datos = execFileSync('ffmpeg', [
    '-v', 'error', '-i', archivo, '-vf', `select=eq(n\\,${cuadro}),crop=${ancho}:2:0:${y}`,
    '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
  ]);
  return Array.from({ length: ancho }, (_, i) => [...datos.subarray(i * 3, i * 3 + 3)]);
}
export const anchoRojo = (pixeles) => pixeles.filter(([r, g, b]) => r > 150 && g < 100 && b < 100).length;
export const cerca = (valor, esperado, margen) =>
  assert.ok(Math.abs(valor - esperado) <= margen, `${valor} no está a ±${margen} de ${esperado}`);

/** HTML mínimo con un canvas de 64x64. */
export const lienzo = (cuerpo) => `<!doctype html><body style="margin:0;background:#000"><canvas width="64" height="64"></canvas>${cuerpo}`;
