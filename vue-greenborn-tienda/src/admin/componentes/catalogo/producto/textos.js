/** "Talle: M, Color: Rojo" a partir de los valores de la variante. */
export function textoVariante(variante, atributos) {
  const partes = []
  for (const a of atributos) {
    const valor = a.valores.find((v) => variante.valor_ids.includes(v.id))
    if (valor) partes.push(`${a.nombre}: ${valor.valor}`)
  }
  return partes.length ? partes.join(', ') : 'Única'
}
