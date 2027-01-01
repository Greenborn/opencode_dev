<template>
  <Teleport to="body" :disabled="!fullscreen">
  <div class="rt-wrapper" ref="wrapperRef" :class="{ 'rt-fullscreen': fullscreen }" :style="fullscreen ? fsStyle : null" @contextmenu.prevent="onContextMenu">
    <div class="rt-toolbar">
      <span class="rt-title">{{ title }}</span>
      <div class="rt-mob-controls">
        <button class="rt-btn" @pointerdown.prevent @click="sendInput('\t')" title="Enviar Tab">Tab</button>
        <button class="rt-btn" @pointerdown.prevent @click="sendArrow('A')" title="Enviar flecha arriba">↑</button>
        <button class="rt-btn" @pointerdown.prevent @click="sendArrow('B')" title="Enviar flecha abajo">↓</button>
        <button class="rt-btn" @pointerdown.prevent @click="paste" :disabled="pasting" title="Pegar contenido del portapapeles">
          <span v-if="pasting" class="rt-spin"></span>
          <template v-else>Pegar</template>
        </button>
      </div>
      <div class="rt-actions">
        <button class="rt-btn" @pointerdown.prevent @click="toggleFullscreen" :title="fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'">⛶</button>
        <button class="rt-btn" @pointerdown.prevent @click="emitClose" title="Cerrar terminal">✕</button>
      </div>
    </div>
    <div ref="containerRef" class="rt-container"></div>
    <div v-if="aviso" class="rt-aviso" role="status">{{ aviso }}</div>
    <div v-if="ctxMenu.show" ref="menuRef" class="rt-ctx-menu" :style="{ top: ctxMenu.y + 'px', left: ctxMenu.x + 'px' }" @click.stop>
      <button class="rt-ctx-btn" @pointerdown.prevent @click="copySelection" :disabled="!hasSelection">📋 Copiar</button>
    </div>
  </div>
  </Teleport>
</template>

<script>
import { ref, onMounted, onUnmounted, nextTick, watch } from 'vue'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'

