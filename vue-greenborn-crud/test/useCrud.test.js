// Prueba useCrud desde dist/ (importa componentes .vue): ejecutar antes `npm run build`.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import { useCrud } from '../dist/vue-greenborn-crud.js'

const { modals_, ocultar_modal } = useModal()
const activos = () => modals_.value.filter((m) => m.activo)
const alertas = () => activos().filter((m) => m.config_modal.cssClass !== undefined)
const PERMISOS = ['p.listar', 'p.crear', 'p.editar', 'p.eliminar']
const CAMPOS = [{ field: 'n', headerName: 'N', type: 'text' }]

beforeEach(() => ocultar_modal())

function crear(http) {
  const llamadas = []
  const registrar = (metodo) => async (...args) => {
    llamadas.push([metodo, ...args])
    const fn = http[metodo]
    return fn === undefined ? { status: true, data: {} } : fn(...args)
  }
  const crud = useCrud({
    recurso: 'p', endpoint: '/p', permisos: PERMISOS, campos: CAMPOS, formulario: { componente: { render: () => null } },
    http: { get: registrar('get'), post: registrar('post'), put: registrar('put'), delete: registrar('delete') },
  })
  const tabla = { refrescos: 0, refresh() { this.refrescos += 1 } }
  crud.setTabla(tabla)
  return { crud, llamadas, tabla }
}

test('F01: el formulario personalizado guarda una vez, se cierra y refresca', async () => {
  const { crud, llamadas, tabla } = crear({})
  crud.abrirCrear()
  const [formulario] = activos()
  const codigo = formulario.code // el slot se reutiliza para la alerta de éxito
  const resultado = await formulario.parametros.guardar({ n: 'a' })
  assert.equal(resultado.ok, true)
  assert.equal(llamadas.length, 1)
  assert.equal(tabla.refrescos, 1)
  assert.equal(activos().some((m) => m.code === codigo), false)
})

test('F01/F03: si el guardado falla el formulario sigue abierto con los errores', async () => {
  const { crud, tabla } = crear({ post: () => ({ status: false, message: 'Datos inválidos', errors: { n: 'Repetido' } }) })
  crud.abrirCrear()
  const [formulario] = activos()
  const codigo = formulario.code // el slot se reutiliza para la alerta de éxito
  const resultado = await formulario.parametros.guardar({ n: 'a' })
  assert.equal(resultado.ok, false)
  assert.equal(resultado.errores.n, 'Repetido')
  assert.equal(tabla.refrescos, 0)
  assert.equal(activos().some((m) => m.code === codigo), true)
})

test('F02: alertas y confirmación usan texto plano', async () => {
  const { crud } = crear({ delete: () => ({ status: false, message: '<img src=x>' }) })
  crud.confirmarEliminar({ id: '<b>1</b>' })
  const [confirmacion] = activos()
  assert.equal(confirmacion.parametros.texto_plano, true)
  confirmacion.parametros.botones_footer.find((b) => b.label === 'Sí').onClick()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(alertas().length, 1)
  assert.equal(alertas()[0].parametros.texto_plano, true)
})

test('F07: el id se codifica en la URL de edición y borrado', async () => {
  const { crud, llamadas } = crear({})
  await crud.ejecutar('editar', 'a/b?c', {})
  await crud.ejecutar('editar', 7, {})
  crud.confirmarEliminar({ id: 'a/b?c' })
  activos()[0].parametros.botones_footer.find((b) => b.label === 'Sí').onClick()
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(llamadas.map((l) => l[1]), ['/p/a%2Fb%3Fc', '/p/7', '/p/a%2Fb%3Fc'])
})

test('F08: las causas del back aparecen en la alerta y en el mensaje devuelto', async () => {
  const cuerpo = { status: false, message: 'Parámetros de listado inválidos', errors: { search: 'La tabla no tiene campos buscables' } }
  const lanza = () => { throw Object.assign(new Error('400'), { response: { data: cuerpo } }) }
  for (const get of [lanza, () => cuerpo]) {
    ocultar_modal()
    const { crud } = crear({ get })
    const res = await crud.api.list({ page: 1 })
    assert.match(res.message, /La tabla no tiene campos buscables/)
    assert.equal(alertas().length, 1)
    assert.match(alertas()[0].parametros.texto, /La tabla no tiene campos buscables/)
  }
})

test('F10: un listado abortado no alerta ni actualiza; uno vigente sí; sin señal se envía { params }', async () => {
  const controlador = new AbortController()
  controlador.abort()
  const falla = crear({ get: () => { throw new Error('cancelado') } })
  assert.equal((await falla.crud.api.list({ page: 1 }, controlador.signal)).status, false)
  assert.equal(alertas().length, 0)
  await falla.crud.api.list({ page: 1 }, new AbortController().signal)
  assert.equal(alertas().length, 1)

  const responde = crear({ get: () => ({ status: true, data: { rows: [], fields_def: CAMPOS, paginacion: { tamanoDefecto: 5, tamanoMaximo: 5 } } }) })
  await responde.crud.api.list({ page: 1 }, controlador.signal)
  assert.equal(responde.crud.paginacion.value, null)
  await responde.crud.api.list({ page: 1 })
  assert.deepEqual(Object.keys(responde.llamadas.at(-1)[2]), ['params'])
  assert.equal(responde.crud.paginacion.value.tamanoDefecto, 5)
})
