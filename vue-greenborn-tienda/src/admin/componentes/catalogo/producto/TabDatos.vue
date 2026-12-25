<script setup>
import { reactive } from 'vue'
import { useTienda } from '../../../../core/contexto.js'
import { useAvisos } from '../../../../core/avisos.js'
import ErroresFormulario from '../ErroresFormulario.vue'
import { useEnvio } from '../formulario.js'
import { aCentesimos, aUnidades } from '../util.js'

const props = defineProps({
  producto: { type: Object, required: true },
  categorias: { type: Array, required: true },
  marcas: { type: Array, required: true },
  atributos: { type: Array, required: true },
  puedeEditar: { type: Boolean, required: true },
})
const emit = defineEmits(['guardado'])
const { http } = useTienda()
const avisos = useAvisos()

const textos = ['nombre', 'slug']
const enteros = ['cantidad_minima', 'multiplo']
const opcionales = ['cantidad_maxima', 'peso_g', 'alto_mm', 'ancho_mm', 'largo_mm']
const banderas = ['destacado', 'controla_stock', 'permite_sin_stock']
const referencias = ['marca_id', 'categoria_principal_id']

function desde(p) {
  const f = {}
  for (const c of [...textos, ...enteros, ...banderas, 'estado', 'modo_venta']) f[c] = p[c]
  for (const c of [...opcionales, ...referencias, 'descripcion_md']) f[c] = p[c] === null ? '' : p[c]
  f.iva = aUnidades(p.iva_bp)
  f.otros = aUnidades(p.otros_impuestos_bp)
  f.categoria_ids = [...p.categoria_ids]
  f.atributo_ids = [...p.atributo_ids]
  return f
}
const inicial = desde(props.producto)
const f = reactive(desde(props.producto))

/** Solo se envía lo que cambió: el back revalida atributos y publicación según lo recibido. */
function cambios() {
  const salida = {}
  const distinto = (c) => JSON.stringify(f[c]) !== JSON.stringify(inicial[c])
  for (const c of [...textos, ...enteros, ...banderas, 'estado', 'modo_venta', 'categoria_ids', 'atributo_ids']) {
    if (distinto(c)) salida[c] = f[c]
  }
  for (const c of [...opcionales, ...referencias, 'descripcion_md']) {
    if (distinto(c)) salida[c] = f[c] === '' ? null : f[c]
  }
  if (distinto('iva')) salida.iva_bp = aCentesimos(f.iva)
  if (distinto('otros')) salida.otros_impuestos_bp = aCentesimos(f.otros)
  return salida
}

const { enviando, error, enviar } = useEnvio('no se pudo guardar el producto')
async function guardar() {
  const cuerpo = cambios()
  if (Object.keys(cuerpo).length === 0) {
    avisos.info('No hay cambios para guardar.')
    return
  }
  const bien = await enviar(() => http.put(`/admin/productos/${props.producto.id}`, cuerpo))
  if (bien) {
    avisos.exito('Producto guardado.')
    emit('guardado')
  }
}
</script>

