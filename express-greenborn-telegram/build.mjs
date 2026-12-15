import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const dist = resolve(import.meta.dirname, 'dist');

await mkdir(dist, { recursive: true });

const shared = {
  entryPoints: [resolve(import.meta.dirname, 'src/index.js')],
  bundle: true,
  platform: 'node',
  target: 'node18',
  packages: 'external',
  sourcemap: true,
};

await Promise.all([
  build({ ...shared, format: 'esm', outfile: resolve(dist, 'index.js') }),
  build({ ...shared, format: 'cjs', outfile: resolve(dist, 'index.cjs') }),
]);

await writeFile(
  resolve(dist, 'index.d.ts'),
  [
    'export interface CampoExtra { name: string; default?: boolean }',
    'export interface TelegramLogger { info?: (...args: unknown[]) => void; warn?: (...args: unknown[]) => void; error?: (...args: unknown[]) => void }',
    'export interface CrearServicioBotsOptions {',
    '  knex: any;',
    '  tabla?: string;',
    '  columnaId?: string;',
    '  camposExtra?: CampoExtra[];',
    '  logger?: TelegramLogger;',
    '  fetchImpl?: (url: string, init?: any) => Promise<any>;',
    '  intentos?: number;',
    '  baseDelayMs?: number;',
    '  timeoutMs?: number;',
    '}',
    'export interface ServicioBots {',
    '  tabla: string;',
    '  columnaId: string;',
    '  listar(): Promise<any[]>;',
    '  obtenerPorId(id: any): Promise<any | null>;',
    '  obtenerPublico(id: any): Promise<any | null>;',
    '  crear(datos: Record<string, any>): Promise<any>;',
    '  actualizar(id: any, cambios: Record<string, any>): Promise<any | null>;',
    '  eliminar(id: any): Promise<boolean>;',
    '  verificarToken(token: string, apiBase?: string): Promise<any>;',
    '  listarChats(token: string, apiBase?: string): Promise<any[]>;',
    '  enviar(bot: any, texto: string, opciones?: { parseMode?: "HTML" | "MarkdownV2" | null }): Promise<boolean>;',
    '  probarEnvio(id: any, texto?: string): Promise<{ sent: boolean; error: string | null }>;',
    '}',
    'export declare class ErrorValidacionBot extends Error {}',
    'export declare class TelegramApiError extends Error { status: number | null; reintentable: boolean; retryAfter: number | null }',
    'export declare function crearServicioBots(options: CrearServicioBotsOptions): ServicioBots;',
    'export declare function validarCamposExtra(campos?: CampoExtra[]): Array<{ name: string; default: boolean }>;',
    'export declare function createTelegramBotsMigration(options?: { tabla?: string; columnaId?: string; camposExtra?: CampoExtra[] }): { up: (knex: any) => Promise<void>; down: (knex: any) => Promise<void> };',
    'export interface SsoLike { authMiddleware: (req: any, res: any, next: any) => any; requirePermission: (...permisos: string[]) => (req: any, res: any, next: any) => any }',
    'export declare function createTelegramBotsRouter(servicio: ServicioBots, options: { sso: SsoLike; recurso?: string; logger?: TelegramLogger }): any;',
    'export declare function crearClienteTelegram(options?: any): any;',
    'export declare function normalizarApiBase(apiBase?: string | null): string;',
    'export declare const API_BASE_DEFAULT: string;',
    'export declare function escaparMarkdownV2(valor: unknown): string;',
    'export declare function parsearChatIds(chatIds: string | null | undefined): string[];',
    'export declare function normalizarChatIds(chatIds: string | string[] | null | undefined): string;',
    '',
  ].join('\n'),
  'utf8',
);

console.log('[build] express-greenborn-telegram dist generado (ESM + CJS + .d.ts)');
