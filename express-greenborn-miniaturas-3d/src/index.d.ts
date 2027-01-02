export type CodigoError = 'MODELO_INVALIDO' | 'RECURSO_EXTERNO' | 'TIEMPO_AGOTADO' | 'NAVEGADOR_NO_DISPONIBLE';

export class ErrorMiniatura extends Error {
  constructor(codigo: CodigoError, mensaje: string, opciones?: { cause?: unknown });
  codigo: CodigoError;
}

export interface OpcionesRender {
  contenido: Buffer;
  formato: 'glb' | 'gltf' | 'fbx';
  /** Archivos externos de un glTF, indexados por la URI que usa el modelo. */
  recursos?: Map<string, Buffer>;
  /** Lado del PNG en píxeles (16 a 2048). Por defecto 512. */
  lado?: number;
  navegador: { executablePath: string };
  /** Por defecto 60000. */
  timeoutMs?: number;
  signal?: AbortSignal;
}

export function renderizarModelo(opciones: OpcionesRender): Promise<Buffer>;
