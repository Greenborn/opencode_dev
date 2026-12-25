// Constantes del formato de datos. Son parte del contrato: también están fijadas en los shaders.

/** Lado de un chunk en tiles: 32 = 2^5. Fijo, para usar desplazamientos en lugar de divisiones. */
export const LADO_CHUNK = 32;
export const BITS_CHUNK = 5;
export const MASCARA_CHUNK = 31;
export const CELDAS_CHUNK = 1024;

/** Celda Uint16: bits 0 a 12, id (0 = vacía); bit 13, diagonal; bit 14, vertical; bit 15, horizontal. */
export const MASCARA_ID = 0x1fff;
export const ID_MAXIMO = 0x1fff;
export const VOLTEO_D = 0x2000;
export const VOLTEO_V = 0x4000;
export const VOLTEO_H = 0x8000;
export const MASCARA_VOLTEO = 0xe000;

/** Directorio de chunks residentes en GPU: 64 x 64 entradas toroidales por capa. */
export const LADO_DIRECTORIO = 64;
export const CAPAS_MAXIMAS = 16;

/** Banderas por chunk (almacen.banderas). */
export const CHUNK_OPACO = 1;     // las 1024 celdas tienen un tile totalmente opaco
export const CHUNK_ANIMADO = 2;   // alguna celda tiene un tile animado
