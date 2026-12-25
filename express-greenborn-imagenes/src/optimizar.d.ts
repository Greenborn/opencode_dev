export type Formato = 'webp' | 'jpeg' | 'png' | 'avif';

/** Píxeles de la imagen original ya orientada según EXIF. */
export interface Recorte {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

export interface OpcionesOptimizar {
  ancho?: number | null;
  alto?: number | null;
  ajuste?: 'contener' | 'recortar' | 'rellenar';
  /** Color `#rrggbb` de los bordes con `rellenar`. */
  fondo?: string;
  ampliar?: boolean;
  recorte?: Recorte | null;
  formato?: Formato;
  calidad?: number;
  sinPerdida?: boolean | 'auto';
  ppp?: number | null;
  maxPixeles?: number;
  logger?: Pick<Console, 'warn'>;
}

export interface ResultadoOptimizar {
  data: Buffer;
  info: {
    ancho: number;
    alto: number;
    formato: Formato;
    extension: string;
    mime: string;
    bytes: number;
    sinPerdida: boolean;
    recorte: Recorte | null;
    original: { ancho: number; alto: number; formato: string; extension: string; bytes: number };
  };
}

export function optimizarImagen(entrada: Buffer | string, opciones?: OpcionesOptimizar): Promise<ResultadoOptimizar>;

export const FORMATOS: Record<Formato, { extension: string; mime: string }>;

export class ErrorImagen extends Error {
  codigo: string;
  http: number;
}
