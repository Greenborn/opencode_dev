import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CATALOGO, IDIOMAS_CANARY, MODELO_POR_DEFECTO, modeloPorId, ordenarModelos } from '../src/catalogo.js'

test('catálogo: ids únicos y campos completos', () => {
  const ids = CATALOGO.map((modelo) => modelo.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const modelo of CATALOGO) {
    assert.ok(modelo.id)
    assert.ok(modelo.nombre)
    assert.ok(modelo.descripcion)
    assert.ok(['whisper', 'moonshine', 'nemoCtc', 'nemoTransducer', 'canary'].includes(modelo.tipo), modelo.id)
    assert.ok(modelo.idiomas.length > 0)
    assert.ok(modelo.tamanoMB > 0)
    assert.ok(modelo.calidad >= 1 && modelo.calidad <= 5)
    assert.ok(modelo.velocidad >= 1 && modelo.velocidad <= 5)
    assert.ok(modelo.url.endsWith(`${modelo.id}.tar.bz2`))
  }
})

test('catálogo: incluye modelos específicos de español y el recomendado existe', () => {
  const espanoles = CATALOGO.filter((modelo) => modelo.idiomas.includes('es'))
  assert.ok(espanoles.length >= 3)
  assert.ok(modeloPorId(MODELO_POR_DEFECTO))
  assert.equal(modeloPorId(MODELO_POR_DEFECTO).recomendado, true)
  for (const idioma of IDIOMAS_CANARY) {
    assert.ok(modeloPorId('sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr-int8').idiomas.includes(idioma))
  }
})

test('modeloPorId devuelve null si no existe', () => {
  assert.equal(modeloPorId('no-existe'), null)
})

test('ordenarModelos respeta los distintos criterios', () => {
  const porRecomendado = ordenarModelos(CATALOGO)
  assert.equal(porRecomendado[0].recomendado, true)
  const porTamano = ordenarModelos(CATALOGO, 'tamano')
  for (let i = 1; i < porTamano.length; i++) assert.ok(porTamano[i - 1].tamanoMB <= porTamano[i].tamanoMB)
  const porId = ordenarModelos(CATALOGO, 'id')
  assert.deepEqual(porId.map((m) => m.id), [...porId.map((m) => m.id)].sort((a, b) => a.localeCompare(b)))
  const porCalidad = ordenarModelos(CATALOGO, 'calidad')
  assert.equal(porCalidad[0].calidad, 5)
  const porVelocidad = ordenarModelos(CATALOGO, 'velocidad')
  assert.equal(porVelocidad[0].velocidad, 5)
})
