// Genera dist/common-css.css (legible) y dist/common-css.min.css. Sin dependencias.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { transform } from 'lightningcss'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const leer = (ruta) => readFileSync(join(raiz, ruta), 'utf8')

// Breakpoints y anchos de contenedor de Bootstrap 5.3 (compatibilidad de clases).
const BREAKPOINTS = [['sm', 576, 540], ['md', 768, 720], ['lg', 992, 960], ['xl', 1200, 1140], ['xxl', 1400, 1320]]
const ESPACIADO = ['0', '.25rem', '.5rem', '1rem', '1.5rem', '3rem']
// Colores: hex base, hover, texto sobre el color, RGB para foco y tonos "subtle"/"emphasis".
const COLORES = [
  { n: 'primary', hex: '#0d6efd', hover: '#0b5ed7', fg: '#fff', rgb: '13,110,253', sbg: '#cfe2ff', sbd: '#9ec5fe', stx: '#084298', emp: '#052c65' },
  { n: 'secondary', hex: '#6c757d', hover: '#5c636a', fg: '#fff', rgb: '108,117,125', sbg: '#e2e3e5', sbd: '#c4c8cb', stx: '#41464b', emp: '#2b2f32' },
  { n: 'success', hex: '#198754', hover: '#157347', fg: '#fff', rgb: '25,135,84', sbg: '#d1e7dd', sbd: '#a3cfbb', stx: '#0f5132', emp: '#0a3622' },
  { n: 'danger', hex: '#dc3545', hover: '#bb2d3b', fg: '#fff', rgb: '220,53,69', sbg: '#f8d7da', sbd: '#f1aeb5', stx: '#842029', emp: '#58151c' },
  { n: 'warning', hex: '#ffc107', hover: '#ffca2c', fg: '#000', rgb: '255,193,7', sbg: '#fff3cd', sbd: '#ffe69c', stx: '#664d03', emp: '#664d03' },
  { n: 'info', hex: '#0dcaf0', hover: '#31d2f2', fg: '#000', rgb: '13,202,240', sbg: '#cff4fc', sbd: '#9eeaf9', stx: '#055160', emp: '#055160' },
  { n: 'light', hex: '#f8f9fa', hover: '#d3d4d5', fg: '#000', rgb: '248,249,250', sbg: '#fcfcfd', sbd: '#e9ecef', stx: '#495057', emp: '#495057' },
  { n: 'dark', hex: '#212529', hover: '#424649', fg: '#fff', rgb: '33,37,41', sbg: '#ced4da', sbd: '#adb5bd', stx: '#495057', emp: '#495057' },
]
// Lados de espaciado: nombre -> propiedades CSS.
const LADOS = { '': ['top', 'right', 'bottom', 'left'], t: ['top'], b: ['bottom'], s: ['left'], e: ['right'], x: ['left', 'right'], y: ['top', 'bottom'] }
// Espaciado responsive: solo las combinaciones que usa SGI (ampliar aquí si hace falta).
const ESPACIADO_RESPONSIVO = ['ms-md-3', 'ms-md-4', 'p-sm-5', 'p-md-5', 'py-md-5']

const bloque = (selector, decl) => `${selector} { ${decl} }`
const media = (min, css) => `@media (min-width: ${min}px) {\n${css}\n}`

