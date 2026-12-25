// Pruebas: clases usadas en SGI definidas, CSS válido en propiedades y peso dentro del presupuesto.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const css = readFileSync(join(raiz, 'dist/common-css.css'), 'utf8')
const min = readFileSync(join(raiz, 'dist/common-css.min.css'))

// Clases relevadas en sistema-gestion-interno (sin iconos bi-*).
const CLASES_SGI = `container container-fluid row row-cols-1 row-cols-md-2 row-cols-xl-3 col col-4 col-5 col-6 col-7 col-8 col-12
col-sm-3 col-sm-4 col-sm-5 col-sm-6 col-sm-7 col-sm-8 col-sm-9 col-md-2 col-md-3 col-md-4 col-md-5 col-md-6 col-md-7 col-md-8 col-md-9
col-lg-3 col-lg-4 col-lg-6 col-lg-8 col-xl-2 col-xl-6 col-xl-10 col-xxl-4 g-0 g-2 g-3 g-4 d-flex d-block d-none d-grid d-inline-block
d-inline-flex d-sm-inline d-sm-inline-block d-md-block d-md-flex d-md-inline d-md-inline-block d-md-none d-lg-block d-lg-flex d-lg-none
flex-column flex-wrap flex-nowrap flex-grow-1 flex-shrink-0 flex-lg-row order-lg-0 justify-content-between justify-content-center
justify-content-end align-items-center align-items-baseline align-items-end align-items-start align-items-stretch align-self-end
align-middle align-top align-bottom position-absolute position-relative fixed-top top-0 top-100 bottom-0 start-0 end-0 vr visually-hidden
m-0 m-1 mb-0 mb-1 mb-2 mb-3 mb-4 mt-1 mt-2 mt-3 mt-4 mt-auto me-1 me-2 me-3 me-auto ms-1 ms-2 ms-3 ms-4 ms-auto ms-md-3 ms-md-4
mx-1 mx-auto mx-n3 my-2 my-3 my-4 p-0 p-1 p-2 p-3 p-4 p-5 p-md-5 p-sm-5 pb-1 pb-4 pe-2 pt-2 pt-3 px-1 px-2 px-3 px-4 py-0 py-1 py-2
py-3 py-4 py-5 py-md-5 gap-1 gap-2 gap-3 gap-4 text-center text-start text-end text-muted text-danger text-success text-warning text-info
text-primary text-secondary text-dark text-white text-light text-body text-body-secondary text-danger-emphasis text-success-emphasis
text-secondary-emphasis text-light-emphasis text-break text-truncate text-nowrap text-uppercase text-decoration-none fw-bold fw-semibold
fw-normal fst-italic font-monospace fs-1 fs-3 fs-4 fs-5 fs-6 small display-1 display-3 display-4 display-5 h2 h3 h4 h5 h6 bg-primary
bg-secondary bg-success bg-danger bg-warning bg-info bg-light bg-dark bg-body-tertiary text-bg-primary text-bg-secondary text-bg-success
text-bg-danger text-bg-warning text-bg-info text-bg-light text-bg-danger-subtle text-bg-secondary-subtle text-bg-success-subtle border
border-0 border-top border-bottom border-end border-secondary border-secondary-subtle border-danger-subtle border-success-subtle rounded
rounded-3 rounded-pill rounded-circle rounded-bottom shadow shadow-sm w-100 w-auto h-100 opacity-75 overflow-auto overflow-hidden
overflow-x-hidden overflow-y-auto user-select-all img-fluid list-unstyled btn btn-sm btn-lg btn-primary btn-secondary btn-success
btn-danger btn-warning btn-info btn-dark btn-outline-primary btn-outline-secondary btn-outline-success btn-outline-danger btn-outline-info
btn-outline-light btn-group btn-group-sm btn-check form-label form-control form-control-sm form-control-color form-control-plaintext
form-select form-select-sm form-text form-check form-check-input form-check-label form-check-inline form-switch form-range input-group
input-group-sm input-group-text is-invalid invalid-feedback card card-body card-header card-title card-text alert alert-danger alert-info
alert-secondary alert-success alert-warning alert-dismissible badge spinner-border spinner-border-sm progress progress-bar table
table-bordered table-dark table-hover table-light table-responsive table-sm table-striped list-group list-group-flush list-group-item
list-group-item-action list-group-item-danger nav nav-item nav-link nav-tabs nav-pills navbar navbar-brand navbar-dark navbar-toggler
navbar-toggler-icon dropdown dropdown-toggle dropdown-menu dropdown-item dropdown-item-text dropdown-divider breadcrumb breadcrumb-item
collapse show active disabled`.split(/\s+/)

// Clases que en SGI pueden no existir como selector de clase pero se usan como etiqueta (small, h2…h6): se exige selector de clase o de etiqueta.
const ETIQUETAS = new Set(['small', 'h2', 'h3', 'h4', 'h5', 'h6'])

test('todas las clases usadas en SGI están definidas', () => {
  const faltan = CLASES_SGI.filter((c) => {
    const esClase = new RegExp(`\\.${c}(?![\\w-])`).test(css)
    const esEtiqueta = ETIQUETAS.has(c) && new RegExp(`(^|[\\s,{}>])${c}(?![\\w-])\\s*[,{]`, 'm').test(css)
    return !esClase && !esEtiqueta
  })
  assert.deepEqual(faltan, [], `Clases sin definir: ${faltan.join(', ')}`)
})

test('no hay propiedades inválidas (p. ej. m-top en vez de margin-top)', () => {
  const malas = css.match(/(^|[;{\s])(m|p)-(top|right|bottom|left|x|y)\s*:/g)
  assert.equal(malas, null)
})

test('el CSS minificado conserva las mismas clases que el legible', () => {
  const sel = (t) => new Set([...t.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]))
  const a = sel(css)
  const b = sel(min.toString('utf8'))
  const perdidas = [...a].filter((c) => !b.has(c))
  assert.deepEqual(perdidas, [])
})

test('presupuesto de peso: minificado <= 12 KB gzip', () => {
  const gz = gzipSync(min, { level: 9 }).length
  console.log(`common-css.min.css: ${min.length} bytes, ${gz} bytes gzip`)
  assert.ok(gz <= 12 * 1024, `gzip ${gz} bytes supera 12 KB`)
})

test('los helpers de posición van después de los componentes que declaran position', () => {
  for (const helper of ['fixed-top', 'fixed-bottom', 'sticky-top']) {
    for (const componente of ['navbar', 'card']) {
      assert.ok(css.indexOf(`\n.${helper} {`) > css.indexOf(`\n.${componente} {`), `.${helper} queda pisado por .${componente}`)
    }
  }
})