export default {
  name: 'RemoteTerminal',
  props: {
    title: { type: String, default: 'terminal' },
    terminalId: { type: String, default: null },
    fontSize: { type: Number, default: 13 },
    convertEol: { type: Boolean, default: true },
  },
  emits: ['input', 'resize', 'close', 'ready', 'exit'],
  setup(props, { emit }) {
    const containerRef = ref(null)
    const wrapperRef = ref(null)
    const fullscreen = ref(false)
    const ctxMenu = ref({ show: false, x: 0, y: 0 })
    const menuRef = ref(null)
    const hasSelection = ref(false)
    const pasting = ref(false)
    const fsStyle = ref({})
    const aviso = ref('')

    let terminal = null
    let fitAddon = null
    let resizeObserver = null
    let ctxCloseHandler = null
    let ctxTimer = null
    let avisoTimer = null
    let lastId = null
    let lastSize = null
    let fitting = false
    let replaying = 0
    // Respuestas que xterm genera solo ante consultas (DA, DSR/CPR, DECRPM, ventana, DCS, OSC).
    const AUTO_REPLY = /^\x1b(?:\[[?>]?[\d;]*(?:c|n|R|t|\$y)|P[\s\S]*\x1b\\|\][\s\S]*(?:\x07|\x1b\\))$/

    // force: emite aunque el tamaño no haya cambiado.
    function emitResize(force) {
      const { cols, rows } = terminal
      if (!force && lastSize && lastSize.cols === cols && lastSize.rows === rows) return
      lastSize = { cols, rows }
      emit('resize', { cols, rows })
    }

    function fit(force) {
      if (!fitAddon || !terminal) return
      const c = containerRef.value
      if (!c || !c.clientWidth || !c.clientHeight) return // oculto: no hay tamaño válido
      try {
        fitting = true
        fitAddon.fit()
        emitResize(force)
      } catch (err) {
        console.log('[RemoteTerminal] fit error:', err.message)
      } finally {
        fitting = false
      }
    }

    // Llamada explícita del consumidor: siempre emite resize (si está visible).
    function fitTerminal() {
      fit(true)
    }

    // No usa instanceof: falla con arreglos creados en otro realm (iframe).
    const esBytes = (d) => Object.prototype.toString.call(d) === '[object Uint8Array]'

    function write(data) {
      if (terminal && data != null) terminal.write(esBytes(data) ? data : String(data))
    }

    function writeHistory(data) {
      if (!terminal || data == null) return
      // Los callbacks respetan el orden de la cola de escritura de xterm.
      terminal.write('', () => { replaying++ })
      write(data)
      terminal.write('', () => { replaying-- })
    }

    // Encolados para no adelantarse a escrituras pendientes.
    function clear() {
      terminal?.write('', () => terminal?.clear())
    }

    function reset() {
      terminal?.write('\x1bc')
    }

    function writeExit(code) {
      if (terminal) {
        terminal.write(`\r\n\x1b[38;5;245m[proceso terminado: código ${code !== undefined ? code : '-'}]\x1b[0m\r\n`)
      }
    }

    function updateFsSize() {
      const vv = window.visualViewport
      fsStyle.value = vv ? { width: vv.width + 'px', height: vv.height + 'px', top: vv.offsetTop + 'px', left: vv.offsetLeft + 'px' } : {}
    }

    function onViewportChange() {
      if (!fullscreen.value) return
      updateFsSize()
      nextTick(() => fit(false))
    }

    function enterFullscreen() {
      updateFsSize()
      window.addEventListener('resize', onViewportChange)
      window.addEventListener('orientationchange', onViewportChange)
      window.visualViewport?.addEventListener('resize', onViewportChange)
      window.visualViewport?.addEventListener('scroll', onViewportChange)
    }

    function exitFullscreen() {
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('orientationchange', onViewportChange)
      window.visualViewport?.removeEventListener('resize', onViewportChange)
      window.visualViewport?.removeEventListener('scroll', onViewportChange)
      fsStyle.value = {}
    }

    function toggleFullscreen() {
      // Teleport mueve el nodo y el navegador le quita el foco: se repone.
      const previo = wrapperRef.value?.contains(document.activeElement) ? document.activeElement : null
      fullscreen.value = !fullscreen.value
      if (fullscreen.value) enterFullscreen()
      else exitFullscreen()
      closeMenu()
      nextTick(() => { previo?.focus(); fit(false); setTimeout(() => fit(false), 100) })
    }

    // Scroll táctil: arrastre vertical -> scrollLines, con inercia. Tap -> foco.
    const TAP_THRESHOLD = 8
    let touch = null
    let inertiaId = null

    function cellHeight() {
      const screen = terminal?.element?.querySelector('.xterm-screen')
      return screen && terminal.rows ? screen.clientHeight / terminal.rows : 18
    }

    // En buffer alternativo con mouse activo no hay historial: se envía la rueda a la aplicación.
    function scrollBy(lines, pos) {
      const mode = terminal.modes.mouseTrackingMode
      // x10 no informa rueda (xterm la traduciría a flechas).
      if (terminal.buffer.active.type !== 'alternate' || mode === 'none' || mode === 'x10') {
        terminal.scrollLines(lines)
        return
      }
      for (let i = 0; i < Math.abs(lines); i++) {
        terminal.element.dispatchEvent(new WheelEvent('wheel', {
          deltaY: Math.sign(lines),
          deltaMode: WheelEvent.DOM_DELTA_LINE,
          clientX: pos.x,
          clientY: pos.y,
          bubbles: true,
          cancelable: true,
        }))
      }
    }

    function stopInertia() {
      if (inertiaId) { cancelAnimationFrame(inertiaId); inertiaId = null }
    }

    function onTouchStart(e) {
      stopInertia()
      if (e.touches.length !== 1) { touch = null; return }
      const t = e.touches[0]
      touch = { y0: t.clientY, x0: t.clientX, lastY: t.clientY, lastT: e.timeStamp, v: 0, rest: 0, moved: false }
    }

    function onTouchMove(e) {
      if (!touch || !terminal || e.touches.length !== 1) return
      const t = e.touches[0]
      if (!touch.moved) {
        if (Math.hypot(t.clientX - touch.x0, t.clientY - touch.y0) < TAP_THRESHOLD) return
        touch.moved = true
      }
      if (e.cancelable) e.preventDefault()
      const dy = touch.lastY - t.clientY
      const dt = Math.max(1, e.timeStamp - touch.lastT)
      touch.v = dy / dt
      touch.lastY = t.clientY
      touch.lastT = e.timeStamp
      touch.rest += dy / cellHeight()
      const lines = Math.trunc(touch.rest)
      touch.x = t.clientX
      if (lines) { scrollBy(lines, { x: t.clientX, y: t.clientY }); touch.rest -= lines }
    }

    function onTouchEnd(e) {
      if (!touch) return
      const { moved, v } = touch
      const pos = { x: touch.x, y: touch.lastY }
      touch = null
      if (!moved) { terminal?.focus(); return }
      let vel = v * 16 / cellHeight() // líneas por frame
      if (Math.abs(vel) < 0.05) return
      let rest = 0
      const step = () => {
        if (!terminal) return
        vel *= 0.95
        rest += vel
        const lines = Math.trunc(rest)
        if (lines) { scrollBy(lines, pos); rest -= lines }
        inertiaId = Math.abs(vel) > 0.02 ? requestAnimationFrame(step) : null
      }
      inertiaId = requestAnimationFrame(step)
    }

    function emitClose() {
      emit('close')
    }

    function sendInput(data) {
      if (data == null) return
      emit('input', String(data))
    }

    function sendArrow(letra) {
      const app = terminal?.modes.applicationCursorKeysMode
      sendInput((app ? '\x1bO' : '\x1b[') + letra)
    }

    // Textarea temporal para execCommand. Va dentro del wrapper para no chocar con
    // trampas de foco de modales, y al terminar devuelve el foco a quien lo tenía.
    function withTextarea(fn) {
      const previo = document.activeElement
      const ta = document.createElement('textarea')
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      const host = wrapperRef.value || document.body
      host.appendChild(ta)
      try {
        return fn(ta)
      } finally {
        ta.remove()
        previo?.focus?.()
      }
    }

    function mostrarAviso(texto) {
      aviso.value = texto
      clearTimeout(avisoTimer)
      avisoTimer = setTimeout(() => { aviso.value = '' }, 5000)
    }

    async function paste() {
      if (pasting.value || !terminal) return
      pasting.value = true
      try {
        let texto = ''
        try {
          texto = (await navigator.clipboard.readText()) || ''
        } catch (err) {
          console.log('[RemoteTerminal] clipboard no disponible, probando lectura legacy:', err.message)
          texto = withTextarea((ta) => {
            ta.focus()
            document.execCommand('paste')
            return ta.value || ''
          })
          if (!texto) {
            console.log('[RemoteTerminal] no se pudo leer el portapapeles')
            mostrarAviso('No se pudo leer el portapapeles. Pegá con Ctrl+Shift+V (o Cmd+V).')
          }
        }
        // terminal.paste respeta bracketed paste y sale por onData (evento input).
        if (texto) terminal?.paste(texto)
      } catch (err) {
        console.log('[RemoteTerminal] error al pegar:', err.message)
        mostrarAviso('No se pudo pegar desde el portapapeles.')
      } finally {
        pasting.value = false
      }
    }

    function removeCtxListener() {
      clearTimeout(ctxTimer)
      if (ctxCloseHandler) {
        document.removeEventListener('click', ctxCloseHandler)
        ctxCloseHandler = null
      }
    }

    function closeMenu() {
      ctxMenu.value.show = false
      removeCtxListener()
    }

    // Mantiene el menú dentro del wrapper (que recorta con overflow: hidden).
    function clampMenu() {
      const menu = menuRef.value
      const wrapper = wrapperRef.value
      if (!menu || !wrapper) return
      const maxX = Math.max(0, wrapper.clientWidth - menu.offsetWidth)
      const maxY = Math.max(0, wrapper.clientHeight - menu.offsetHeight)
      ctxMenu.value.x = Math.min(Math.max(0, ctxMenu.value.x), maxX)
      ctxMenu.value.y = Math.min(Math.max(0, ctxMenu.value.y), maxY)
    }

    function onContextMenu(e) {
      if (!terminal) return
      hasSelection.value = !!terminal.getSelection()
      const rect = wrapperRef.value?.getBoundingClientRect()
      ctxMenu.value = rect
        ? { show: true, x: e.clientX - rect.left, y: e.clientY - rect.top }
        : { show: true, x: e.clientX, y: e.clientY }
      nextTick(clampMenu)
      removeCtxListener()
      ctxCloseHandler = closeMenu
      ctxTimer = setTimeout(() => document.addEventListener('click', ctxCloseHandler), 0)
    }

    async function copySelection() {
      if (!terminal) return
      const text = terminal.getSelection()
      if (!text) return
      closeMenu()
      try {
        if (!navigator.clipboard?.writeText) throw new Error('navigator.clipboard no disponible')
        await navigator.clipboard.writeText(text)
      } catch (err) {
        console.log('[RemoteTerminal] clipboard no disponible, copiando con execCommand:', err.message)
        try {
          const ok = withTextarea((ta) => {
            ta.value = text
            ta.focus()
            ta.select()
            return document.execCommand('copy')
          })
          if (!ok) console.log('[RemoteTerminal] Error al copiar: execCommand devolvió false')
        } catch (errLegacy) {
          console.log('[RemoteTerminal] Error al copiar:', errLegacy.message)
        }
      }
    }

    watch(() => props.terminalId, (val) => {
      if (!val) return
      if (lastId && val !== lastId) {
        // Watcher 'pre': la limpieza queda encolada antes de lo que el consumidor
        // escriba una vez propagada la prop (nextTick o respuesta asíncrona).
        stopInertia()
        reset()
      }
      lastId = val
      lastSize = null // la nueva sesión necesita recibir el tamaño
      nextTick(() => {
        terminal?.focus()
        fit(false)
      })
    })

    watch(() => props.fontSize, (val) => {
      if (!terminal) return
      terminal.options.fontSize = val
      fit(false)
    })

    watch(() => props.convertEol, (val) => {
      if (terminal) terminal.options.convertEol = val
    })

    onMounted(() => {
      terminal = new Terminal({
        cursorBlink: true,
        cursorStyle: 'bar',
        fontSize: props.fontSize,
        fontFamily: "'Cascadia Code', 'Fira Code', 'JetBrains Mono', 'Consolas', monospace",
        lineHeight: 1.4,
        allowTransparency: true,
        convertEol: props.convertEol,
        scrollback: 10000,
        theme: {
          background: '#0d1117',
          foreground: '#e6edf3',
          cursor: '#3fb950',
          cursorAccent: '#0d1117',
          selectionBackground: '#264f78',
          black: '#484f58',
          red: '#ff7b72',
          green: '#3fb950',
          yellow: '#d29922',
          blue: '#58a6ff',
          magenta: '#bc8cff',
          cyan: '#39c5cf',
          white: '#e6edf3',
          brightBlack: '#6e7681',
          brightRed: '#ffa198',
          brightGreen: '#56d364',
          brightYellow: '#e3b341',
          brightBlue: '#79c0ff',
          brightMagenta: '#d2a8ff',
          brightCyan: '#56d4dd',
          brightWhite: '#ffffff',
        },
      })

      fitAddon = new FitAddon()
      terminal.loadAddon(fitAddon)
      terminal.open(containerRef.value)

      lastId = props.terminalId

      terminal.onData((data) => {
        if (replaying && AUTO_REPLY.test(data)) return // respuesta a una consulta del historial
        emit('input', data)
      })

      terminal.onResize(() => {
        if (!fitting) emitResize(false)
      })

      nextTick(() => fit(false))

      resizeObserver = new ResizeObserver(() => fit(false))
      if (wrapperRef.value) resizeObserver.observe(wrapperRef.value)

      const c = containerRef.value
      c.addEventListener('touchstart', onTouchStart, { passive: true })
      c.addEventListener('touchmove', onTouchMove, { passive: false })
      c.addEventListener('touchend', onTouchEnd, { passive: true })
      c.addEventListener('touchcancel', onTouchEnd, { passive: true })

      emit('ready', { terminalId: props.terminalId })
    })

    onUnmounted(() => {
      removeCtxListener()
      clearTimeout(avisoTimer)
      if (resizeObserver) resizeObserver.disconnect()
      exitFullscreen()
      stopInertia()
      if (terminal) {
        terminal.dispose()
        terminal = null
      }
    })

    return {
      containerRef,
      wrapperRef,
      fullscreen,
      fsStyle,
      ctxMenu,
      menuRef,
      hasSelection,
      pasting,
      aviso,
      write,
      writeHistory,
      writeExit,
      clear,
      reset,
      sendArrow,
      fitTerminal,
      toggleFullscreen,
      emitClose,
      sendInput,
      paste,
      onContextMenu,
      copySelection,
    }
  },
}
</script>