function colores() {
  const vars = COLORES.map((c) => `  --gb-${c.n}: ${c.hex};`).join('\n')
  const out = [`:root {\n${vars}\n}`]
  for (const c of COLORES) {
    const v = `var(--gb-${c.n})`
    out.push([
      bloque(`.text-${c.n}`, `color: ${v} !important;`),
      bloque(`.text-${c.n}-emphasis`, `color: ${c.emp} !important;`),
      bloque(`.text-${c.n}-subtle`, `color: ${c.stx} !important;`),
      bloque(`.bg-${c.n}`, `background-color: ${v} !important;`),
      bloque(`.bg-${c.n}-subtle`, `background-color: ${c.sbg} !important;`),
      bloque(`.border-${c.n}`, `border-color: ${v} !important;`),
      bloque(`.border-${c.n}-subtle`, `border-color: ${c.sbd} !important;`),
      bloque(`.text-bg-${c.n}`, `color: ${c.fg} !important; background-color: ${v} !important;`),
      bloque(`.text-bg-${c.n}-subtle`, `color: ${c.stx} !important; background-color: ${c.sbg} !important;`),
      bloque(`.btn-${c.n}`, `color: ${c.fg}; background-color: ${v}; border-color: ${v};`),
      bloque(`.btn-${c.n}:hover`, `color: ${c.fg}; background-color: ${c.hover}; border-color: ${c.hover};`),
      bloque(`.btn-${c.n}:focus-visible`, `box-shadow: 0 0 0 .25rem rgba(${c.rgb},.5);`),
      bloque(`.btn-outline-${c.n}`, `color: ${v}; border-color: ${v};`),
      bloque(`.btn-outline-${c.n}:hover`, `color: ${c.fg}; background-color: ${v}; border-color: ${v};`),
      bloque(`.btn-outline-${c.n}:focus-visible`, `box-shadow: 0 0 0 .25rem rgba(${c.rgb},.5);`),
      bloque(`.alert-${c.n}`, `color: ${c.stx}; background-color: ${c.sbg}; border-color: ${c.sbd};`),
      bloque(`.list-group-item-${c.n}`, `color: ${c.stx}; background-color: ${c.sbg};`),
    ].join('\n'))
  }
  return out.join('\n')
}

function grilla() {
  const cols = (s) => {
    let r = ''
    for (let n = 1; n <= 12; n++) r += bloque(`.col${s}-${n}`, `flex: 0 0 auto; width: ${((n * 100) / 12).toFixed(5)}%;`) + '\n'
    return r
  }
  const rowCols = (s) => {
    let r = ''
    for (let n = 1; n <= 6; n++) r += bloque(`.row-cols${s}-${n} > *`, `flex: 0 0 auto; width: ${(100 / n).toFixed(5)}%;`) + '\n'
    return r
  }
  let out = cols('') + rowCols('')
  for (const [k, w] of BREAKPOINTS) {
    out += media(w, `${cols('-' + k)}${rowCols('-' + k)}`
      + `.col-${k}-auto { flex: 0 0 auto; width: auto; }\n`
      + `.col-${k} { flex: 1 0 0%; }\n`) + '\n'
  }
  return out
}

function contenedores() {
  return BREAKPOINTS.map(([, w, max]) => media(w, bloque('.container', `max-width: ${max}px;`))).join('\n')
}

function utilidadesResponsive() {
  let out = ''
  const displays = ['none', 'inline', 'inline-block', 'block', 'grid', 'table', 'flex', 'inline-flex']
  const dispBase = (s) => displays.map((v) => bloque(`.d${s}-${v}`, `display: ${v} !important;`)).join('\n')
  out += dispBase('') + '\n'
  for (const [k, w] of BREAKPOINTS) out += media(w, dispBase('-' + k)) + '\n'
  out += '.flex-row-reverse { flex-direction: row-reverse !important; }\n'
  for (const [k, w] of BREAKPOINTS) {
    out += media(w, bloque(`.flex-${k}-row`, 'flex-direction: row !important;') + '\n'
      + bloque(`.flex-${k}-column`, 'flex-direction: column !important;') + '\n'
      + [0, 1, 2, 3, 4, 5].map((o) => bloque(`.order-${k}-${o}`, `order: ${o} !important;`)).join('\n')) + '\n'
  }
  out += [0, 1, 2, 3, 4, 5].map((o) => bloque(`.order-${o}`, `order: ${o} !important;`)).join('\n') + '\n'
  for (const [k, w] of BREAKPOINTS) {
    out += media(w, bloque(`.navbar-expand-${k}`, 'flex-wrap: nowrap; justify-content: flex-start;') + '\n'
      + bloque(`.navbar-expand-${k} .navbar-toggler`, 'display: none;') + '\n'
      + bloque(`.navbar-expand-${k} .navbar-nav`, 'flex-direction: row;') + '\n'
      + bloque(`.navbar-expand-${k} .navbar-nav .nav-link`, 'padding-right: .5rem; padding-left: .5rem;')) + '\n'
  }
  // Mostrar el menú del navbar en pantallas angostas: el toggler sigue visible por defecto.
  out += '.navbar-toggler { cursor: pointer; }\n'
  return out
}

