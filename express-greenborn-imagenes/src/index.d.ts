import type { RequestHandler, Router } from 'express';
import type { Recorte } from './optimizar.js';

export { optimizarImagen } from './optimizar.js';
export type { OpcionesOptimizar, Recorte, ResultadoOptimizar } from './optimizar.js';

export type Formato = 'webp' | 'jpeg' | 'png' | 'avif';

export interface Guardado {
  ancho: number;
  alto: number;
  ppp?: number;
  ajuste?: 'contener' | 'recortar' | 'rellenar';
  /** Color `#rrggbb` de los bordes con `rellenar`. */
  fondo?: string;
  formato?: Formato;
  calidad?: number;
  sinPerdida?: boolean | 'auto';
  ampliar?: boolean;
}

/** Pública, o visible con todos los permisos listados (vacío: cualquier usuario con sesión). */
export type Acceso = 'publico' | { permisos: string[] };

export interface OpcionesImagenes {
  directorio: string;
  guardado: Guardado;
  anchos?: readonly number[];
  miniaturas?: { formato?: Formato; calidad?: number; pregenerar?: boolean };
  maxPixeles?: number;
  conservarOriginal?: boolean;
  /** Objeto de `createSsoAuth`. Obligatorio para restringir el acceso. */
  sso?: {
    authMiddleware: RequestHandler;
    requirePermission: (...permisos: string[]) => RequestHandler;
  } | null;
  /** Acceso de las imágenes que no lo indican al guardarse. */
  acceso?: Acceso | null;
  logger?: Pick<Console, 'warn' | 'error'>;
}

export interface Imagen {
  id: string;
  nombre: string | null;
  ancho: number;
  alto: number;
  ppp: number;
  formato: Formato;
  mime: string;
  bytes: number;
  creada: string;
  publica: boolean;
  permisos: string[];
  anchos: number[];
  recorte?: Recorte | null;
  original?: { ancho: number; alto: number; formato: string; extension: string; bytes: number } | null;
}

export interface Imagenes {
  guardar(entrada: Buffer | string, opciones?: { nombre?: string | null; acceso?: Acceso | null; medidas?: Partial<Guardado>; recorte?: Recorte | null; conservarOriginal?: boolean }): Promise<Imagen>;
  /** Descarga una imagen http(s) pública (sin redes privadas) y la guarda como `guardar()`. */
  guardarDesdeUrl(url: string, opciones?: { nombre?: string | null; acceso?: Acceso | null; medidas?: Partial<Guardado>; recorte?: Recorte | null; conservarOriginal?: boolean; maxBytes?: number; timeoutMs?: number }): Promise<Imagen>;
  obtener(id: string): Promise<Imagen>;
  guardada(id: string): Promise<{ archivo: string; mime: string }>;
  miniatura(id: string, ancho: number): Promise<{ ancho: number; archivo: string; mime: string }>;
  original(id: string): Promise<{ archivo: string; ancho: number; alto: number; formato: string; extension: string; bytes: number }>;
  cambiarAcceso(id: string, acceso: Acceso): Promise<Imagen>;
  eliminar(id: string): Promise<void>;
  anchos: number[];
  router: Router;
}

export const ANCHOS_PANTALLA: readonly number[];

export class ErrorImagen extends Error {
  codigo: string;
  http: number;
}

export function createImagenes(opciones: OpcionesImagenes): Imagenes;

export declare function descargarImagen(url: string, opciones?: { maxBytes?: number; timeoutMs?: number }): Promise<Buffer>;
export declare function ipPrivada(ip: string): boolean;
