// Monta el componente real (y el dist instalado de tree-view) sin DOM, con un renderer mínimo.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compileScript, parse } from 'vue/compiler-sfc'
import { createRenderer, h, nextTick, reactive, ref } from 'vue'

const fuente = readFileSync(new URL('../src/components/GbDirectoryPicker.vue', import.meta.url), 'utf8')
const { descriptor } = parse(fuente)
const codigo = compileScript(descriptor, { id: 'picker', inlineTemplate: true }).content
  .replace(/^\s*import '@greenborn\/vue-greenborn-tree-view\/style\.css'.*$/m, '')
  .replace(/from (['"])(vue|@greenborn\/vue-greenborn-tree-view)\1/g, (_, c, m) => `from '${import.meta.resolve(m)}'`)
const { default: Picker } = await import(`data:text/javascript,${encodeURIComponent(codigo)}`)

const nodo = (tipo, text = '') => ({ tipo, text, props: {}, hijos: [], padre: null })
const quitar = (n) => { if (n.padre) n.padre.hijos.splice(n.padre.hijos.indexOf(n), 1); n.padre = null }
const { createApp } = createRenderer({
  createElement: (t) => nodo(t),
  createText: (t) => nodo('#text', t),
  createComment: () => nodo('#comment'),
  setText: (n, t) => { n.text = t },
  setElementText: (n, t) => { n.hijos = [nodo('#text', t)] },
  insert: (n, padre, ancla) => {
    quitar(n)
    n.padre = padre
    const i = ancla ? padre.hijos.indexOf(ancla) : -1
    padre.hijos.splice(i < 0 ? padre.hijos.length : i, 0, n)
  },
  remove: quitar,
  parentNode: (n) => n.padre,
  nextSibling: (n) => n.padre?.hijos[n.padre.hijos.indexOf(n) + 1] ?? null,
  patchProp: (n, clave, _previo, valor) => { n.props[clave] = valor },
})

const texto = (n) => n.tipo === '#comment' ? '' : n.text + n.hijos.map(texto).join('')
const buscar = (n, clase) => [
  ...(String(n.props.class ?? '').split(' ').includes(clase) ? [n] : []),
  ...n.hijos.flatMap((h) => buscar(h, clase)),
]
async function asentar() {
  await new Promise((r) => setImmediate(r))
  await nextTick()
}

const fuenteCarga = (...rutas) => async () => rutas.map((ruta) => ({ ruta, nombre: ruta.slice(1), tieneHijos: false }))

async function montar(t, iniciales) {
  const emitidos = []
  const props = reactive({ cargarDirectorios: fuenteCarga('/a', '/b'), ...iniciales })
  const expuesto = ref(null)
  const raiz = nodo('root')
  const app = createApp({
    render: () => h(Picker, {
      ...props,
      ref: expuesto,
      'onUpdate:modelValue': (v) => emitidos.push(['update', v]),
      onSeleccionar: (v) => emitidos.push(['seleccionar', v]),
    }),
  })
  app.mount(raiz)
  t.after(() => app.unmount())
  await asentar()
  return {
    props,
    emitidos,
    expuesto,
    valor: () => texto(buscar(raiz, 'gb-directory-picker__actual-valor')[0]),
    filas: () => buscar(raiz, 'gb-tree-view__fila'),
    resaltadas: () => buscar(raiz, 'gb-tree-view__fila--seleccionado').map((f) => texto(f).trim()),
    reintentar: () => buscar(raiz, 'gb-directory-picker__reintentar')[0],
    nombres: () => buscar(raiz, 'gb-directory-picker__nombre').map(texto),
  }
}

test('sin modelValue: sin selección, y el click emite seleccionar y update:modelValue', async (t) => {
  const m = await montar(t)
  assert.equal(m.valor(), 'Ninguna')
  m.filas()[1].props.onClick()
  await asentar()
  assert.equal(m.valor(), '/b')
  assert.deepEqual(m.resaltadas(), ['b'])
  assert.deepEqual(m.emitidos, [['update', '/b'], ['seleccionar', '/b']])
})

test('modelValue fija el valor inicial y sigue los cambios sin emitir', async (t) => {
  const m = await montar(t, { modelValue: '/a' })
  assert.equal(m.valor(), '/a')
  assert.deepEqual(m.resaltadas(), ['a'])
  m.props.modelValue = '/b'
  await asentar()
  assert.deepEqual(m.resaltadas(), ['b'])
  m.props.modelValue = null
  await asentar()
  assert.equal(m.valor(), 'Ninguna')
  assert.deepEqual(m.resaltadas(), [])
  assert.deepEqual(m.emitidos, [])
})

test('cambiar la función de carga recarga y reinicia la selección', async (t) => {
  const m = await montar(t, { modelValue: '/a' })
  m.props.cargarDirectorios = fuenteCarga('/x')
  await asentar()
  assert.deepEqual(m.nombres(), ['x'])
  assert.equal(m.valor(), 'Ninguna')
  assert.deepEqual(m.emitidos, [['update', '']])
})

test('si cambian a la vez la función y modelValue, se conserva el valor nuevo', async (t) => {
  const m = await montar(t, { modelValue: '/a' })
  Object.assign(m.props, { cargarDirectorios: fuenteCarga('/x'), modelValue: '/x' })
  await asentar()
  assert.equal(m.valor(), '/x')
  assert.deepEqual(m.emitidos, [])
})

test('tras un error inicial se registra, se puede reintentar y el botón desaparece', async (t) => {
  const errores = t.mock.method(console, 'error', () => {})
  let falla = true
  const m = await montar(t, {
    cargarDirectorios: async () => {
      if (falla) throw new Error('sin red')
      return [{ ruta: '/a', nombre: 'a' }]
    },
  })
  assert.ok(m.reintentar())
  assert.ok(errores.mock.calls.some((c) => c.arguments[0].startsWith('[gb-directory-picker]')))
  falla = false
  m.reintentar().props.onClick()
  await asentar()
  assert.equal(m.reintentar(), undefined)
  assert.deepEqual(m.nombres(), ['a'])
})

test('refrescar() expuesto recarga sin perder la selección', async (t) => {
  let rutas = ['/a']
  const m = await montar(t, { cargarDirectorios: () => fuenteCarga(...rutas)(), modelValue: '/a' })
  rutas = ['/a', '/b']
  await m.expuesto.value.refrescar()
  await asentar()
  assert.deepEqual(m.nombres(), ['a', 'b'])
  assert.deepEqual(m.resaltadas(), ['a'])
})
