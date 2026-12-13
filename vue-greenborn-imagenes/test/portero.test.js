import assert from 'node:assert/strict'
import { test } from 'node:test'
import { crearPortero } from '../src/portero.js'

const servidor = (estados) => {
  const servidor = { pedidos: 0 }
  servidor.pedir = async (token) => {
    servidor.pedidos += 1
    await new Promise((listo) => setTimeout(listo, 2))
    return { status: estados[token] }
  }
  return servidor
}
const estado = (promesa) => promesa.then(({ status }) => status, (error) => error.status)

test('un token rechazado genera un solo pedido; uno nuevo se vuelve a probar', async () => {
  const back = servidor({ vencido: 401, nuevo: 200 })
  const pedir = crearPortero()
  const grilla = (token) => Promise.all(Array.from({ length: 20 }, () => estado(pedir(token, () => back.pedir(token)))))
  assert.deepEqual([...new Set(await grilla('vencido'))], [401])
  assert.equal(back.pedidos, 1)
  assert.deepEqual([...new Set(await grilla('nuevo'))], [200])
  assert.equal(back.pedidos, 21)
})

test('vuelve a probar al vencer el resultado, con un único pedido', async () => {
  let hora = 0
  const estados = { t: 200 }
  const back = servidor(estados)
  const pedir = crearPortero({ vigenciaMs: 100, ahora: () => hora })
  await pedir('t', () => back.pedir('t'))
  hora = 200
  estados.t = 401
  await Promise.all(Array.from({ length: 10 }, () => estado(pedir('t', () => back.pedir('t')))))
  assert.equal(back.pedidos, 2)
})

test('si la prueba se cancela, la hace el siguiente', async () => {
  const back = servidor({ t: 200 })
  const pedir = crearPortero()
  const [cancelado, siguiente] = await Promise.allSettled([
    pedir('t', async () => { throw new Error('cancelado') }),
    pedir('t', () => back.pedir('t')),
  ])
  assert.equal(cancelado.status, 'rejected')
  assert.equal(siguiente.value.status, 200)
})
