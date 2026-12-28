<template>
  <Guia titulo="Seguridad: escaparHtml, columnasHtml y valueFormatters">
    <li>Por defecto todo se ve como texto: las etiquetas aparecen escritas, incluido lo que devuelve el formateador "Fmt HTML".</li>
    <li>Con <code>columnasHtml: ['fmt']</code>, solo "Fmt HTML" dibuja el distintivo; el dato interpolado (con <code>escaparHtml()</code>) sigue como texto.</li>
    <li>"Fmt texto" devuelve <code>&amp;</code> y <code>&lt;</code>: se ven tal cual, nunca <code>&amp;amp;</code>.</li>
    <li>Color: hexadecimal de 6 dígitos dibuja distintivo; lo demás es texto.</li>
    <li>Con <code>escaparHtml = false</code> (inseguro) se interpreta todo: aparece negrita y "XSS ejecutado". Solo para ver la diferencia.</li>
    <li>Editá "Nombre" en línea con <code>&lt;i&gt;x&lt;/i&gt;</code>: queda como texto (con escape).</li>
  </Guia>
  <div class="controles">
    <label><input type="checkbox" v-model="conColumnasHtml" /> columnasHtml: ['fmt']</label>
    <label><input type="checkbox" v-model="escapar" /> escaparHtml (por defecto)</label>
  </div>
  <div class="caja">
    <TablaDemo :key="`${conColumnasHtml}-${escapar}`" nombre="html" :data="datos" :escapar-html="escapar" :config="config" />
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import Guia from '../Guia.vue'
import TablaDemo from '../TablaDemo.vue'
import { escaparHtml } from '../../core/escapar.js'

const conColumnasHtml = ref(false)
const escapar = ref(true)

const crearDatos = () => ({
  fields_def: [
    { field: 'id', headerName: 'ID' },
    { field: 'nombre', headerName: 'Nombre' },
    { field: 'fmt', headerName: 'Fmt HTML' },
    { field: 'txt', headerName: 'Fmt texto' },
    { field: 'color', headerName: 'Color', form_type: 'color' },
  ],
  rows: [
    { id: 1, nombre: '<b>negrita</b>', fmt: 'activo', txt: 'Pérez & Hijos', color: '2563eb' },
    { id: 2, nombre: '<img src="data:," onerror="this.replaceWith(\'XSS ejecutado\')">', fmt: '<u>dato</u>', txt: 'a < b', color: 'rojo' },
    { id: 3, nombre: 'Comillas "dobles" y \'simples\'', fmt: 'A & B', txt: '<script>', color: '16a34a;x:y' },
  ],
})

// Datos nuevos solo al remontar la tabla (cambia la clave).
const datos = computed(() => (conColumnasHtml.value, escapar.value, crearDatos()))

const config = computed(() => ({
  columnasHtml: conColumnasHtml.value ? ['fmt'] : [],
  valueFormatters: {
    fmt: (r) => `<span class="demo-badge">${escaparHtml(r.fmt)}</span>`,
    txt: (r) => `${r.txt} (ok)`,
  },
  inlineEditing: { campos: { nombre: {} } },
}))
</script>