function espaciado() {
  const nombre = { m: 'margin', p: 'padding' }
  const props = (p, lados) => (lados.length === 4 ? [nombre[p]] : lados.map((l) => `${nombre[p]}-${l}`))
  let out = ''
  const regla = (clase, p, lados, valor) => bloque(`.${clase}`, props(p, lados).map((pp) => `${pp}: ${valor} !important;`).join(' '))
  for (const pref of ['m', 'p']) {
    for (const [lado, lista] of Object.entries(LADOS)) {
      const cls = (v) => `${pref}${lado ? lado : ''}-${v}`
      const sides = lado === '' ? ['top', 'right', 'bottom', 'left'] : lista
      ESPACIADO.forEach((val, i) => { out += regla(cls(i), pref, sides, val) + '\n' })
      if (pref === 'm') {
        out += bloque(`.${pref}${lado}-auto`, props(pref, sides).map((pp) => `${pp}: auto !important;`).join(' ')) + '\n'
        for (let i = 1; i <= 5; i++) out += regla(`${pref}${lado}-n${i}`, pref, sides, `-${ESPACIADO[i]}`)+ '\n'
      }
    }
  }
  // gap
  ESPACIADO.forEach((val, i) => { out += bloque(`.gap-${i}`, `gap: ${val} !important;`) + '\n' })
  // Responsive limitado a ESPACIADO_RESPONSIVO
  for (const clase of ESPACIADO_RESPONSIVO) {
    const m = /^([mp])([a-z]*)-(sm|md|lg|xl|xxl)-(\d)$/.exec(clase)
    if (!m) throw new Error(`Clase responsive inválida: ${clase}`)
    const [, pref, lado, bp, val] = m
    const bpInfo = BREAKPOINTS.find((b) => b[0] === bp)
    const sides = lado ? LADOS[lado] : LADOS['']
    out += media(bpInfo[1], regla(clase, pref, sides, ESPACIADO[val])) + '\n'
  }
  return out
}