<template>
  <form data-test="form-datos" @submit.prevent="guardar">
    <fieldset :disabled="!puedeEditar" class="row g-3">
      <div class="col-12 col-md-6">
        <label for="p-nombre" class="form-label">Nombre</label>
        <input id="p-nombre" v-model.trim="f.nombre" class="form-control" required maxlength="200" />
      </div>
      <div class="col-12 col-md-6">
        <label for="p-slug" class="form-label">Slug</label>
        <input id="p-slug" v-model.trim="f.slug" class="form-control" maxlength="150" />
      </div>
      <div class="col-12">
        <label for="p-descripcion" class="form-label">Descripción (Markdown)</label>
        <textarea id="p-descripcion" v-model="f.descripcion_md" class="form-control" rows="6" maxlength="20000"></textarea>
      </div>
      <div class="col-6 col-md-3">
        <label for="p-estado" class="form-label">Estado</label>
        <select id="p-estado" v-model="f.estado" class="form-select">
          <option value="borrador">Borrador</option>
          <option value="publicado">Publicado</option>
          <option value="archivado">Archivado</option>
        </select>
      </div>
      <div class="col-6 col-md-3">
        <label for="p-modo" class="form-label">Modo de venta</label>
        <select id="p-modo" v-model="f.modo_venta" class="form-select">
          <option value="online">Online</option>
          <option value="consulta">Solo consulta</option>
        </select>
      </div>
      <div class="col-6 col-md-3">
        <label for="p-marca" class="form-label">Marca</label>
        <select id="p-marca" v-model="f.marca_id" class="form-select">
          <option value="">Sin marca</option>
          <option v-for="m in marcas" :key="m.id" :value="m.id">{{ m.nombre }}</option>
        </select>
      </div>
      <div class="col-6 col-md-3">
        <label for="p-principal" class="form-label">Categoría principal</label>
        <select id="p-principal" v-model="f.categoria_principal_id" class="form-select">
          <option value="">Sin categoría</option>
          <option v-for="c in categorias" :key="c.id" :value="c.id">{{ c.etiqueta }}</option>
        </select>
      </div>

      <div class="col-12 col-md-6">
        <fieldset class="border rounded p-2 overflow-auto" style="max-height: 14rem">
          <legend class="form-label fs-6">Categorías</legend>
          <div v-for="c in categorias" :key="c.id" class="form-check" :style="{ marginLeft: `${c.nivel}rem` }">
            <input :id="`p-cat-${c.id}`" v-model="f.categoria_ids" :value="c.id" type="checkbox" class="form-check-input" />
            <label :for="`p-cat-${c.id}`" class="form-check-label">{{ c.nombre }}</label>
          </div>
          <p v-if="!categorias.length" class="text-body-secondary mb-0">Sin categorías.</p>
        </fieldset>
      </div>
      <div class="col-12 col-md-6">
        <fieldset class="border rounded p-2">
          <legend class="form-label fs-6">Atributos de las variantes (hasta 5)</legend>
          <div v-for="a in atributos" :key="a.id" class="form-check">
            <input :id="`p-atr-${a.id}`" v-model="f.atributo_ids" :value="a.id" type="checkbox" class="form-check-input"
              :disabled="f.atributo_ids.length >= 5 && !f.atributo_ids.includes(a.id)" />
            <label :for="`p-atr-${a.id}`" class="form-check-label">{{ a.nombre }}</label>
          </div>
          <p class="form-text mb-0">Para cambiarlos el producto debe tener una sola variante.</p>
        </fieldset>
      </div>

      <div class="col-12 d-flex flex-wrap gap-3">
        <div class="form-check">
          <input id="p-destacado" v-model="f.destacado" type="checkbox" class="form-check-input" />
          <label for="p-destacado" class="form-check-label">Destacado</label>
        </div>
        <div class="form-check">
          <input id="p-stock" v-model="f.controla_stock" type="checkbox" class="form-check-input" />
          <label for="p-stock" class="form-check-label">Controla stock</label>
        </div>
        <div class="form-check">
          <input id="p-sinstock" v-model="f.permite_sin_stock" type="checkbox" class="form-check-input" />
          <label for="p-sinstock" class="form-check-label">Permite vender sin stock</label>
        </div>
      </div>

      <div class="col-4 col-md-2">
        <label for="p-minimo" class="form-label">Mínimo</label>
        <input id="p-minimo" v-model.number="f.cantidad_minima" type="number" min="1" step="1" required class="form-control" />
      </div>
      <div class="col-4 col-md-2">
        <label for="p-maximo" class="form-label">Máximo</label>
        <input id="p-maximo" v-model.number="f.cantidad_maxima" type="number" min="1" step="1" class="form-control" />
      </div>
      <div class="col-4 col-md-2">
        <label for="p-multiplo" class="form-label">Múltiplo</label>
        <input id="p-multiplo" v-model.number="f.multiplo" type="number" min="1" step="1" required class="form-control" />
      </div>
      <div class="col-6 col-md-3">
        <label for="p-iva" class="form-label">IVA %</label>
        <input id="p-iva" v-model.number="f.iva" type="number" min="0" max="100" step="0.01" required class="form-control" />
      </div>
      <div class="col-6 col-md-3">
        <label for="p-otros" class="form-label">Otros impuestos %</label>
        <input id="p-otros" v-model.number="f.otros" type="number" min="0" max="100" step="0.01" required class="form-control" />
      </div>
      <div class="col-6 col-md-3">
        <label for="p-peso" class="form-label">Peso (g)</label>
        <input id="p-peso" v-model.number="f.peso_g" type="number" min="0" step="1" class="form-control" />
      </div>
      <div class="col-6 col-md-3">
        <label for="p-alto" class="form-label">Alto (mm)</label>
        <input id="p-alto" v-model.number="f.alto_mm" type="number" min="0" step="1" class="form-control" />
      </div>
      <div class="col-6 col-md-3">
        <label for="p-ancho" class="form-label">Ancho (mm)</label>
        <input id="p-ancho" v-model.number="f.ancho_mm" type="number" min="0" step="1" class="form-control" />
      </div>
      <div class="col-6 col-md-3">
        <label for="p-largo" class="form-label">Largo (mm)</label>
        <input id="p-largo" v-model.number="f.largo_mm" type="number" min="0" step="1" class="form-control" />
      </div>

      <div class="col-12">
        <ErroresFormulario :error="error" />
        <button type="submit" class="btn btn-primary" :disabled="enviando">Guardar datos</button>
      </div>
    </fieldset>
  </form>
</template>
