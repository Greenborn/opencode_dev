<template>
  <div class="gb-fe" :style="{ '--gb-fe-zoom': nivelZoom }" @dragenter="onArrastre" @dragover="onArrastre" @drop="onSoltar">
    <div class="gb-fe__barra">
      <slot name="inicio-barra" />
      <button type="button" class="gb-fe__subir" :disabled="ruta.length < 2 && !carpetaPerdida" title="Subir un nivel" aria-label="Subir un nivel" @click="pulsarRuta($event, subir)">↑</button>
      <nav class="gb-fe__ruta" :data-help="ayuda.ruta">
        <template v-for="(c, i) in ruta" :key="c.id ?? 'raiz'">
          <span v-if="i" class="gb-fe__sep">›</span>
          <button type="button" class="gb-fe__miga" :disabled="i === ruta.length - 1 && !carpetaPerdida" @click="pulsarRuta($event, () => navegar(c.id))">{{ c.nombre }}</button>
        </template>
      </nav>
      <input v-model="filtro" type="search" class="gb-fe__buscar" :placeholder="textoBuscar" :aria-label="textoBuscar" :data-help="ayuda.buscador">
      <div class="gb-fe__vistas" role="group" aria-label="Tipo de vista">
        <button type="button" class="gb-fe__boton-zoom" title="Vista de iconos" aria-label="Vista de iconos" :aria-pressed="!esLista" @click="cambiarVista('iconos')">▦</button>
        <button type="button" class="gb-fe__boton-zoom" title="Vista de lista" aria-label="Vista de lista" :aria-pressed="esLista" @click="cambiarVista('lista')">☰</button>
      </div>
      <div v-if="mostrarZoom && !esLista" class="gb-fe__zoom" :data-help="ayuda.zoom">
        <button type="button" class="gb-fe__boton-zoom" title="Reducir miniaturas" aria-label="Reducir miniaturas" :disabled="nivelZoom <= NIVELES[0]" @click="cambiarZoom(-1)">−</button>
        <button type="button" class="gb-fe__boton-zoom" title="Ampliar miniaturas" aria-label="Ampliar miniaturas" :disabled="nivelZoom >= NIVELES[NIVELES.length - 1]" @click="cambiarZoom(1)">+</button>
      </div>
      <div v-if="botonesBarra.length || $slots.acciones" class="gb-fe__acciones">
        <template v-for="(b, i) in botonesBarra" :key="b.id ?? `sep-${i}`">
          <span v-if="b.separador" class="gb-fe__barra-sep" role="separator" aria-orientation="vertical" />
          <button v-else type="button" class="gb-fe__boton" :class="[{ 'gb-fe__boton--peligro': b.peligro }, b.clase]"
            :title="b.titulo" :aria-label="b.etiqueta" :aria-pressed="b.presionado" :data-help="b.ayuda" :disabled="b.deshabilitado" @click="pulsarBoton(b)">
            <span v-if="b.icono" aria-hidden="true">{{ b.icono }}</span>
            <span v-if="b.texto">{{ b.texto }}</span>
          </button>
        </template>
        <slot name="acciones" />
      </div>
    </div>

    <div class="gb-fe__cuerpo">
      <aside v-if="mostrarArbol" class="gb-fe__arbol" :data-help="ayuda.arbol" @contextmenu="onMenuArbol">
        <!-- Sin `key`: al cambiar las carpetas se llama a `refrescar()` para conservar la expansión. -->
        <GbTreeView ref="arbolEl" :cargar-nodos="cargarNodos" :id-seleccionado="carpetaObj ? carpetaObj.id : null"
          :texto-cargando="textoCargando" :texto-vacio="textoArbolVacio" @seleccionar="(n) => navegar(n.id)">
          <template #nodo="{ nodo, abierto }">
            <span class="gb-fe__nodo" :class="{ 'gb-fe__nodo--actual': esActual(nodo.id) }" :data-carpeta="nodo.id">
              <slot v-if="iconosArbol" name="icono-carpeta" :nodo="nodo" :abierta="abierto || esActual(nodo.id)">
                <svg class="gb-fe__icono-arbol" viewBox="0 0 24 24" aria-hidden="true">
                  <path v-if="abierto || esActual(nodo.id)" d="M2 5a2 2 0 0 1 2-2h5l2 3h8a2 2 0 0 1 2 2v1H6.5a2 2 0 0 0-1.9 1.4L2 18zm4.5 6H23l-2.7 8.6a2 2 0 0 1-1.9 1.4H3.2z"/>
                  <path v-else d="M2 5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/>
                </svg>
              </slot>
              {{ nodo.nombre }}
            </span>
          </template>
        </GbTreeView>
      </aside>

      <!-- En la vista de iconos este contenedor es el listbox; en la de lista, los encabezados quedan fuera de él. -->
      <div ref="grillaEl" class="gb-fe__grilla" :class="{ 'gb-fe__grilla--lista': esLista }" :role="esLista ? 'group' : 'listbox'" :aria-label="etiquetaListado"
        :tabindex="visibles.length && !cargando ? -1 : 0" :data-help="ayuda.listado" @click.self="seleccionar(null)" @keydown="onTecla" @focusout="onSalirFoco">
        <div v-if="cargando" class="gb-fe__aviso">{{ textoCargando }}</div>
        <div v-else-if="!visibles.length" class="gb-fe__aviso">{{ filtro ? textoSinResultados : textoVacio }}</div>
        <template v-else-if="esLista">
          <div class="gb-fe__cabecera" role="table" aria-label="Columnas">
            <div class="gb-fe__fila gb-fe__fila--cabecera" role="row">
              <span v-for="col in COLUMNAS" :key="col.id" role="columnheader" :class="`gb-fe__col-${col.id}`"
                :aria-sort="ordenActual === col.id ? (direccionActual === 'asc' ? 'ascending' : 'descending') : 'none'">
                <button type="button" class="gb-fe__th" @click="ordenarPor(col.id)">
                  {{ col.texto }}<span v-if="ordenActual === col.id" aria-hidden="true">{{ direccionActual === 'asc' ? ' ▲' : ' ▼' }}</span>
                </button>
              </span>
            </div>
          </div>
          <div role="listbox" :aria-label="etiquetaListado">
            <button v-for="(item, i) in visibles" :key="clave(item)" type="button" role="option" class="gb-fe__fila"
              :class="{ 'gb-fe__fila--sel': clave(item) === claveSeleccion }" :aria-selected="clave(item) === claveSeleccion"
              :tabindex="i === indiceFoco ? 0 : -1" :data-clave="clave(item)" @click="seleccionar(item)" @dblclick="abrir(item)" @contextmenu="onMenuItem($event, item)" @pointerdown="onPulsar($event, item)" @pointermove="onMover" @pointerup="cancelarPulsacion" @pointercancel="cancelarPulsacion">
              <span class="gb-fe__celda gb-fe__col-nombre">
                <span aria-hidden="true">{{ item.tipo === 'carpeta' ? '📁' : '📄' }}</span> {{ item.nombre }}
              </span>
              <span class="gb-fe__celda gb-fe__col-tipo">{{ tipoDe(item) }}</span>
              <span class="gb-fe__celda gb-fe__col-fecha">{{ fechaDe(item) }}</span>
              <span class="gb-fe__celda gb-fe__col-tamano">{{ tamanoDe(item) }}</span>
            </button>
          </div>
        </template>
        <template v-else>
          <button v-for="(item, i) in visibles" :key="clave(item)" type="button" role="option" class="gb-fe__item"
            :class="{ 'gb-fe__item--sel': clave(item) === claveSeleccion }" :aria-selected="clave(item) === claveSeleccion"
            :tabindex="i === indiceFoco ? 0 : -1" :title="item.detalle ? `${item.nombre}\n${item.detalle}` : item.nombre"
            :data-clave="clave(item)" :data-miniatura="claveDiferida(item)" @click="seleccionar(item)" @dblclick="abrir(item)" @contextmenu="onMenuItem($event, item)" @pointerdown="onPulsar($event, item)" @pointermove="onMover" @pointerup="cancelarPulsacion" @pointercancel="cancelarPulsacion">
            <span class="gb-fe__miniatura">
              <svg v-if="item.tipo === 'carpeta'" class="gb-fe__icono gb-fe__icono--carpeta" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/></svg>
              <img v-else-if="item.miniatura" :src="item.miniatura" alt="" loading="lazy" draggable="false">
              <img v-else-if="urlsDiferidas.has(claveDiferida(item))" :src="urlsDiferidas.get(claveDiferida(item))" alt="" draggable="false" @error="miniaturas.fallar(claveDiferida(item))">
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

    <!-- Menú contextual (clic derecho, Shift+F10 o tecla Menú sobre un ítem). Las acciones las define el consumidor. -->
    <div v-if="menu" ref="menuEl" class="gb-fe__menu" role="menu" aria-label="Acciones" :style="{ left: menu.x + 'px', top: menu.y + 'px' }" @keydown="onTeclaMenu" @contextmenu.prevent>
      <template v-for="(a, i) in menu.acciones" :key="a.id ?? `sep-${i}`">
        <hr v-if="a.separador" class="gb-fe__menu-sep" role="separator">
        <button v-else type="button" role="menuitem" class="gb-fe__menu-item" :class="{ 'gb-fe__menu-item--peligro': a.peligro }"
          :disabled="a.deshabilitada" @click="elegirAccion(a)">
          <span v-if="a.icono" class="gb-fe__menu-icono" aria-hidden="true">{{ a.icono }}</span>
          {{ a.texto }}
        </button>
      </template>
    </div>
  </div>
