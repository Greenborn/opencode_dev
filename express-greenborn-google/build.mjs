import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const dist = resolve(import.meta.dirname, 'dist');

await mkdir(dist, { recursive: true });

const shared = {
  entryPoints: [resolve(import.meta.dirname, 'src/index.js')],
  bundle: true,
  platform: 'node',
  target: 'node22',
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
    'export interface CreateGoogleOptions {',
    "  mode: 'multi' | 'single';",
    '  encryptionKey: string;',
    '  knex?: any;',
    '  sqlitePath?: string;',
    '  tablePrefix?: string;',
    '  clientJson?: string | object;',
    '  scopes?: readonly string[];',
    '  logger?: { error: (...args: unknown[]) => void };',
    '  apis?: any;',
    '  createOAuthClient?: (options: any) => any;',
    '}',
    'export function createGoogle(options: CreateGoogleOptions): any;',
    'export function createGoogleMigration(options?: { tablePrefix?: string }): { up: (knex: any) => Promise<void>; down: (knex: any) => Promise<void> };',
    'export function parseClientJson(input: string | object | Uint8Array): { clientId: string; clientSecret: string; redirectUris: string[] };',
    'export const DEFAULT_SCOPES: readonly string[];',
    'export class GoogleError extends Error { code: string; status: number; constructor(code: string, message: string, status?: number); }',
    'export default createGoogle;',
    '',
  ].join('\n'),
  'utf8',
);
