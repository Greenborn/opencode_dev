# @greenborn/common-css

Framework CSS liviano compatible con las clases de Bootstrap 5.3 (grilla, utilidades, formularios, botones, cards, alertas, tablas, navegación). CSS estándar, sin preprocesador, sin JavaScript y sin dependencias en tiempo de ejecución.

## Objetivos

- **Peso mínimo:** el `.min.css` pesa unos 50 KB y unos 8,6 KB gzip. La prueba falla si supera 12 KB gzip.
- **Compatibilidad:** CSS 2.1 + flexbox + media queries + variables CSS. Sin `:is()`, `:where()`, `@layer`, `color-mix()` ni `grid` CSS. Compatible con navegadores actuales; el soporte antiguo se contempla solo en casos puntuales.
- **Compatibilidad con Bootstrap:** mismos nombres de clases y mismos breakpoints (576/768/992/1200/1400 px) y anchos de contenedor (540/720/960/1140/1320 px). Las clases que no están implementadas se listan abajo.

## Uso

```html
<link rel="stylesheet" href="node_modules/@greenborn/common-css/dist/common-css.min.css">
```

```js
import '@greenborn/common-css/min' // exports: "." (legible) y "./min" (minificado)
```

**Consumo recomendado: siempre la versión minificada** (`dist/common-css.min.css`, export `./min`) en todos los paquetes y proyectos consumidores. Los consumidores futuros deben usar la minificada; la legible (`dist/common-css.css`, export `.`) es solo para depuración. El minificado lo genera `lightningcss` (devDependency) en `scripts/build.mjs`, con objetivos Chrome/Edge 90, Firefox 88 y Safari 14.

Sin JavaScript: `.modal`, `.tooltip`, `.toast`, `.offcanvas`, `.popover` y `[data-bs-toggle]` no están incluidos; `.collapse` y `.dropdown-menu` solo muestran u ocultan con la clase `.show` que aplica el código del proyecto.

## Variables y tema

Las variables están en `:root` con prefijo `--gb-*` (por ejemplo `--gb-body-bg`, `--gb-border-color`, `--gb-radius`, `--gb-gutter-x`). Los colores base están como `--gb-primary`, `--gb-secondary`, `--gb-success`, `--gb-danger`, `--gb-warning`, `--gb-info`, `--gb-light` y `--gb-dark`.

Tema oscuro: `data-theme="dark"` o `data-bs-theme="dark"` en `<html>` (o en cualquier contenedor).

Los `--bs-*` de Bootstrap **no** se leen: para migrar desde Bootstrap, renombrar las sobrescrituras a `--gb-*`.

## Clases incluidas

- **Grilla:** `container`, `container-fluid`, `row`, `col`, `col-auto`, `col-N`, `col-{bp}-N`, `row-cols-N`, `row-cols-{bp}-N`, `g-0`, `g-2` a `g-5`.
- **Display y flex:** `d-*` (con breakpoints), `flex-*`, `justify-content-*`, `align-items-*`, `align-self-*`, `order-*`, `gap-0` a `gap-5`.
- **Espaciado:** `m*`/`p*` con `0` a `5`, `auto` y `n1` a `n5` (solo margen); breakpoints solo en las combinaciones de `ESPACIADO_RESPONSIVO` del generador.
- **Posición y tamaño:** `position-*`, `fixed-*`, `sticky-top`, `top/bottom/start/end-{0,50,100}`, `w-*`, `h-*`, `mw-100`, `overflow-*`, `opacity-*`.
- **Tipografía:** `h1`–`h6`, `.h1`–`.h6`, `display-1`/`3`/`4`/`5`, `fs-1`–`fs-6`, `fw-*`, `fst-*`, `lh-*`, `text-*` (alineación, color, emphasis, subtle, transformaciones, truncado), `font-monospace`, `small`.
- **Color y fondo:** `text-{color}`, `bg-{color}`, `bg-{color}-subtle`, `text-bg-{color}[-subtle]`, `border-{color}[-subtle]`, `bg-body`, `bg-body-tertiary`.
- **Bordes y sombras:** `border*`, `rounded*`, `shadow*`.
- **Botones:** `btn`, `btn-sm`, `btn-lg`, `btn-{color}`, `btn-outline-{color}`, `btn-group[-sm]`, `btn-check`.
- **Formularios:** `form-label`, `form-control[-sm|-lg|-color|-plaintext]`, `form-select[-sm]`, `form-text`, `form-check[-input|-label|-inline]`, `form-switch`, `form-range`, `input-group[-sm]`, `input-group-text`, `is-invalid`, `invalid-feedback`.
- **Componentes:** `card*`, `alert*` (incluye `-dismissible` sin botón de cierre), `badge`, `spinner-border[-sm]`, `progress`, `progress-bar`, `list-group*`, `nav*`, `navbar*` (incluye `navbar-expand-{bp}`), `dropdown*`, `breadcrumb*`, `collapse`, `show`, `active`, `disabled`, `table*`, `table-responsive`.
- **Accesibilidad:** `visually-hidden`, `vr`, `user-select-all`, animación de spinner reducida con `prefers-reduced-motion`.

No están implementados: `offcanvas`, `modal`, `toast`, `tooltip`, `popover`, `accordion`, `carousel`, `scrollspy`, `placeholder`, `ratio`, `object-fit-*`, `btn-close` y los `link-*`. Lo que sí existe pero no está en la lista de SGI puede cambiar; las pruebas cubren solo las clases de `test/cobertura.test.mjs`.

## Desarrollo

```bash
npm run build   # regenera dist/common-css.css y dist/common-css.min.css
npm test        # cobertura de clases de SGI, propiedades válidas y presupuesto de peso
npm run demo    # demo en http://localhost:5175/demo/
```

- `src/base.css`, `src/layout.css` y `src/components.css` se escriben a mano.
- `scripts/build.mjs` genera colores, utilidades responsive, espaciado y las variantes de color (`btn-*`, `alert-*`, `text-bg-*`, etc.). Para agregar un color, sumarlo al arreglo `COLORES`.
- `dist/` se versiona: los consumidores lo usan directamente.

## Estado

- Versión 0.1.0, **no publicada en npm**. Antes de publicar: workflow de GitHub Actions con tag `common-css-v<version>` y trusted publisher configurado (ver `AGENTS.md` del monorepo).
- Pendiente: revisión visual en navegadores objetivo (solo se verificó que la demo carga y que el CSS se sirve).
