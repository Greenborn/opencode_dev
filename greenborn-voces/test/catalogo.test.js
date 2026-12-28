import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CATALOGO, IDIOMA_ESPEAK, IDIOMAS_POCKET, IDIOMAS_SUPERTONIC, MODELO_KITTEN, MODELO_POCKET, MODELO_POR_DEFECTO, modeloPorId, ordenarPorHumanidad, roboticidadDe, vozDeModelo } from '../src/catalogo.js'
import { normalizarIdiomaPocket, resolverVozPocket } from '../src/proveedores/pocket.js'
import { resolverVozKitten } from '../src/proveedores/kitten.js'

test('ids de modelo únicos y URLs https de releases/modelos oficiales', () => {
  const ids = CATALOGO.map((m) => m.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const modelo of CATALOGO) {
    assert.match(modelo.url, /^https:\/\/(github\.com\/k2-fsa\/sherpa-onnx\/releases\/download\/tts-models|github\.com\/kyutai-labs\/pocket-tts\/releases|huggingface\.co\/KittenML\/kitten-tts-2-mini)/)
    assert.ok(modelo.tamanoMB > 0)
    assert.ok(modelo.voces.length > 0)
    assert.ok(modelo.voces.some((v) => v.id === modelo.vozPorDefecto))
    assert.ok(Number.isInteger(modelo.humanidad) && modelo.humanidad >= 0 && modelo.humanidad <= 10, `humanidad inválida en ${modelo.id}`)
    for (const voz of modelo.voces) {
      assert.equal(typeof voz.sid, 'number')
      assert.ok(voz.idioma)
      assert.ok(voz.nombre)
      assert.ok(voz.genero === 'femenino' || voz.genero === 'masculino')
    }
  }
})

test('modelo por defecto es Supertonic 3 y es el de mayor humanidad', () => {
  const modelo = modeloPorId(MODELO_POR_DEFECTO)
  assert.ok(modelo)
  assert.equal(modelo.tipo, 'supertonic')
  assert.equal(modelo.voces.length, 10)
  assert.equal(modelo.humanidad, 9)
  assert.equal(roboticidadDe(modelo), 1)
  const ordenados = ordenarPorHumanidad(CATALOGO)
  assert.equal(ordenados[0].id, MODELO_POR_DEFECTO)
  for (let i = 1; i < ordenados.length; i++) {
    assert.ok(ordenados[i - 1].humanidad >= ordenados[i].humanidad)
  }
  const kokoro = modeloPorId('kokoro-int8-multi-lang-v1_0')
  assert.equal(kokoro.voces.length, 54)
  assert.ok(modelo.humanidad > kokoro.humanidad)
})

