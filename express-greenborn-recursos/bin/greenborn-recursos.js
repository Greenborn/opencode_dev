#!/usr/bin/env node
import dotenv from 'dotenv';
import { iniciarServidor } from '../src/index.js';

dotenv.config({ quiet: true }); // .env del directorio desde el que se ejecuta

try {
  const server = await iniciarServidor({
    apiKey: process.env.API_KEY,
    port: Number(process.env.PORT) || undefined,
    host: process.env.HOST || undefined,
  });
  const { address, port } = server.address();
  console.log(`[recursos] Escuchando en http://${address}:${port}`);
} catch (err) {
  console.error(`[recursos] ${err.message}`);
  process.exit(1);
}
