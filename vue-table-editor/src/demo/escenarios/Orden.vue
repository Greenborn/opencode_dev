<template>
  <Guia titulo="Orden numérico de textos (modo cliente)">
    <li>Ordená "Cantidad (texto)": ascendente = vacíos, números (-2.5, 5, 9, 10, 100, 1000) y al final texto (abc, x10). Nunca 10, 100, 9.</li>
    <li>La columna "Texto" se ordena alfabéticamente (item 1, item 10, item 2) porque no tiene forma de número.</li>
    <li>"1.000" (con punto) se toma como el decimal 1; "1,5" no es número para el orden y queda con el texto.</li>
  </Guia>
  <div class="caja">
    <TablaDemo nombre="orden" :data="datos" :config="{}" />
  </div>
</template>

<script setup>
import Guia from '../Guia.vue'
import TablaDemo from '../TablaDemo.vue'

const valores = ['10', '9', '100', '-2.5', '', null, 'abc', '5', '1000', 'x10', '1.000', '1,5']
const datos = {
  fields_def: [{ field: 'id', headerName: 'ID' }, { field: 'cant', headerName: 'Cantidad (texto)' }, { field: 'texto', headerName: 'Texto' }],
  rows: valores.map((cant, i) => ({ id: i + 1, cant, texto: `item ${i + 1}` })),
}
</script>
