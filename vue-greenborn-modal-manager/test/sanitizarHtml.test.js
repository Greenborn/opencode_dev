import { describe, expect, it } from 'vitest'
import { sanitizar_html } from '../src/utils/sanitizarHtml.js'

const dom = (html) => {
  const t = document.createElement('template')
  t.innerHTML = sanitizar_html(html)
  return t.content
}

describe('sanitizar_html', () => {
  it('conserva etiquetas y atributos de formato', () => {
    const d = dom(
      '<h2 class="t" id="x" title="y">a</h2><p><strong>b</strong><br><em>c</em></p>' +
        '<ul><li>d</li></ul><table><tbody><tr><td colspan="2" rowspan="3">e</td></tr></tbody></table>'
    )
    expect(d.querySelector('h2').className).toBe('t')
    expect(d.querySelector('h2').id).toBe('user-content-x')
    expect(d.querySelector('p strong')).toBeTruthy()
    expect(d.querySelector('td').getAttribute('colspan')).toBe('2')
    expect(d.querySelector('td').getAttribute('rowspan')).toBe('3')
  })

  it('conserva el CSS permitido', () => {
    const estilo =
      "color: #f00; background-color: rgba(0, 0, 0, 0.5); font-family: 'Arial', sans-serif; " +
      'margin-top: -4px; border: 1px solid red; width: calc(100% - 2px); display: inline-block'
    expect(dom(`<span style="${estilo}">x</span>`).firstChild.getAttribute('style')).toBe(estilo)
  })

  it('conserva enlaces e imágenes seguros', () => {
    const a = dom('<a href="https://ejemplo.com/a?b=1">x</a>').firstChild
    expect(a.getAttribute('href')).toBe('https://ejemplo.com/a?b=1')
    expect(a.getAttribute('rel')).toBe('noopener noreferrer')
    for (const href of ['mailto:a@b.com', 'tel:123', '/ruta', '#ancla']) {
      expect(dom(`<a href="${href}">x</a>`).firstChild.getAttribute('href')).toBe(href)
    }
    for (const src of ['https://ejemplo.com/a.png', 'data:image/png;base64,iVBORw0KGgo=']) {
      expect(dom(`<img src="${src}" alt="a">`).firstChild.getAttribute('src')).toBe(src)
    }
  })

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    '  javascript:alert(1)',
    'java\tscript:alert(1)',
    'java&#x09;script:alert(1)',
    '&#106;avascript:alert(1)',
    'javascript&colon;alert(1)',
    '&#1;javascript:alert(1)',
    'vbscript:msgbox(1)',
    'data:text/html,<script>alert(1)</script>',
    'data:text/html;base64,PHNjcmlwdD4=',
    '//malo.com',
    '/\\malo.com',
  ])('quita el href peligroso %s', (href) => {
    expect(dom(`<a href="${href}">x</a>`).firstChild.hasAttribute('href')).toBe(false)
  })

  it.each([
    'x',
    'javascript:alert(1)',
    'http://ejemplo.com/a.png',
    'data:text/html,a',
    'data:image/svg+xml;base64,PHN2Zz4=',
  ])('quita el src no permitido %s', (src) => {
    expect(dom(`<img src="${src}">`).firstChild.hasAttribute('src')).toBe(false)
  })

  it.each([
    '<script>alert(1)</script>',
    '<SCRIPT SRC=//malo.com/a.js></SCRIPT>',
    '<style>body{display:none}</style>',
    '<iframe src="https://malo.com" srcdoc="<script>alert(1)</script>"></iframe>',
    '<object data="x"></object><embed src="x">',
    '<svg><script>alert(1)</script><a xlink:href="javascript:alert(1)">a</a></svg>',
    '<svg/onload=alert(1)>',
    '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
    '<form><math><mtext></form><form><mglyph><style></math><img src onerror=alert(1)>',
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
    '<template><img src=x onerror=alert(1)></template>',
    '<link rel="stylesheet" href="x"><meta http-equiv="refresh" content="0"><base href="//malo.com">',
    '<form action="x"><input autofocus onfocus=alert(1)><button formaction="javascript:alert(1)">b</button></form>',
    '<img src=x onerror=alert(1)>',
    '<IMG SRC=x OnErRoR="alert(1)">',
    '<img/src=x/onerror=alert(1)>',
    '<img src=x\nonerror\n=\nalert(1)>',
    '<img src="x` `<script>alert(1)</script>"` `>',
    '<div onclick="alert(1)" data-x="1" name="body">a</div>',
    '<!-- <img src=x onerror=alert(1)> --><!--[if IE]><script>alert(1)</script><![endif]-->',
  ])('neutraliza %s', (html) => {
    const d = dom(html)
    expect(
      d.querySelector('script,style,iframe,object,embed,svg,math,template,noscript,link,meta,base,form,input,button')
    ).toBeNull()
    for (const el of d.querySelectorAll('*')) {
      for (const { name, value } of el.attributes) {
        expect(name).not.toMatch(/^(on|data-|srcdoc|formaction|xlink)/)
        if (name === 'href' || name === 'src') expect(value).not.toMatch(/script:|^data:|^x/i)
      }
    }
    expect(sanitizar_html(html)).not.toContain('<!--')
  })

  it.each([
    'background-color: url(https://malo.com/a)',
    'background: url(x)',
    'width: URL (x)',
    'width: expression(alert(1))',
    'color: u\\72l(x)',
    'color: red; /* x */ width: 1px',
    "@import 'x'",
    'behavior: url(x.htc)',
    '-moz-binding: url(x)',
    'color: var(--x)',
    'position: fixed',
    'z-index: 99999',
    'display: contents',
    'color: &#117;rl(x)',
  ])('quita el estilo peligroso %s', (estilo) => {
    expect(dom(`<div style="${estilo}">x</div>`).firstChild.hasAttribute('style')).toBe(false)
  })

  it('tolera valores vacíos', () => {
    expect(sanitizar_html(undefined)).toBe('')
    expect(sanitizar_html(null)).toBe('')
  })
})
