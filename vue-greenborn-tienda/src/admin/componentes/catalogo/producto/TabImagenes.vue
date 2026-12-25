<script setup>
import { useTienda } from '../../../../core/contexto.js'
import { useAvisos } from '../../../../core/avisos.js'
import ImagenTienda from '../../../../componentes/ImagenTienda.vue'
import SubidorImagen from '../SubidorImagen.vue'
import { subirBinario } from '../util.js'

const props = defineProps({
  producto: { type: Object, required: true },
  puedeEditar: { type: Boolean, required: true },
})
const emit = defineEmits(['guardado'])
const { http } = useTienda()
const avisos = useAvisos()
const base = () => `/admin/productos/${props.producto.id}/imagenes`

async function subir(archivo, recorte) {
  const params = { ...recorte, ...(typeof archivo.name === 'string' ? { nombre: archivo.name.slice(0, 200) } : {}) }
  await subirBinario(http, base(), archivo, params)
  emit('guardado')
}

async function ejecutar(operacion, contexto) {
  try {
    await operacion()
    emit('guardado')
  } catch (e) {
    avisos.error(e, contexto)
  }
}

const cambiarAlt = (img, texto) => ejecutar(() => http.put(`${base()}/${img.id}`, { alt: texto === '' ? null : texto }), 'no se pudo guardar el texto alternativo')
const cambiarVariante = (img, valor) => ejecutar(() => http.put(`${base()}/${img.id}`, { variante_id: valor === '' ? null : Number(valor) }), 'no se pudo asignar la variante')

/** Intercambia la posición y renumera, porque las órdenes pueden estar repetidas. */
function mover(indice, delta) {
  const lista = [...props.producto.imagenes]
  const [img] = lista.splice(indice, 1)
  lista.splice(indice + delta, 0, img)
  return ejecutar(async () => {
    for (const [orden, x] of lista.entries()) {
      if (x.orden !== orden) await http.put(`${base()}/${x.id}`, { orden })
    }
  }, 'no se pudo reordenar')
}

function quitar(img) {
  avisos.confirmar({
    titulo: 'Quitar imagen',
    texto: '¿Quitar esta imagen del producto?',
    peligro: true,
    alConfirmar: () => ejecutar(() => http.delete(`${base()}/${img.id}`), 'no se pudo quitar la imagen'),
  })
}
</script>

<template>
  <div>
    <SubidorImagen v-if="puedeEditar" :subir="subir" :relacion="1" />
    <p v-if="!producto.imagenes.length" class="text-body-secondary">Sin imágenes.</p>
    <ul class="list-unstyled row g-3">
      <li v-for="(img, i) in producto.imagenes" :key="img.id" class="col-12 col-sm-6 col-lg-3">
        <div class="card h-100">
          <ImagenTienda :imagen-id="img.imagen_id" :alt="img.alt === null ? producto.nombre : img.alt" :fraccion="0.25" />
          <fieldset class="card-body" :disabled="!puedeEditar">
            <label :for="`img-alt-${img.id}`" class="form-label small mb-0">Texto alternativo</label>
            <input :id="`img-alt-${img.id}`" :value="img.alt" maxlength="200" class="form-control form-control-sm mb-2"
              @change="cambiarAlt(img, $event.target.value.trim())" />
            <label :for="`img-var-${img.id}`" class="form-label small mb-0">Variante</label>
            <select :id="`img-var-${img.id}`" :value="img.variante_id === null ? '' : img.variante_id"
              class="form-select form-select-sm mb-2" @change="cambiarVariante(img, $event.target.value)">
              <option value="">Todas</option>
              <option v-for="v in producto.variantes" :key="v.id" :value="v.id">{{ v.sku }}</option>
            </select>
            <div class="d-flex gap-1">
              <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="i === 0"
                aria-label="Mover antes" @click="mover(i, -1)">←</button>
              <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="i === producto.imagenes.length - 1"
                aria-label="Mover después" @click="mover(i, 1)">→</button>
              <button type="button" class="btn btn-sm btn-outline-danger ms-auto" @click="quitar(img)">Quitar</button>
            </div>
          </fieldset>
        </div>
      </li>
    </ul>
  </div>
</template>
