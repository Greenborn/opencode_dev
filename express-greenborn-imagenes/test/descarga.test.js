import assert from 'node:assert/strict';
import { test } from 'node:test';
import { descargarImagen, ipPrivada } from '../src/descarga.js';

test('ipPrivada rechaza loopback, redes privadas y reservadas', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fc00::1', 'fe80::1', '::ffff:10.0.0.5']) {
    assert.equal(ipPrivada(ip), true, ip);
  }
});

test('ipPrivada acepta direcciones públicas', () => {
  for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) assert.equal(ipPrivada(ip), false, ip);
});

test('descargarImagen rechaza URLs que no son http(s) o llevan credenciales', async () => {
  await assert.rejects(descargarImagen('no es url'), { codigo: 'URL_INVALIDA' });
  await assert.rejects(descargarImagen('ftp://ejemplo.com/a.png'), { codigo: 'URL_INVALIDA' });
  await assert.rejects(descargarImagen('https://user:clave@ejemplo.com/a.png'), { codigo: 'URL_INVALIDA' });
});

test('descargarImagen no conecta a loopback', async () => {
  await assert.rejects(descargarImagen('http://127.0.0.1:9/a.png'), { codigo: 'URL_NO_PERMITIDA' });
});
