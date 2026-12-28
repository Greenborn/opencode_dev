import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CATALOGO, IDIOMA_ESPEAK, MODELO_POR_DEFECTO, modeloPorId, vozDeModelo } from '../src/catalogo.js'

test('ids de modelo únicos y URLs https del release de sherpa-onnx', () => {
  const ids = CATALOGO.map((m) => m.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const modelo of CATALOGO) {
    assert.match(modelo.url, /^https:\/\/github\.com\/k2-fsa\/sherpa-onnx\/releases\/download\/tts-models\//)
    assert.ok(modelo.tamanoMB > 0)
    assert.ok(modelo.voces.length > 0)
    assert.ok(modelo.voces.some((v) => v.id === modelo.vozPorDefecto))
    for (const voz of modelo.voces) {
      assert.equal(typeof voz.sid, 'number')
      assert.ok(voz.idioma)
      assert.ok(voz.nombre)
      assert.ok(voz.genero === 'femenino' || voz.genero === 'masculino')
    }
  }
})

test('modelo por defecto existe y es Kokoro', () => {
  const modelo = modeloPorId(MODELO_POR_DEFECTO)
  assert.ok(modelo)
  assert.equal(modelo.tipo, 'kokoro')
  assert.equal(modelo.voces.length, 54)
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