</template>

<script setup>
  import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, reactive, ref, watch } from 'vue'
  import { GbTreeView } from '@greenborn/vue-greenborn-tree-view'
  import '@greenborn/vue-greenborn-tree-view/style.css'
  import { crearMiniaturas } from '../miniaturas.js'
  import { archivosSoltados, traeArchivos } from '../soltar.js'
  import { resolverBotones } from '../botonesBarra.js'
  import { accionesDe } from '../menuContextual.js'

  const props = defineProps({
    // Todas las carpetas: [{ id, padre_id, nombre }]. La raíz es padre_id null.
    carpetas: { type: Array, default: () => [] },
    // Archivos de la carpeta actual: [{ id, nombre, miniatura?, miniaturaDiferida?: { clave, cargar }, detalle? }].
    archivos: { type: Array, default: () => [] },
    carpetaActual: { type: [Number, String], default: null },
    nombreRaiz: { type: String, default: 'Inicio' },
    mostrarArbol: { type: Boolean, default: true },
    cargando: { type: Boolean, default: false },
    textoVacio: { type: String, default: 'Esta carpeta está vacía' },
    textoCargando: { type: String, default: 'Cargando...' },
    textoSinResultados: { type: String, default: 'Sin resultados' },
    // Placeholder y nombre accesible del buscador.
    textoBuscar: { type: String, default: 'Buscar en esta carpeta' },
    textoArbolVacio: { type: String, default: 'Sin elementos' },
    // Nombre accesible de la lista de elementos.
    etiquetaListado: { type: String, default: 'Contenido de la carpeta' },
    // Íconos de carpeta en el árbol (slot `icono-carpeta` para reemplazarlos).
    iconosArbol: { type: Boolean, default: true },
    mostrarZoom: { type: Boolean, default: true },
    // Escala de las miniaturas (usar con v-model:zoom).
    zoom: { type: Number, default: 1 },
    // Valores data-help opcionales: { ruta, buscador, arbol, listado, zoom }.
    ayuda: { type: Object, default: () => ({}) },
    // Acciones del menú contextual: [{ id, texto, icono?, tipos?: ['carpeta'|'archivo'], peligro?, deshabilitada?: bool | (item) => bool }]
    // o separadores: { separador: true }. Sin acciones aplicables no se abre el menú y queda el del navegador.
    menuContextual: { type: Array, default: () => [] },
    // Botones propios de la barra: [{ id, texto?, icono?, titulo?, clase?, ayuda?, peligro?, visible?, deshabilitado?, presionado?, ejecutar? }]
    // o separadores: { separador: true }. `visible`, `deshabilitado` y `presionado` admiten booleano o función (contexto).
    botones: { type: Array, default: () => [] },
    // Acepta archivos del sistema arrastrados sobre cualquier parte del componente (emite `soltar-archivos`).
    permitirSoltar: { type: Boolean, default: false },
    // Vista: 'iconos' (grilla) o 'lista' (detalle con columnas). Usar con v-model:vista.
    vista: { type: String, default: 'iconos', validator: (v) => ['iconos', 'lista'].includes(v) },
    // Columna de orden: 'nombre' | 'tipo' | 'fecha' | 'tamano'. Usar con v-model:orden.
    orden: { type: String, default: 'nombre', validator: (v) => ['nombre', 'tipo', 'fecha', 'tamano'].includes(v) },
    // Dirección del orden: 'asc' | 'desc'. Usar con v-model:direccion.
    direccion: { type: String, default: 'asc', validator: (v) => v === 'asc' || v === 'desc' },
  })
  // seleccionar: item | null. Todo item es { tipo: 'carpeta' | 'archivo', id, nombre, dato, tamano, modificado (ms | null) };
  // `detalle`, `miniatura` y `miniaturaDiferida` solo existen en los de tipo 'archivo'.
  // accion: { id, item } al elegir una acción del menú contextual.
  // boton: { id, seleccionado, carpetaActual } al pulsar un botón propio de la barra.
  const emit = defineEmits(['navegar', 'seleccionar', 'abrir', 'accion', 'boton', 'update:zoom', 'update:vista', 'update:orden', 'update:direccion', 'soltar-archivos'])

  // ---- Arrastrar y soltar (sin indicador visual) ----
  function onArrastre(e) {
    if (!props.permitirSoltar || !traeArchivos(e.dataTransfer)) return
    e.preventDefault() // sin esto el navegador abre el archivo en lugar de entregarlo
    e.dataTransfer.dropEffect = 'copy'
  }
  function onSoltar(e) {
    if (!props.permitirSoltar || !traeArchivos(e.dataTransfer)) return
    e.preventDefault()
    const archivos = archivosSoltados(e.dataTransfer)
    if (archivos.length) emit('soltar-archivos', archivos, props.carpetaActual)
  }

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

  // ---- Vistas y orden ----
  const COLUMNAS = [
    { id: 'nombre', texto: 'Nombre' },
    { id: 'tipo', texto: 'Tipo' },
    { id: 'fecha', texto: 'Modificado' },
    { id: 'tamano', texto: 'Tamaño' },
  ]
  const vistaActual = ref(props.vista)
  const ordenActual = ref(props.orden)
  const direccionActual = ref(props.direccion)
  watch(() => props.vista, (v) => { vistaActual.value = v })
  watch(() => props.orden, (v) => { ordenActual.value = v })
  watch(() => props.direccion, (v) => { direccionActual.value = v })
  const esLista = computed(() => vistaActual.value === 'lista')

  function cambiarVista(v) {
    vistaActual.value = v
    emit('update:vista', v)
  }
  // Clic en una columna: si ya es la activa invierte la dirección; si no, ordena ascendente por esa columna.
  function ordenarPor(id) {
    if (ordenActual.value === id) direccionActual.value = direccionActual.value === 'asc' ? 'desc' : 'asc'
    else {
      ordenActual.value = id
      direccionActual.value = 'asc'
    }
    emit('update:orden', ordenActual.value)
    emit('update:direccion', direccionActual.value)
  }

  const extension = (item) => {
    if (item.tipo === 'carpeta') return ''
    const m = /\.([^.]+)$/.exec(item.nombre)
    return m ? m[1].toLowerCase() : ''
  }
  const compararNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true, sensitivity: 'base' })
  function valorOrden(item, id) {
    if (id === 'tipo') return extension(item)
    if (id === 'fecha') return item.modificado
    if (id === 'tamano') return item.tamano
    return null
  }
  // Las carpetas van siempre antes que los archivos; dentro de cada grupo se ordena por la columna activa.
  function ordenados(lista) {
    const factor = direccionActual.value === 'asc' ? 1 : -1
    return [...lista].sort((a, b) => {
      if (a.tipo !== b.tipo) return a.tipo === 'carpeta' ? -1 : 1
      let r = 0
      if (ordenActual.value === 'nombre') r = compararNombre(a, b)
      else {
        const va = valorOrden(a, ordenActual.value)
        const vb = valorOrden(b, ordenActual.value)
        if (typeof va === 'string' || typeof vb === 'string') {
          r = String(va ?? '').localeCompare(String(vb ?? ''), 'es', { numeric: true })
        } else {
          const na = va ?? -Infinity
          const nb = vb ?? -Infinity
          r = na < nb ? -1 : na > nb ? 1 : 0
        }
      }
      if (r === 0) r = compararNombre(a, b)
      return r * factor
    })
  }

  // Fecha de modificación como timestamp (ms) o null si falta o no es válida.
  function fechaMs(valor) {
    if (valor === undefined || valor === null) return null
    const ms = new Date(valor).getTime()
    return Number.isNaN(ms) ? null : ms
  }
  const tipoDe = (item) => {
    if (item.tipo === 'carpeta') return 'Carpeta'
    const ext = extension(item)
    return ext ? ext.toUpperCase() : 'Archivo'
  }
  const fechaDe = (item) => (item.modificado === null ? '—' : new Date(item.modificado).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' }))
  function tamanoDe(item) {
    if (item.tamano === null) return '—'
    const unidades = ['B', 'KB', 'MB', 'GB', 'TB']
    let n = Number(item.tamano)
    let i = 0
    while (n >= 1024 && i < unidades.length - 1) { n /= 1024; i++ }
    return `${n.toLocaleString('es', { maximumFractionDigits: i ? 1 : 0 })} ${unidades[i]}`
  }

  const filtro = ref('')
  const claveSeleccion = ref(null)
  const clave = (item) => `${item.tipo}-${item.id}`

  // Los ids se comparan como texto (1 y '1' son la misma carpeta); null y undefined son la raíz.
  const idDe = (id) => (id === null || id === undefined ? null : String(id))
  const carpetaId = computed(() => idDe(props.carpetaActual))
  const esActual = (id) => idDe(id) === carpetaId.value
  const buscarCarpeta = (id) => props.carpetas.find((c) => idDe(c.id) === idDe(id))
  const carpetaObj = computed(() => (carpetaId.value === null ? null : buscarCarpeta(carpetaId.value) ?? null))
  // `carpetaActual` apunta a una carpeta que no está en `carpetas`: «Inicio» y «Subir» deben poder volver a la raíz.
  const carpetaPerdida = computed(() => carpetaId.value !== null && !carpetaObj.value)

  const itemCarpeta = (c) => ({ tipo: 'carpeta', id: c.id, nombre: c.nombre, dato: c, tamano: null, modificado: fechaMs(c.modificado) })
  const itemArchivo = (a) => ({
    tipo: 'archivo', id: a.id, nombre: a.nombre, detalle: a.detalle, miniatura: a.miniatura, miniaturaDiferida: a.miniaturaDiferida, dato: a,
    tamano: a.tamano ?? null, modificado: fechaMs(a.modificado),
  })
  const items = computed(() => [
    ...props.carpetas.filter((c) => idDe(c.padre_id) === carpetaId.value).map(itemCarpeta),
    ...props.archivos.map(itemArchivo),
  ])
  const visibles = computed(() => {
    const texto = normalizar(filtro.value.trim())
    return ordenados(texto ? items.value.filter((i) => normalizar(i.nombre).includes(texto)) : items.value)
  })
  const itemSeleccionado = computed(() => visibles.value.find((i) => clave(i) === claveSeleccion.value) || null)
  const indiceFoco = computed(() => Math.max(0, visibles.value.indexOf(itemSeleccionado.value)))

  const ruta = computed(() => {
    const partes = []
    const vistos = new Set()
    let actual = carpetaObj.value
    while (actual && !vistos.has(idDe(actual.id))) {
      vistos.add(idDe(actual.id))
      partes.unshift(actual)
      actual = idDe(actual.padre_id) === null ? null : buscarCarpeta(actual.padre_id)
    }
    return [{ id: null, nombre: props.nombreRaiz }, ...partes]
  })

  // ---- Árbol lateral ----
  const arbolEl = ref(null)
  const firmaArbol = computed(() => JSON.stringify(props.carpetas.map((c) => [c.id, c.padre_id, c.nombre])))
  const conHijas = (id) => props.carpetas.some((c) => idDe(c.padre_id) === idDe(id))
  async function cargarNodos(padre) {
    const padreId = idDe(padre?.id)
    return props.carpetas.filter((c) => idDe(c.padre_id) === padreId)
      .map((c) => ({ id: c.id, nombre: c.nombre, tieneHijos: conHijas(c.id) }))
  }
  // `refrescar` y `expandir` se llaman en serie.
  let colaArbol = Promise.resolve()
  function enArbol(accion) {
    colaArbol = colaArbol.then(() => arbolEl.value && accion(arbolEl.value))
      .catch((e) => console.warn('[gb-file-explorer] no se pudo actualizar el árbol', e))
  }
  // Ancestros de la carpeta actual (sin la raíz ni ella misma).
  const idsAncestros = () => ruta.value.slice(1, -1).map((c) => c.id)
  const expandirRuta = () => enArbol((arbol) => {
    const ids = idsAncestros()
    return ids.length ? arbol.expandir(ids) : undefined
  })
  watch(firmaArbol, () => enArbol((arbol) => arbol.refrescar()), { flush: 'post' })
  watch([arbolEl, () => JSON.stringify(idsAncestros())], expandirRuta, { flush: 'post' })

  // Firma del contenido: la selección y el menú solo se limpian si cambia, no por recibir otra referencia.
  function firmaDatos() {
    try {
      return JSON.stringify([props.carpetas, props.archivos])
    } catch (e) {
      console.warn('[gb-file-explorer] datos no comparables; se consideran modificados', e)
      return null
    }
  }
  let firmaVigente = null

  function seleccionar(item) {
    claveSeleccion.value = item ? clave(item) : null
    if (item) firmaVigente = firmaDatos()
    emit('seleccionar', item)
  }
  function navegar(id) {
    if (idDe(id) !== carpetaId.value) emit('navegar', id)
  }
  function abrir(item) {
    if (item.tipo === 'carpeta') navegar(item.id)
    else emit('abrir', item)
  }
  function subir() {
    if (ruta.value.length > 1) navegar(ruta.value[ruta.value.length - 2].id)
    else if (carpetaPerdida.value) navegar(null)
  }

  // ---- Foco al navegar con teclado ----
  let focoPendiente = null // 'espera' (se pidió navegar) | 'restaurar' (ya cambió la carpeta)
  function conservarFoco() {
    focoPendiente = 'espera'
    grillaEl.value?.focus({ preventScroll: true })
  }
  // `detail` es 0 cuando el clic de un botón viene del teclado.
  function pulsarRuta(e, accion) {
    if (e.detail === 0) conservarFoco()
    accion()
  }
  function restaurarFoco() {
    const grilla = grillaEl.value
    if (focoPendiente !== 'restaurar' || !grilla) return
    const activo = document.activeElement
    // Solo se mueve si el foco sigue en la grilla o se perdió al quitar el elemento que lo tenía.
    if (activo && activo !== document.body && activo !== grilla) return
    const destino = props.cargando ? null : grilla.querySelectorAll('[data-clave]')[indiceFoco.value]
    ;(destino ?? grilla).focus()
  }
  function onSalirFoco(e) {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) focoPendiente = null
  }
  onUpdated(restaurarFoco)

  function onTecla(e) {
    // Los encabezados son botones: Enter y Espacio los activan de forma nativa.
    if (e.target.closest?.('.gb-fe__fila--cabecera')) return
    focoPendiente = null
    const boton = e.target.closest?.('[data-clave]')
    const enfocado = boton ? visibles.value.find((i) => clave(i) === boton.dataset.clave) : undefined
    if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
      if (!enfocado) return
      const r = boton.getBoundingClientRect()
      // Sin acciones aplicables no se cancela la tecla: queda el menú nativo.
      if (!abrirMenu(enfocado, r.left + 16, r.bottom, boton)) return
      e.preventDefault()
      seleccionar(enfocado)
      return
    }
    if (e.key === 'Backspace') {
      e.preventDefault()
      if (ruta.value.length > 1 || carpetaPerdida.value) conservarFoco()
      return subir()
    }
    if (e.key === 'Escape') return seleccionar(null)
    if (e.key === 'Enter') {
      const item = enfocado ?? itemSeleccionado.value
      if (!item) return
      e.preventDefault()
      if (item.tipo === 'carpeta') conservarFoco()
      return abrir(item)
    }
    const paso = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key]
    if (!paso || !visibles.value.length) return
    e.preventDefault()
    const base = enfocado ? visibles.value.indexOf(enfocado) : itemSeleccionado.value ? indiceFoco.value : null
    const i = base === null ? 0 : Math.min(visibles.value.length - 1, Math.max(0, base + paso))
    seleccionar(visibles.value[i])
    const grilla = e.currentTarget
    nextTick(() => grilla.querySelectorAll('[data-clave]')[i]?.focus())
  }

  // Al cambiar de carpeta, de búsqueda o de contenido, la selección anterior deja de ser válida.
  function limpiarSeleccion() {
    if (claveSeleccion.value) seleccionar(null)
    cerrarMenu()
  }
  watch(carpetaId, () => {
    filtro.value = ''
    if (focoPendiente) {
      focoPendiente = 'restaurar'
      nextTick(restaurarFoco)
    }
  })
  watch([carpetaId, filtro], limpiarSeleccion)
  watch([() => props.carpetas, () => props.archivos], () => {
    const nueva = firmaDatos()
    const igual = nueva !== null && nueva === firmaVigente
    firmaVigente = nueva
    if (!igual) limpiarSeleccion()
  })

  // ---- Botones propios de la barra ----
  const contexto = () => ({ seleccionado: itemSeleccionado.value, carpetaActual: props.carpetaActual })
  const botonesBarra = computed(() => resolverBotones(props.botones, contexto()))
  function pulsarBoton(b) {
    const datos = contexto()
    b.ejecutar?.(datos)
    emit('boton', { id: b.id, ...datos })
  }

  // ---- Miniaturas diferidas ----
  // Estado interno: no muta `archivos` (eso limpiaría la selección).
  const grillaEl = ref(null)
  const urlsDiferidas = reactive(new Map())
  const miniaturas = crearMiniaturas({
    alCambiar: (c, url) => (url ? urlsDiferidas.set(c, url) : urlsDiferidas.delete(c)),
  })
  // Una `miniatura` (URL directa) tiene prioridad sobre la diferida.
  function claveDiferida(item) {
    const d = item.miniaturaDiferida
    if (item.miniatura || !d || d.clave === undefined || d.clave === null || typeof d.cargar !== 'function') return undefined
    return String(d.clave)
  }
  const diferidas = computed(() => {
    const mapa = new Map()
    for (const item of items.value) {
      const c = claveDiferida(item)
      if (c !== undefined) mapa.set(c, item.miniaturaDiferida)
    }
    return mapa
  })
  let observador = null
  const observados = new Map() // elemento -> { clave, visible }

  function cambiarVisible(el, visible) {
    const estado = observados.get(el)
    if (!estado) return
    estado.visible = visible
    if (visible) {
      const d = diferidas.value.get(estado.clave)
      if (d) miniaturas.pedir(estado.clave, (_, signal) => d.cargar(d.clave, signal))
    } else descartarSiNadieLaVe(estado.clave)
  }
  function descartarSiNadieLaVe(c) {
    if (![...observados.values()].some((o) => o.visible && o.clave === c)) miniaturas.descartar(c)
  }
  function dejarDeObservar(el) {
    const { clave: c } = observados.get(el)
    observados.delete(el)
    observador?.unobserve(el)
    descartarSiNadieLaVe(c)
  }
  // Ajusta lo observado a los ítems dibujados (solo la vista de iconos marca `data-miniatura`).
  function sincronizarMiniaturas() {
    const actuales = new Set(grillaEl.value?.querySelectorAll('[data-miniatura]'))
    for (const [el, estado] of [...observados]) {
      if (!actuales.has(el) || estado.clave !== el.dataset.miniatura) dejarDeObservar(el)
    }
    for (const el of actuales) {
      if (observados.has(el)) continue
      observados.set(el, { clave: el.dataset.miniatura, visible: false })
      if (observador) observador.observe(el)
      else cambiarVisible(el, true)
    }
  }
  onMounted(() => {
    if (typeof IntersectionObserver !== 'undefined') {
      observador = new IntersectionObserver(
        (entradas) => entradas.forEach((e) => cambiarVisible(e.target, e.isIntersecting)),
        { root: grillaEl.value, rootMargin: '200px' },
      )
    }
    sincronizarMiniaturas()
  })
  onUpdated(sincronizarMiniaturas)
  // Al cambiar de carpeta se cancela lo pendiente y se revocan las URLs; luego se vuelve a observar.
  watch(carpetaId, () => {
    for (const el of [...observados.keys()]) dejarDeObservar(el)
    miniaturas.reiniciar()
    nextTick(sincronizarMiniaturas)
  })
  onBeforeUnmount(() => {
    observador?.disconnect()
    observados.clear()
    miniaturas.destruir()
  })

  // ---- Menú contextual ----
  const menu = ref(null) // { x, y, item, acciones, origen }
  const menuEl = ref(null)

  // `origen`: elemento que recupera el foco al cerrar con Escape, Tab o al elegir una acción.
  function abrirMenu(item, x, y, origen = null) {
    const acciones = accionesDe(props.menuContextual, item)
    if (!acciones.some((a) => !a.separador)) { cerrarMenu(); return false }
    menu.value = { x, y, item, acciones, origen }
    firmaVigente = firmaDatos()
    nextTick(ajustarMenu)
    return true
  }
  // Mantiene el menú dentro de la ventana y enfoca la primera acción habilitada.
  function ajustarMenu() {
    const el = menuEl.value
    if (!el || !menu.value) return
    const { width, height } = el.getBoundingClientRect()
    menu.value = {
      ...menu.value,
      x: Math.max(4, Math.min(menu.value.x, window.innerWidth - width - 4)),
      y: Math.max(4, Math.min(menu.value.y, window.innerHeight - height - 4)),
    }
    el.querySelector('[role="menuitem"]:not([disabled])')?.focus()
  }
  function cerrarMenu() {
    menu.value = null
  }
  // Cierre pedido por el usuario desde el propio menú: el foco vuelve al ítem.
  function cerrarYDevolverFoco() {
    const origen = menu.value?.origen
    cerrarMenu()
    origen?.focus({ preventScroll: true })
  }
  // El item con los objetos actuales de `carpetas`/`archivos` (pueden haberse recargado con el menú abierto).
  function vigente(item) {
    if (item.tipo === 'carpeta') {
      const c = buscarCarpeta(item.id)
      return c ? itemCarpeta(c) : item
    }
    const a = props.archivos.find((x) => idDe(x.id) === idDe(item.id))
    return a ? itemArchivo(a) : item
  }
  function elegirAccion(a) {
    const item = vigente(menu.value.item)
    cerrarYDevolverFoco()
    a.ejecutar?.(item)
    emit('accion', { id: a.id, item })
  }

  function onMenuItem(e, item) {
    if (!abrirMenu(item, e.clientX, e.clientY, e.currentTarget)) return
    e.preventDefault()
    seleccionar(item)
  }
  let pulsacion = null // { temporizador, x, y }
  function cancelarPulsacion() {
    clearTimeout(pulsacion?.temporizador)
    pulsacion = null
  }
  function onPulsar(e, item) {
    cancelarPulsacion()
    if (e.pointerType !== 'touch') return
    const { clientX: x, clientY: y, currentTarget: origen } = e
    const temporizador = setTimeout(() => {
      pulsacion = null
      if (abrirMenu(item, x, y, origen)) seleccionar(item)
    }, 500)
    pulsacion = { temporizador, x, y }
  }
  function onMover(e) {
    if (pulsacion && Math.hypot(e.clientX - pulsacion.x, e.clientY - pulsacion.y) > 10) cancelarPulsacion()
  }
  onBeforeUnmount(cancelarPulsacion)

  // Delegado en el panel para cubrir toda la fila del nodo (margen, desplegador y espacio libre), no solo el nombre.
  // Con Shift+F10 o la tecla Menú el evento llega al `li[role="treeitem"]`, que tiene el foco.
  function onMenuArbol(e) {
    const porTeclado = e.target.matches('[role="treeitem"]')
    const fila = porTeclado ? e.target.querySelector(':scope > .gb-tree-view__fila') : e.target.closest('.gb-tree-view__fila')
    const nodo = fila?.querySelector('[data-carpeta]')
    if (!nodo) return
    // El atributo del DOM es texto; los ids de carpeta pueden ser numéricos.
    const carpeta = buscarCarpeta(nodo.dataset.carpeta)
    if (!carpeta) {
      console.warn('[gb-file-explorer] carpeta del árbol no encontrada', nodo.dataset.carpeta)
      return
    }
    let { clientX: x, clientY: y } = e
    if (porTeclado) {
      const r = fila.getBoundingClientRect()
      x = r.left + 16
      y = r.bottom
    }
    if (!abrirMenu(itemCarpeta(carpeta), x, y, fila.closest('[role="treeitem"]'))) return
    e.preventDefault()
  }

  function onTeclaMenu(e) {
    if (e.key === 'Tab') return cerrarYDevolverFoco()
    const paso = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!paso || !menuEl.value) return
    e.preventDefault()
    const botones = [...menuEl.value.querySelectorAll('[role="menuitem"]:not([disabled])')]
    if (!botones.length) return
    const actual = botones.indexOf(document.activeElement)
    const siguiente = actual < 0 ? (paso > 0 ? 0 : botones.length - 1) : (actual + paso + botones.length) % botones.length
    botones[siguiente].focus()
  }

  // Cerrar al pulsar fuera del menú, con Escape, al cambiar la ventana o al desplazar.
  function onPuntero(e) {
    focoPendiente = null
    if (menuEl.value && menuEl.value.contains(e.target)) return
    cerrarMenu()
  }
  function onTeclaDocumento(e) {
    if (e.key === 'Escape') cerrarYDevolverFoco()
  }
  onMounted(() => {
    document.addEventListener('pointerdown', onPuntero, true)
    document.addEventListener('keydown', onTeclaDocumento)
    window.addEventListener('resize', cerrarMenu)
    window.addEventListener('scroll', cerrarMenu, true)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('pointerdown', onPuntero, true)
    document.removeEventListener('keydown', onTeclaDocumento)
    window.removeEventListener('resize', cerrarMenu)
    window.removeEventListener('scroll', cerrarMenu, true)
  })
</script>
