import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Writable } from 'node:stream'
import { crearBarraProgreso, formatearBarra, formatearBytes } from '../src/progreso.js'
import { analizarArgumentos } from '../src/cli/ejecutar.js'

test('formatearBarra y formatearBytes', () => {
  assert.equal(formatearBarra(0.5, { ancho: 10 }), '[█████░░░░░]  50%')
  assert.equal(formatearBarra(0, { ancho: 4, detalle: 'x' }), '[░░░░]   0% x')
  assert.equal(formatearBarra(1, { ancho: 4 }), '[████] 100%')
  assert.equal(formatearBarra(Number.NaN, { ancho: 4 }), '[░░░░]   ?%')
  assert.equal(formatearBytes(512), '512 B')
  assert.equal(formatearBytes(1536), '1.5 KB')
  assert.equal(formatearBytes(5 * 1024 * 1024), '5.0 MB')
})

test('barra con salida que no es TTY no escribe retornos de carro y limita líneas', () => {
  const lineas = []
  const salida = new Writable({
    write(trozo, _cod, listo) {
      lineas.push(trozo.toString())
      listo()
    },
  })
  const barra = crearBarraProgreso({ salida, ancho: 4 })
  for (let i = 1; i <= 10; i++) barra.actualizar(i / 10, 'detalle')
  barra.terminar()
  const texto = lineas.join('')
  assert.ok(!texto.includes('\r'))
  assert.match(texto, /100%/)
  assert.ok(lineas.length >= 2 && lineas.length <= 12)
})

test('analizarArgumentos: comando, posicionales y opciones', () => {
  assert.deepEqual(
    analizarArgumentos(['generar', 'Hola', 'mundo', '--modelo', 'kokoro', '-o', 'salida.wav', '--velocidad=1.2']),
    {
      comando: 'generar',
      argumentos: ['Hola', 'mundo'],
      opciones: { modelo: 'kokoro', salida: 'salida.wav', velocidad: '1.2' },
    },
  )
  assert.deepEqual(analizarArgumentos(['--version']), { comando: 'ayuda', argumentos: [], opciones: { version: true } })
  assert.deepEqual(analizarArgumentos(['modelos', '--instalados', '--json']), {
    comando: 'modelos', argumentos: [], opciones: { instalados: true, json: true },
  })
  assert.throws(() => analizarArgumentos(['generar', '--desconocida']), /Opción desconocida/)
  assert.throws(() => analizarArgumentos(['generar', '--modelo']), /Falta el valor/)
})