test('voces de Supertonic: 5 femeninas, 5 masculinas y 31 idiomas', () => {
  const modelo = modeloPorId(MODELO_POR_DEFECTO)
  assert.deepEqual(modelo.voces.map((v) => v.sid), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  assert.equal(modelo.voces.filter((v) => v.genero === 'femenino').length, 5)
  assert.equal(modelo.voces.filter((v) => v.genero === 'masculino').length, 5)
  assert.ok(IDIOMAS_SUPERTONIC.includes('es'))
  assert.equal(IDIOMAS_SUPERTONIC.length, 31)
  assert.equal(vozDeModelo(modelo).id, 'F1')
  assert.equal(vozDeModelo(modelo, 'm5').sid, 9)
})

test('voces de Kokoro con sid único y mapas a espeak', () => {
  const kokoro = modeloPorId('kokoro-int8-multi-lang-v1_0')
  const sids = kokoro.voces.map((v) => v.sid)
  assert.equal(new Set(sids).size, kokoro.voces.length)
  assert.equal(Math.max(...sids), 53)
  const dora = kokoro.voces.find((v) => v.id === 'ef_dora')
  assert.equal(dora.sid, 28)
  assert.equal(dora.idioma, 'es')
  assert.equal(IDIOMA_ESPEAK['es'], 'es')
  assert.equal(IDIOMA_ESPEAK['en-US'], 'en-us')
  assert.equal(vozDeModelo(kokoro, 'EM_SANTA').sid, 53)
  assert.equal(vozDeModelo(kokoro).id, 'ef_dora')
  assert.equal(vozDeModelo(kokoro, 'no_existe'), null)
})

test('voces Piper derivadas del id del modelo', () => {
  const piper = modeloPorId('vits-piper-es_ES-davefx-medium-int8')
  assert.equal(piper.tipo, 'vits')
  assert.equal(piper.voces.length, 1)
  assert.equal(piper.voces[0].id, 'es_ES-davefx-medium')
  assert.equal(piper.vozPorDefecto, piper.voces[0].id)
})


test('Pocket TTS en catálogo: 7 idiomas, voces nativas y humanidad 8', () => {
  const pocket = modeloPorId(MODELO_POCKET)
  assert.ok(pocket)
  assert.equal(pocket.tipo, 'pocket')
  assert.equal(pocket.humanidad, 8)
  assert.equal(roboticidadDe(pocket), 2)
  assert.deepEqual(pocket.idiomas, IDIOMAS_POCKET)
  assert.equal(pocket.idiomas.length, 7)
  assert.equal(pocket.voces.length, 6)
  assert.equal(vozDeModelo(pocket).id, 'lola')
  assert.equal(vozDeModelo(pocket, 'LOLA').idioma, 'es')
  assert.ok(pocket.voces.find((v) => v.id === 'alba').idiomas.includes('nl'))
  assert.ok(ordenarPorHumanidad(CATALOGO).some((m) => m.id === MODELO_POCKET))
})

test('Pocket TTS: selección de voz e idioma coherente', () => {
  const pocket = modeloPorId(MODELO_POCKET)
  assert.equal(normalizarIdiomaPocket(undefined), 'es')
  assert.equal(normalizarIdiomaPocket('es-MX'), 'es')
  assert.equal(normalizarIdiomaPocket('EN'), 'en')
  assert.equal(normalizarIdiomaPocket('xx'), 'es')
  const porDefecto = resolverVozPocket(pocket)
  assert.equal(porDefecto.voz.id, 'lola')
  assert.equal(porDefecto.idioma, 'es')
  const ingles = resolverVozPocket(pocket, undefined, 'en')
  assert.equal(ingles.voz.id, 'alba')
  assert.equal(ingles.idioma, 'en')
  const neerlandes = resolverVozPocket(pocket, 'alba', 'nl')
  assert.equal(neerlandes.voz.id, 'alba')
  assert.equal(neerlandes.idioma, 'nl')
  assert.throws(() => resolverVozPocket(pocket, 'lola', 'en'), /no habla en/)
  assert.throws(() => resolverVozPocket(pocket, undefined, 'xx'), /Idioma no soportado/)
  assert.throws(() => resolverVozPocket(pocket, 'nadie'), /Voz desconocida/)
})


test('Kitten TTS 2 Mini en catálogo: 13 voces en español y humanidad 8', () => {
  const kitten = modeloPorId(MODELO_KITTEN)
  assert.ok(kitten)
  assert.equal(kitten.tipo, 'kitten')
  assert.equal(kitten.humanidad, 8)
  assert.deepEqual(kitten.idiomas, ['es'])
  assert.equal(kitten.voces.length, 13)
  assert.equal(vozDeModelo(kitten).id, 'lucia')
  assert.equal(vozDeModelo(kitten, 'VINCENT').genero, 'masculino')
  const sids = kitten.voces.map((v) => v.sid)
  assert.equal(new Set(sids).size, 13)
  const eleccion = resolverVozKitten(kitten)
  assert.equal(eleccion.voz.id, 'lucia')
  assert.equal(eleccion.clave, 'lucia')
  assert.equal(eleccion.idioma, 'es')
  assert.equal(resolverVozKitten(kitten, 'diego', 'es-AR').clave, 'diego')
  assert.throws(() => resolverVozKitten(kitten, 'nadie'), /Voz desconocida/)
  assert.throws(() => resolverVozKitten(kitten, undefined, 'en'), /solo incluye español/)
})
