import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Writable } from 'node:stream'
import { crearBarraProgreso, formatearBarra, formatearBytes } from '../src/progreso.js'
import { analizarArgumentos, ejecutar } from '../src/cli/ejecutar.js'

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

test('sin parámetros y sin TTY muestra la ayuda', async () => {
  const trozos = []
  const stdout = new Writable({ write(t, _c, listo) { trozos.push(t.toString()); listo() } })
  const stdin = { isTTY: false }
  const codigo = await ejecutar([], { stdout, stderr: stdout, stdin, entorno: {}, cwd: '/tmp' })
  assert.equal(codigo, 0)
  const salida = trozos.join('')
  assert.match(salida, /modo interactivo/)
  assert.match(salida, /Uso:/)
})

test('modelos muestra humanidad/roboticidad ordenado por humanidad y filtra voces multi', async () => {
  const ejecutarCon = async (argv) => {
    const trozos = []
    const stdout = new Writable({ write(t, _c, listo) { trozos.push(t.toString()); listo() } })
    const codigo = await ejecutar(argv, { stdout, stderr: stdout, stdin: { isTTY: false }, entorno: {}, cwd: '/tmp/gb-voces-test' })
    return { codigo, salida: trozos.join('') }
  }
  const modelos = await ejecutarCon(['modelos', '--json'])
  assert.equal(modelos.codigo, 0)
  const lista = JSON.parse(modelos.salida)
  assert.equal(lista[0].id, 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11')
  assert.equal(lista[0].humanidad, 9)
  assert.equal(lista[0].roboticidad, 1)
  for (let i = 1; i < lista.length; i++) assert.ok(lista[i - 1].humanidad >= lista[i].humanidad)
  const texto = await ejecutarCon(['modelos'])
  assert.match(texto.salida, /Humanidad 9\/10 · Roboticidad 1\/10/)
  const voces = await ejecutarCon(['voces', '--idioma', 'es', '--json'])
  const entrada = JSON.parse(voces.salida).find((m) => m.modelo === 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11')
  assert.ok(entrada)
  assert.ok(entrada.voces.some((v) => v.id === 'F1'))
  assert.equal(entrada.humanidad, 9)
})
