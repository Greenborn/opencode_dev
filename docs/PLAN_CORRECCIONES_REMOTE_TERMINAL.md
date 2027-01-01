# Plan de correcciones: vue-greenborn-remote-terminal (1.0.5 -> 1.1.0)

Rutas relativas a `vue-greenborn-remote-terminal/`. `RT` = `src/components/RemoteTerminal.vue`.
Los cambios son retrocompatibles. No publicar, no commitear, no tocar consumidores.
Marcar cada punto al terminarlo y anotar cómo se verificó.

## A. Código, tests, demo (subagente A)
- [x] 1. RT "Pegar": usar `terminal.paste()` (respeta bracketed paste); la salida sale una sola vez por `input`. -- Verificado: test jsdom (una sola emisión y bracketed paste) y Chromium con portapapeles real.
- [x] 2. RT "Copiar": funcionar sin `navigator.clipboard` (alternativa `execCommand`), sin excepción; registrar fallos y cerrar el menú. -- Verificado: tests (execCommand y fallo registrado) y Chromium sin navigator.clipboard: el texto quedó en el portapapeles. No probado en un origen HTTP real ni en Firefox/Safari.
- [x] 3. `vite.config.js`: global UMD de `@xterm/xterm` correcto para xterm 6; verificar montando el UMD por `<script>`. -- Verificado: UMD cargado por <script> en Chromium con xterm 6 y addon-fit 0.11: monta sin errores. Global usado: globalThis.
- [x] 4. Nueva prop `convertEol` (Boolean, default `true`), reactiva. -- Verificado: test (default true y cambio reactivo).
- [x] 5. Al cambiar `terminalId`, limpiar la terminal antes de que el consumidor escriba lo nuevo (cuidado con el orden del watcher); exponer `clear()` y `reset()`. -- Verificado: tests (orden con escrituras pendientes, primera asignación, clear/reset). El consumidor debe escribir después de nextTick o de una respuesta asíncrona: lo escrito en el mismo tick en que cambia su estado se borra.
- [x] 6. `resize`: no repetir el mismo tamaño de forma automática; `fitTerminal()` llamado explícitamente sigue emitiendo siempre. -- Verificado: tests (sin repetidos; fitTerminal() emite una vez por llamada; se reemite al cambiar terminalId).
- [x] 7. No ajustar ni emitir tamaño si el contenedor no tiene ancho o alto visible. -- Verificado: test con contenedor sin alto y Chromium con display:none.
- [x] 8. Botones de flechas: respetar el modo aplicación (`ESC O x` con DECCKM). -- Verificado: test con DECCKM activado.
- [x] 9. Los botones de la barra y del menú no quitan el foco (`pointerdown.prevent`), sin romper teclado/accesibilidad. -- Verificado: Chromium: el foco queda en la terminal tras Tab y pantalla completa (se repone tras el Teleport); Enter y Espacio siguen activando el botón. No probado en móvil real.
- [x] 10. Scroll táctil en buffer alternativo con mouse activo: emitir eventos de rueda. -- Verificado: Chromium con eventos táctiles por CDP: emite reportes de rueda SGR, también con la pantalla redibujándose. x10 excluido. No probado en dispositivo físico.
- [x] 11. `write()`: aceptar `Uint8Array` sin convertirlo a String. -- Verificado: test con bytes UTF-8 (detección válida entre realms).
- [x] 12. `exit`: conservar declarado y reservado (el paquete no tiene transporte); solo documentar. -- Verificado: sin cambios de código: sigue en emits y no se emite.
- [x] 13. Nuevo método `writeHistory(data)`: escribe sin emitir las respuestas automáticas de xterm por `input`. -- Verificado: tests (DA, DSR, CPR, DECRPM, DECRQSS sin input; lo tipeado durante el replay no se descarta). Filtra por patrón de respuesta; las respuestas OSC no se probaron en navegador.
- [x] 19. Tests básicos de 1, 2, 4-8, 11, 13 y script `test`. -- Verificado: npm test (vitest + jsdom): 17 tests en verde; npm run build sin errores.
- [x] 21. El menú contextual no se recorta en los bordes. -- Verificado: test de posición y clic derecho en la esquina en Chromium.
- [x] 22. Un solo manejador de `contextmenu`; quitar el listener de `click` en `document` al cerrar. -- Verificado: test (menú por el manejador del wrapper y listener quitado).
- [x] 23. Comprobar null antes de `terminal.focus()` en `nextTick`. -- Verificado: revisión de código (terminal?.focus()); sin test específico.
- [x] 24. Si "Pegar" no puede leer el portapapeles, avisar en la UI (sin `alert()`), además del log. -- Verificado: test y Chromium (aviso visible).
- [x] 25. Demo: manejar `close` y limpiar los `setTimeout`. -- Verificado: demo en el puerto 5175 con Chromium: cerrar, reabrir y respuesta simulada.

## B. Documentación y metadatos (subagente B)
- [x] 14. README: `fontSize`, `convertEol`, z-index real, flujo `@input` -> socket, métodos (`write`, `writeExit`, `writeHistory`, `clear`, `reset`, `fitTerminal`, `sendInput`, `paste`, `toggleFullscreen`), botones, tema, límites del táctil, `exit` reservado, `write` admite texto y `Uint8Array`. -- Verificado: contrastado con RemoteTerminal.vue ya modificado (props, emits, métodos retornados, z-index).
- [x] 15. Versión 1.1.0 en `package.json` y `package-lock.json`. -- Verificado: 1.1.0 en package.json y en las dos entradas del lock (antes 1.0.4).
- [x] 16. `../PROYECTOS_PAQUETES_GREENBORN.md`: npm 1.0.5, local 1.1.0 sin publicar, sgi-frontend declara ^1.0.5. -- Verificado: filas actualizadas (1.1.0 local, 1.0.5 en npm); ^1.0.5 e instalada 1.0.5 verificadas en sgi-frontend.
- [x] 17. `../ESTADO_DESCRIPCIONES_EN_GREENBORN.md` y `greenborn/src/data/demos/vue-greenborn-remote-terminal.json`: 1.0.5 (la publicada). -- Verificado: editados los dos archivos; 1.0.5 confirmada con `npm view`.
- [x] 20. `repository.directory` en `package.json`. -- Verificado: agregado en package.json.
- [x] Extra: actualizar `PAQUETES.md` y `docs/PUBLICACION.md` (script) si corresponde. -- Verificado: PAQUETES.md a mano; PUBLICACION.md regenerado con `node scripts/publicaciones.mjs doc` (figura Pendiente).

Fuera de alcance: 18 (PLAN_SEGURIDAD) y 26 (duplicado en test_desarrollo_agentes).