function tipografiaYUtilidades() {
  const fs = [1, 2, 3, 4, 5, 6].map((n) => bloque(`.fs-${n}`, `font-size: ${{ 1: 2.5, 2: 2, 3: 1.75, 4: 1.5, 5: 1.25, 6: 1 }[n]}rem !important;`)).join('\n')
  const bordes = ['', '-top', '-bottom', '-start', '-end']
  const bordeCls = bordes.map((b) => {
    const prop = b === '' ? 'border' : `border${b}`
    return bloque(`.border${b}`, `${prop}: 1px solid var(--gb-border-color) !important;`) + '\n' + bloque(`.border${b}-0`, `${prop}: 0 !important;`)
  }).join('\n')
  const rad = [0, 1, 2, 3].map((n) => bloque(`.rounded-${n}`, `border-radius: ${['0', '.25rem', '.375rem', '.5rem'][n]} !important;`)).join('\n')
  return [
    fs,
    bordeCls,
    rad,
    bloque('.rounded', 'border-radius: var(--gb-radius) !important;'),
    bloque('.rounded-circle', 'border-radius: 50% !important;'),
    bloque('.rounded-pill', 'border-radius: 50rem !important;'),
    bloque('.rounded-top', 'border-top-left-radius: var(--gb-radius) !important; border-top-right-radius: var(--gb-radius) !important;'),
    bloque('.rounded-bottom', 'border-bottom-right-radius: var(--gb-radius) !important; border-bottom-left-radius: var(--gb-radius) !important;'),
    bloque('.shadow-sm', 'box-shadow: 0 .125rem .25rem rgba(0,0,0,.075) !important;'),
    bloque('.shadow', 'box-shadow: 0 .5rem 1rem rgba(0,0,0,.15) !important;'),
    bloque('.shadow-lg', 'box-shadow: 0 1rem 3rem rgba(0,0,0,.175) !important;'),
    bloque('.shadow-none', 'box-shadow: none !important;'),
    bloque('.text-start', 'text-align: left !important;'),
    bloque('.text-end', 'text-align: right !important;'),
    bloque('.text-center', 'text-align: center !important;'),
    bloque('.text-wrap', 'white-space: normal !important;'),
    bloque('.text-nowrap', 'white-space: nowrap !important;'),
    bloque('.text-break', 'word-wrap: break-word !important; word-break: break-word !important;'),
    bloque('.text-truncate', 'overflow: hidden !important; text-overflow: ellipsis !important; white-space: nowrap !important;'),
    bloque('.text-uppercase', 'text-transform: uppercase !important;'),
    bloque('.text-lowercase', 'text-transform: lowercase !important;'),
    bloque('.text-capitalize', 'text-transform: capitalize !important;'),
    bloque('.text-decoration-none', 'text-decoration: none !important;'),
    bloque('.text-body', 'color: var(--gb-body-color) !important;'),
    bloque('.text-body-secondary', 'color: var(--gb-secondary-color) !important;'),
    bloque('.text-body-tertiary', 'color: var(--gb-tertiary-color) !important;'),
    bloque('.text-muted', 'color: var(--gb-muted) !important;'),
    bloque('.text-white', 'color: #fff !important;'),
    bloque('.text-black-50', 'color: rgba(0,0,0,.5) !important;'),
    bloque('.text-white-50', 'color: rgba(255,255,255,.5) !important;'),
    bloque('.bg-body-tertiary', 'background-color: var(--gb-tertiary-bg) !important;'),
    bloque('.bg-body', 'background-color: var(--gb-body-bg) !important;'),
    bloque('.bg-transparent', 'background-color: transparent !important;'),
    bloque('.bg-white', 'background-color: #fff !important;'),
    bloque('.fw-light', 'font-weight: 300 !important;'),
    bloque('.fw-normal', 'font-weight: 400 !important;'),
    bloque('.fw-semibold', 'font-weight: 600 !important;'),
    bloque('.fw-bold', 'font-weight: 700 !important;'),
    bloque('.fst-italic', 'font-style: italic !important;'),
    bloque('.fst-normal', 'font-style: normal !important;'),
    bloque('.font-monospace', 'font-family: var(--gb-font-mono) !important;'),
    bloque('.lh-1', 'line-height: 1 !important;'),
    bloque('.lh-sm', 'line-height: 1.25 !important;'),
    bloque('.lh-base', 'line-height: 1.5 !important;'),
    bloque('.lh-lg', 'line-height: 2 !important;'),
    bloque('.text-decoration-underline', 'text-decoration: underline !important;'),
    bloque('.float-start', 'float: left !important;'),
    bloque('.float-end', 'float: right !important;'),
    bloque('.float-none', 'float: none !important;'),
    bloque('.clearfix::after', 'display: block; clear: both; content: "";'),
    bloque('.pe-none', 'pointer-events: none !important;'),
    bloque('.pe-auto', 'pointer-events: auto !important;'),
    bloque('.cursor-pointer', 'cursor: pointer !important;'),
  ].join('\n')
}

const partes = [
  ['base.css', leer('src/base.css')],
  ['layout.css', leer('src/layout.css')],
  ['grilla y contenedores (generado)', grilla() + '\n' + contenedores()],
  ['utilidades responsive (generado)', utilidadesResponsive()],
  ['espaciado (generado)', espaciado()],
  ['components.css', leer('src/components.css')],
  ['colores y variantes (generado)', colores()],
  ['tipografía y utilidades (generado)', tipografiaYUtilidades()],
  ['helpers.css', leer('src/helpers.css')],
]

const cabecera = '/* @greenborn/common-css · generado por scripts/build.mjs: no editar dist/ a mano. */\n'
const legible = cabecera + partes.map(([nombre, css]) => `/* ── ${nombre} ── */\n${css.trim()}\n`).join('\n')

mkdirSync(join(raiz, 'dist'), { recursive: true })
writeFileSync(join(raiz, 'dist/common-css.css'), legible)
// Objetivos de navegador (formato lightningcss: mayor<<16 | menor<<8). Chrome/Edge 90, Firefox 88, Safari 14.
const targets = { chrome: 90 << 16, edge: 90 << 16, firefox: 88 << 16, safari: 14 << 16 }
const { code } = transform({ filename: 'common-css.css', code: Buffer.from(legible), minify: true, targets })
writeFileSync(join(raiz, 'dist/common-css.min.css'), cabecera.trim() + '\n' + code.toString())
console.log('common-css: dist/common-css.css y dist/common-css.min.css generados')
