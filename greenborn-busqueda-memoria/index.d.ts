export type Normalizador = (texto: string) => string;

export interface OpcionesTokenizar {
  palabrasVacias?: string[];
  maxPalabras?: number;
  quitarVacias?: boolean;
  normalizar?: Normalizador;
}

export interface OpcionesBuscador<T> {
  /** Identifica la entrada. Obligatoria. */
  clave: (item: T) => unknown;
  /** Texto buscable. Default: item.nombre */
  nombre?: (item: T) => string | null | undefined;
  /** Precio para ordenar. Default: item.precio */
  precio?: (item: T) => unknown;
  /** Valor de precio que significa "no disponible" (va al final). Default -1 */
  precioNoDisponible?: number;
  palabrasVacias?: string[];
  maxPalabras?: number;
  normalizar?: Normalizador;
  /** Comparador opcional de desempate tras el nombre normalizado */
  desempatar?: (a: T, b: T) => number;
}

export interface ResultadoRanking<T> {
  item: T;
  grupo: 1 | 2;
  coincidencias: number;
}

export interface Buscador<T> {
  reconstruir(items: T[]): void;
  agregar(item: T): boolean;
  eliminar(clave: unknown): boolean;
  purgar(predicado: (item: T) => boolean): T[];
  vaciar(): void;
  readonly tamanio: number;
  ranking(termino: string, orden?: string): ResultadoRanking<T>[];
  sugerencias(termino: string, limite?: number): string[];
}

export function crearBuscador<T = any>(opciones: OpcionesBuscador<T>): Buscador<T>;
export function normalizar(texto: string): string;
export function tokenizar(termino: string, opciones?: OpcionesTokenizar): string[];
