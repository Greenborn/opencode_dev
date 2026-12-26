# Plan de correcciones: `@greenborn/vue-greenborn-reporte-contextual`

Revisión del 2026-12-26 sobre la versión 0.4.0 (publicada en npm). **Sin ejecutar.** Los hallazgos salen de la lectura de código hecha por un subagente; no se reprodujeron en navegador ni se volvieron a verificar. Confirmar cada uno antes de corregirlo.

## Contexto

- Paquete (`$PKG`): `vue-greenborn-reporte-contextual/`.
- SGI: `/media/debian/Datos_EX4/Trabajo/Greenborn/sistema-gestion-interno/sgi-backend/src` (límites en `controllers/notasDesarrolloController.js`, función `validarCampos`).
- Reglas: JavaScript puro; ningún `catch` sin registro; subir versión y publicar con el workflow (tag `reporte-contextual-v<versión>`, `publicar.sh`).
- Antes de modificar el paquete, **preguntar al usuario** si se actualizan los consumidores (7 según `PROYECTOS_PAQUETES_GREENBORN.md`, todos en `^0.4.0`).

## Puntos

| ID | Severidad | Problema | Dónde | Corrección propuesta | Evidencia |
|---|---|---|---|---|---|
| R-01 | Alta | `slugProyecto` figura como opcional, pero el SGI lo exige y el formulario no permite escribirlo | `README.md:40`, `ReporteContextual.vue:73-74`, `ReporteFormModal.vue:68,82`, `demo/App.vue:11` | Ver D1; pasar `slug-proyecto` en la demo | Confirmado por código |
| R-02 | Alta | La captura con `getDisplayMedia` no se reduce y puede superar el límite del SGI (2 × 1024 × 1024 caracteres; Express corta en 3 MB) | `ReporteFormModal.vue:107-113,131,157-168` | Aplicar a la captura la misma reducción que a las subidas y validar el tamaño antes de enviar | Falta de reducción confirmada; frecuencia sospechada |
| R-03 | Alta | La URL no se recorta (SGI: máximo 500, solo http/https); el campo no es editable. La versión (máximo 50) tiene el mismo problema | `src/utils/infoElemento.js:106` | Recortar URL y versión; ver D2 para esquemas no http | Confirmado por código |
| R-04 | Media | README sin modo móvil (`BotonReporteMovil`, `iniciarReporteMovil`, `esDispositivoMovil`, `data-reporte`) ni export por defecto | `README.md:49`, `src/index.js:10-22` | Documentar | Confirmado |
| R-05 | Media | `ReporteFormModal` se exporta, pero `ReporteFormFooter` (botón de envío) no, y `parametros.info`/`estado` no están documentados | `src/index.js:10-20` | Ver D3 | Confirmado |
| R-06 | Media | El `dist` congela el CSS de `image-editor` 0.1.2 mientras su JS es externo (`precios/front` tiene 0.1.4); `^0.1.2` no admite 0.2.0 | `src/index.js:7`, `vite.config.js:26`, `package.json:51` | No empaquetar el CSS ajeno e importarlo como externo; revisar el rango | Confirmado |
| R-07 | Media | `modal-manager` es singleton y está en `dependencies`; los consumidores necesitan `resolve.dedupe` | `package.json:52`, `README.md:43` | Ver D4 | Confirmado |
| R-08 | Media | El modo móvil resalta elementos tapados u ocultos con `opacity`; las cajas solo se recalculan con el scroll de `window` | `ReporteContextual.vue:194-225,266` | Filtrar por oclusión (`elementFromPoint`) y `opacity`; escuchar scroll en captura | Por código, sin reproducir |
| R-09 | Media | `catch` sin registro | `src/utils/modoMovil.js:19-21,28-30`, `ReporteFormModal.vue:115` | Agregar `console.log` | Confirmado |
| R-10 | Baja | Versiones inexistentes en npm citadas en la documentación (0.1.8 y 0.1.10; la primera real es 0.1.9) | `AGENTS.md:111`, `ESTADO_DESCRIPCIONES_EN_GREENBORN.md:55` | Corregir | Confirmado |
| R-11 | Baja | La tecla `d` actúa aun escribiendo en campos de texto o con modificadores; posible `TypeError` si `keydown` no trae `key` | `ReporteContextual.vue:151-161` | Ignorar campos editables y modificadores; validar `key` | Primero confirmado, `TypeError` sospechado |
| R-12 | Baja | Los elementos SVG pierden sus clases (`className` no es string) | `src/utils/infoElemento.js:30,102` | Usar `getAttribute('class')` | Confirmado |
| R-13 | Baja | La URL se envía completa, con posibles tokens en query o hash | `src/utils/infoElemento.js:106` | Ver D5 | Riesgo sospechado |
| R-14 | Baja | Falta el archivo `LICENSE` (`package.json` declara MIT) | `$PKG` | Agregarlo | Confirmado |

## Decisiones pendientes

- **D1 (R-01):** ¿`slugProyecto` pasa a ser obligatorio, o se agrega un campo en el formulario?
- **D2 (R-03):** en vistas `file://` o Capacitor, ¿qué URL se envía?
- **D3 (R-05):** ¿exportar el footer o dejar de exportar `ReporteFormModal`?
- **D4 (R-07):** ¿mover `modal-manager` a `peerDependencies`? Afecta la instalación de los consumidores.
- **D5 (R-13):** ¿filtrar la query y el hash de la URL, total o parcialmente?

## Orden sugerido

1. R-01, R-02, R-03 y R-09.
2. R-04 a R-08.
3. R-10 a R-14.
4. Subir versión, actualizar README, `PAQUETES.md` y `docs/PUBLICACION.md`, publicar y actualizar consumidores si el usuario lo aprueba.
