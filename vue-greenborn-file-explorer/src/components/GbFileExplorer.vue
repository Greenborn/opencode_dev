<template>
  <div class="gb-fe" :style="{ '--gb-fe-zoom': nivelZoom }">
    <div class="gb-fe__barra">
      <slot name="inicio-barra" />
      <button type="button" class="gb-fe__subir" :disabled="ruta.length < 2" title="Subir un nivel" aria-label="Subir un nivel" @click="subir">↑</button>
      <nav class="gb-fe__ruta" :data-help="ayuda.ruta">
        <template v-for="(c, i) in ruta" :key="c.id ?? 'raiz'">
          <span v-if="i" class="gb-fe__sep">›</span>
          <button type="button" class="gb-fe__miga" :disabled="i === ruta.length - 1" @click="navegar(c.id)">{{ c.nombre }}</button>
        </template>
      </nav>
      <input v-model="filtro" type="search" class="gb-fe__buscar" placeholder="Buscar en esta carpeta" aria-label="Buscar en esta carpeta" :data-help="ayuda.buscador">
      <div v-if="mostrarZoom" class="gb-fe__zoom" :data-help="ayuda.zoom">
        <button type="button" class="gb-fe__boton-zoom" title="Reducir miniaturas" aria-label="Reducir miniaturas" :disabled="nivelZoom <= NIVELES[0]" @click="cambiarZoom(-1)">−</button>
        <button type="button" class="gb-fe__boton-zoom" title="Ampliar miniaturas" aria-label="Ampliar miniaturas" :disabled="nivelZoom >= NIVELES[NIVELES.length - 1]" @click="cambiarZoom(1)">+</button>
      </div>
      <div v-if="$slots.acciones" class="gb-fe__acciones"><slot name="acciones" /></div>
    </div>

    <div class="gb-fe__cuerpo">
      <aside v-if="mostrarArbol" class="gb-fe__arbol" :data-help="ayuda.arbol">
        <!-- La key vuelve a montar el árbol cuando cambian las carpetas (GbTreeView cachea los nodos). -->
        <GbTreeView :key="firmaArbol" :cargar-nodos="cargarNodos" @seleccionar="(n) => navegar(n.id)">
          <template #nodo="{ nodo, abierto }">
            <span class="gb-fe__nodo" :class="{ 'gb-fe__nodo--actual': nodo.id === carpetaActual }">
              <slot v-if="iconosArbol" name="icono-carpeta" :nodo="nodo" :abierta="abierto || nodo.id === carpetaActual">
                <svg class="gb-fe__icono-arbol" viewBox="0 0 24 24" aria-hidden="true">
                  <path v-if="abierto || nodo.id === carpetaActual" d="M2 5a2 2 0 0 1 2-2h5l2 3h8a2 2 0 0 1 2 2v1H6.5a2 2 0 0 0-1.9 1.4L2 18zm4.5 6H23l-2.7 8.6a2 2 0 0 1-1.9 1.4H3.2z"/>
                  <path v-else d="M2 5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/>
                </svg>
              </slot>
              {{ nodo.nombre }}
            </span>
          </template>
        </GbTreeView>
      </aside>

      <div class="gb-fe__grilla" role="listbox" :data-help="ayuda.listado" @click.self="seleccionar(null)" @keydown="onTecla">
        <div v-if="cargando" class="gb-fe__aviso">Cargando...</div>
        <div v-else-if="!visibles.length" class="gb-fe__aviso">{{ filtro ? 'Sin resultados' : textoVacio }}</div>
        <template v-else>
          <button v-for="(item, i) in visibles" :key="clave(item)" type="button" role="option" class="gb-fe__item"
            :class="{ 'gb-fe__item--sel': clave(item) === claveSeleccion }" :aria-selected="clave(item) === claveSeleccion"
            :tabindex="i === indiceFoco ? 0 : -1" :title="item.detalle ? `${item.nombre}\n${item.detalle}` : item.nombre"
            @click="seleccionar(item)" @dblclick="abrir(item)">
            <span class="gb-fe__miniatura">
              <svg v-if="item.tipo === 'carpeta'" class="gb-fe__icono gb-fe__icono--carpeta" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/></svg>
              <img v-else-if="item.miniatura" :src="item.miniatura" alt="" loading="lazy" draggable="false">
              <svg v-else class="gb-fe__icono" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"/></svg>
            </span>
            <span class="gb-fe__nombre">{{ item.nombre }}</span>
          </button>
        </template>
      </div>
    </div>

    <div class="gb-fe__estado">
      <span>{{ visibles.length }} elemento(s)</span>
      <span v-if="itemSeleccionado">{{ [itemSeleccionado.nombre, itemSeleccionado.detalle].filter(Boolean).join(' · ') }}</span>
      <slot name="estado" />
    </div>
  </div>
</template>