<style scoped>
.rt-wrapper {
  position: relative;
  border: 1px solid #30363d;
  border-radius: 8px;
  overflow: hidden;
  margin: 8px 0;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
  display: flex;
  flex-direction: column;
  background: #0d1117;
}

.rt-toolbar {
  background: #161b22;
  border-bottom: 1px solid #30363d;
  display: flex;
  align-items: center;
  padding: 4px 10px;
  gap: 8px;
}

.rt-title {
  color: #8b949e;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  font-size: 0.75rem;
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rt-actions {
  display: flex;
  gap: 4px;
}

.rt-mob-controls {
  display: none;
  align-items: center;
  gap: 4px;
}

.rt-btn {
  background: none;
  border: 1px solid #30363d;
  border-radius: 4px;
  color: #8b949e;
  cursor: pointer;
  font-size: 0.8rem;
  line-height: 1;
  padding: 2px 6px;
  white-space: nowrap;
}

.rt-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.rt-btn:hover:not(:disabled) {
  background: #21262d;
  border-color: #58a6ff;
  color: #e6edf3;
}

.rt-spin {
  display: inline-block;
  width: 10px;
  height: 10px;
  border: 2px solid #8b949e;
  border-top-color: transparent;
  border-radius: 50%;
  animation: rt-spin 0.8s linear infinite;
  vertical-align: middle;
}

@keyframes rt-spin {
  to { transform: rotate(360deg); }
}

.rt-container {
  touch-action: none;
  height: 380px;
  padding: 0;
  background: #0d1117;
}

.rt-wrapper.rt-fullscreen {
  position: fixed;
  inset: 0;
  width: 100vw;
  width: 100dvw;
  height: 100vh;
  height: 100dvh;
  max-width: none;
  box-sizing: border-box;
  border: 0;
  /* Por encima de cualquier modal de vue-greenborn-modal-manager (base 10100). */
  z-index: 2147483000;
  margin: 0 !important;
  border-radius: 0;
}

.rt-wrapper.rt-fullscreen .rt-mob-controls {
  display: flex;
}

@media (max-width: 767.98px) {
  .rt-mob-controls {
    display: flex;
  }
}

.rt-wrapper.rt-fullscreen .rt-container {
  flex: 1;
  height: 100%;
  min-height: 0;
}

.rt-container :deep(.xterm) {
  height: 100%;
  padding: 0 8px;
}

.rt-aviso {
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: 8px;
  z-index: 2100;
  background: #21262d;
  border: 1px solid #d29922;
  border-radius: 6px;
  color: #e6edf3;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  font-size: 0.75rem;
  padding: 6px 10px;
}

.rt-ctx-menu {
  position: absolute;
  z-index: 2100;
  background: #21262d;
  border: 1px solid #30363d;
  border-radius: 6px;
  padding: 4px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  min-width: 120px;
}

.rt-ctx-btn {
  display: block;
  width: 100%;
  background: none;
  border: none;
  color: #e6edf3;
  font-size: 0.75rem;
  padding: 6px 12px;
  cursor: pointer;
  text-align: left;
  border-radius: 4px;
  white-space: nowrap;
}

.rt-ctx-btn:hover:not(:disabled) {
  background: #1f6feb;
  color: #fff;
}

.rt-ctx-btn:disabled {
  opacity: 0.4;
  cursor: default;
}
</style>
