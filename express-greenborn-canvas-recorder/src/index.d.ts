export type FormatoVideo = 'mp4' | 'webm' | 'gif';

export type ModoGrabacion = 'cuadros' | 'captura';

export interface LimitesGrabacion {
  duracionMaxima?: number;
  fpsMaximo?: number;
  ladoMaximo?: number;
  tiempoCargaMs?: number;
  tiempoCuadroMs?: number;
  tiempoTotalMs?: number;
}
export interface CanvasRecorderConfig {
  directorio: string;
  directorioSalida?: string;
  ffmpegPath?: string;
  navegador?: Record<string, any>;
  hostsPermitidos?: string[];
  limites?: LimitesGrabacion;
  concurrencia?: number;
  maximoEnCola?: number;
  retencionMs?: number;
  /** Trabajos en cola y grabando por usuario. Requiere `obtenerUsuarioId`. */
  maximoPorUsuario?: number | null;
  authMiddleware?: (req: any, res: any, next: any) => any;
  obtenerUsuarioId?: (req: any) => string | number | null | undefined;
  servirAnimaciones?: boolean;
  logger?: { warn: (...args: unknown[]) => void; error: (...args: unknown[]) => void };
}
export interface OpcionesGrabacion {
  path: string;
  duracion: number;
  fps?: number;
  formato?: FormatoVideo;
  selector?: string;
  ancho?: number;
  alto?: number;
  refresco?: number;
  esperarSenal?: boolean;
  fondo?: string | null;
  modo?: ModoGrabacion;
}
export interface ResultadoGrabacion {
  archivo: string;
  formato: FormatoVideo;
  ancho: number;
  alto: number;
  fps: number;
  cuadros: number;
  duracion: number;
  avisos: string[];
}
export interface CanvasRecorder {
  router: any;
  grabar(
    opciones: OpcionesGrabacion,
    destino: { archivo: string; alProgresar?: (progreso: number) => void; signal?: AbortSignal }
  ): Promise<ResultadoGrabacion>;
  cerrar(): Promise<void>;
}
export class ErrorGrabacion extends Error {
  constructor(codigo: string, mensaje: string, http?: number);
  codigo: string;
  http: number;
  mensajePublico: string;
}
export const FORMATOS: FormatoVideo[];
export const MODOS: ModoGrabacion[];
export const LIMITES_POR_DEFECTO: Required<LimitesGrabacion>;
export function createCanvasRecorder(config: CanvasRecorderConfig): CanvasRecorder;
export default createCanvasRecorder;