<script setup>
  import { computed, nextTick, ref, watch } from 'vue'
  import { GbTreeView } from '@greenborn/vue-greenborn-tree-view'
  import '@greenborn/vue-greenborn-tree-view/style.css'

  const props = defineProps({
    // Todas las carpetas: [{ id, padre_id, nombre }]. La raíz es padre_id null.
    carpetas: { type: Array, default: () => [] },
    // Archivos de la carpeta actual: [{ id, nombre, miniatura?, detalle? }].
    archivos: { type: Array, default: () => [] },
    carpetaActual: { type: [Number, String], default: null },
    nombreRaiz: { type: String, default: 'Inicio' },
    mostrarArbol: { type: Boolean, default: true },
    cargando: { type: Boolean, default: false },
    textoVacio: { type: String, default: 'Esta carpeta está vacía' },
    // Íconos de carpeta en el árbol (slot `icono-carpeta` para reemplazarlos).
    iconosArbol: { type: Boolean, default: true },
    mostrarZoom: { type: Boolean, default: true },
    // Escala de las miniaturas (usar con v-model:zoom).
    zoom: { type: Number, default: 1 },
    // Valores data-help opcionales: { ruta, buscador, arbol, listado, zoom }.
    ayuda: { type: Object, default: () => ({}) },
  })
  // seleccionar: item | null. Un item es { tipo: 'carpeta' | 'archivo', id, nombre, detalle, miniatura, dato }.
  const emit = defineEmits(['navegar', 'seleccionar', 'abrir', 'update:zoom'])

  const NIVELES = [0.75, 1, 1.25, 1.5, 2, 2.5]
  const ajustar = (valor) => Math.min(NIVELES[NIVELES.length - 1], Math.max(NIVELES[0], Number(valor) || 1))
  const nivelZoom = ref(ajustar(props.zoom))
  watch(() => props.zoom, (valor) => { nivelZoom.value = ajustar(valor) })
  function cambiarZoom(paso) {
    const siguiente = paso > 0
      ? NIVELES.find((n) => n > nivelZoom.value)
      : [...NIVELES].reverse().find((n) => n < nivelZoom.value)
    if (siguiente === undefined) return
    nivelZoom.value = siguiente
    emit('update:zoom', siguiente)
  }

  // Sin mayúsculas ni acentos; la ñ se conserva distinta de la n.
  const normalizar = (texto) => String(texto ?? '').toLowerCase().normalize('NFD')
    .replace(/n\u0303|[\u0300-\u036f]/g, (m) => (m.length === 2 ? m : '')).normalize('NFC')

  const filtro = ref('')
  const claveSeleccion = ref(null)
  const clave = (item) => `${item.tipo}-${item.id}`

  const items = computed(() => [
    ...props.carpetas.filter((c) => c.padre_id === props.carpetaActual)
      .map((c) => ({ tipo: 'carpeta', id: c.id, nombre: c.nombre, dato: c })),
    ...props.archivos.map((a) => ({ tipo: 'archivo', id: a.id, nombre: a.nombre, detalle: a.detalle, miniatura: a.miniatura, dato: a })),
  ])
  const visibles = computed(() => {
    const texto = normalizar(filtro.value.trim())
    return texto ? items.value.filter((i) => normalizar(i.nombre).includes(texto)) : items.value
  })
  const itemSeleccionado = computed(() => visibles.value.find((i) => clave(i) === claveSeleccion.value) || null)
  const indiceFoco = computed(() => Math.max(0, visibles.value.indexOf(itemSeleccionado.value)))

  const ruta = computed(() => {
    const partes = []
    const vistos = new Set()
    let actual = props.carpetas.find((c) => c.id === props.carpetaActual)
    while (actual && !vistos.has(actual.id)) {
      vistos.add(actual.id)
      partes.unshift(actual)
      const padre = actual.padre_id
      actual = props.carpetas.find((c) => c.id === padre)
    }
    return [{ id: null, nombre: props.nombreRaiz }, ...partes]
  })

  const firmaArbol = computed(() => JSON.stringify(props.carpetas.map((c) => [c.id, c.padre_id, c.nombre])))
  const conHijas = (id) => props.carpetas.some((c) => c.padre_id === id)
  async function cargarNodos(padre) {
    const padreId = padre ? padre.id : null
    return props.carpetas.filter((c) => c.padre_id === padreId)
      .map((c) => ({ id: c.id, nombre: c.nombre, tieneHijos: conHijas(c.id) }))
  }

  function seleccionar(item) {
    claveSeleccion.value = item ? clave(item) : null
    emit('seleccionar', item)
  }
  function navegar(id) {
    if (id !== props.carpetaActual) emit('navegar', id)
  }
  function abrir(item) {
    if (item.tipo === 'carpeta') navegar(item.id)
    else emit('abrir', item)
  }
  function subir() {
    if (ruta.value.length > 1) navegar(ruta.value[ruta.value.length - 2].id)
  }
  function onTecla(e) {
    if (e.key === 'Backspace') { e.preventDefault(); return subir() }
    if (e.key === 'Escape') return seleccionar(null)
    if (e.key === 'Enter' && itemSeleccionado.value) { e.preventDefault(); return abrir(itemSeleccionado.value) }
    const paso = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!paso || !visibles.value.length) return
    e.preventDefault()
    const i = Math.min(visibles.value.length - 1, Math.max(0, indiceFoco.value + paso))
    seleccionar(visibles.value[i])
    const grilla = e.currentTarget
    nextTick(() => grilla.querySelectorAll('.gb-fe__item')[i]?.focus())
  }

  // Al cambiar de carpeta o recargar los datos, la selección anterior deja de ser válida.
  watch(() => props.carpetaActual, () => { filtro.value = '' })
  watch([() => props.carpetaActual, () => props.carpetas, () => props.archivos, filtro], () => {
    if (claveSeleccion.value) seleccionar(null)
  })
</script>
