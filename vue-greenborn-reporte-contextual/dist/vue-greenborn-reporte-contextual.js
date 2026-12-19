import { reactive as R, ref as x, openBlock as f, createElementBlock as y, withModifiers as H, createElementVNode as n, createTextVNode as M, withDirectives as J, vModelText as ne, createBlock as Q, unref as g, Fragment as X, createCommentVNode as h, toDisplayString as w, renderList as Z, vModelCheckbox as re, shallowRef as ae, watch as F, onMounted as ee, onBeforeUnmount as ie, Teleport as le, normalizeStyle as G } from "vue";
import { useModal as S } from "@greenborn/vue-greenborn-modal-manager";
import { GbImageEditor as se } from "@greenborn/vue-greenborn-image-editor";
const ce = "/api/public/notas-desarrollo", ue = "/api/public/notas-desarrollo/api-key";
function te(e) {
  if (typeof e != "string" || e.trim() === "")
    throw new Error("apiBaseUrl es requerido");
  return e.trim().replace(/\/+$/, "");
}
async function de({ apiBaseUrl: e }) {
  var i;
  const o = te(e), l = await fetch(`${o}${ue}`, {
    method: "GET",
    headers: { Accept: "application/json" }
  }), u = await l.json();
  if (!l.ok || u.status !== !0 || !((i = u.data) != null && i.apiKey))
    throw new Error("No se pudo obtener la apikey del reporte");
  return u.data.apiKey;
}
async function pe({ apiBaseUrl: e, payload: o }) {
  const l = te(e);
  if (!o || typeof o != "object")
    throw new Error("payload es requerido");
  const u = await de({ apiBaseUrl: l }), i = await fetch(`${l}${ce}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", "X-Api-Key": u },
    body: JSON.stringify(o)
  }), s = await i.json();
  if (!i.ok && s.status !== !1)
    throw new Error(`HTTP ${i.status} al registrar el reporte`);
  return s;
}
const me = { class: "rc-captura" }, fe = ["src"], ve = { class: "rc-captura-acciones" }, ye = ["disabled"], ge = {
  key: 2,
  class: "rc-error",
  role: "alert"
}, be = { class: "rc-info" }, _e = { key: 0 }, we = { key: 1 }, he = { key: 2 }, Ee = { key: 3 }, ke = { class: "rc-atributos" }, Ce = { class: "rc-muted" }, Me = {
  key: 0,
  class: "rc-error",
  role: "alert"
}, xe = 1600, Ae = {
  __name: "ReporteFormModal",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(e) {
    var j;
    const o = e, { mostrar_alerta: l, ocultar_modal: u } = S(), i = o.parametros.info, s = o.parametros.estado, r = R({
      slug_proyecto: o.parametros.slugProyecto ?? "",
      localizacion_componente: i.localizacion,
      url: i.url,
      version: o.parametros.version ?? "",
      notas: "",
      captura_pantalla: ""
    }), E = x(!1), _ = x(""), k = x(!1);
    function L(c) {
      r.captura_pantalla = c;
    }
    async function T() {
      _.value = "", E.value = !0;
      const c = document.querySelector(".gmm-stack"), a = (c == null ? void 0 : c.style.visibility) ?? "";
      c && (c.style.visibility = "hidden");
      let d = null;
      try {
        d = await navigator.mediaDevices.getDisplayMedia({ video: !0 });
        const p = document.createElement("video");
        p.srcObject = d, await p.play(), await new Promise((t) => {
          if (p.readyState >= 2) return t();
          p.onloadeddata = () => t();
        });
        const b = document.createElement("canvas");
        b.width = p.videoWidth, b.height = p.videoHeight, b.getContext("2d").drawImage(p, 0, 0), r.captura_pantalla = b.toDataURL("image/webp", 0.85);
      } catch (p) {
        (p == null ? void 0 : p.name) !== "NotAllowedError" && (console.log("[reporte-contextual] Error al tomar la captura:", p), _.value = "No se pudo tomar la captura de pantalla.");
      } finally {
        d == null || d.getTracks().forEach((p) => p.stop()), c && (c.style.visibility = a), E.value = !1;
      }
    }
    const O = typeof navigator < "u" && typeof ((j = navigator.mediaDevices) == null ? void 0 : j.getDisplayMedia) == "function", $ = x(null);
    function I() {
      var c;
      _.value = "", (c = $.value) == null || c.click();
    }
    async function D(c) {
      var p;
      const a = c.target, d = (p = a.files) == null ? void 0 : p[0];
      if (a.value = "", !!d) {
        if (!d.type.startsWith("image/")) {
          _.value = "El archivo seleccionado no es una imagen.";
          return;
        }
        _.value = "";
        try {
          r.captura_pantalla = await P(d);
        } catch (b) {
          console.log("[reporte-contextual] Error al leer la imagen:", b), _.value = "No se pudo leer la imagen. Pruebe con otro formato (jpg o png).";
        }
      }
    }
    async function P(c) {
      const a = URL.createObjectURL(c);
      try {
        const d = new Image();
        d.src = a, await d.decode();
        const p = Math.min(1, xe / Math.max(d.naturalWidth, d.naturalHeight)), b = document.createElement("canvas");
        return b.width = Math.round(d.naturalWidth * p), b.height = Math.round(d.naturalHeight * p), b.getContext("2d").drawImage(d, 0, 0, b.width, b.height), b.toDataURL("image/webp", 0.85);
      } finally {
        URL.revokeObjectURL(a);
      }
    }
    async function N() {
      s.error = "", s.enviando = !0;
      try {
        const c = await pe({
          apiBaseUrl: o.parametros.apiBaseUrl,
          payload: {
            tipo_proyecto: "PROYECTO",
            slug_proyecto: r.slug_proyecto.trim(),
            captura_pantalla: r.captura_pantalla || null,
            localizacion_componente: r.localizacion_componente,
            url: r.url,
            version: r.version,
            notas: r.notas,
            navegador: i.navegador,
            ancho_viewport: i.ancho_viewport,
            alto_viewport: i.alto_viewport,
            es_movil: i.es_movil,
            id_elemento: i.id_elemento,
            clases_elemento: i.clases_elemento,
            atributos_data: i.atributos_data
          }
        });
        if (!c.status) {
          s.error = c.error;
          return;
        }
        u(o.parametros._modal_cod), l("Reporte registrado. ¡Gracias!");
      } catch (c) {
        console.log("[reporte-contextual] Error al enviar el reporte:", c), s.error = "No se pudo enviar el reporte. Intente nuevamente.";
      } finally {
        s.enviando = !1;
      }
    }
    return (c, a) => (f(), y("form", {
      id: "rc-form",
      class: "rc-form",
      onSubmit: H(N, ["prevent"])
    }, [
      a[13] || (a[13] = n("label", {
        class: "rc-label",
        for: "rc-notas"
      }, [
        M("Notas "),
        n("span", { class: "rc-req" }, "*")
      ], -1)),
      J(n("textarea", {
        id: "rc-notas",
        "onUpdate:modelValue": a[0] || (a[0] = (d) => r.notas = d),
        class: "rc-input",
        rows: "5",
        maxlength: "5000",
        required: ""
      }, null, 512), [
        [ne, r.notas]
      ]),
      a[14] || (a[14] = n("label", { class: "rc-label" }, [
        M("Captura de pantalla "),
        n("span", { class: "rc-muted" }, "(opcional)")
      ], -1)),
      n("div", me, [
        k.value ? (f(), Q(g(se), {
          key: 0,
          src: r.captura_pantalla,
          onGuardar: L,
          onCancelar: a[1] || (a[1] = (d) => k.value = !1)
        }, null, 8, ["src"])) : (f(), y(X, { key: 1 }, [
          r.captura_pantalla ? (f(), y("img", {
            key: 0,
            src: r.captura_pantalla,
            class: "rc-captura-preview",
            alt: "Captura de pantalla"
          }, null, 8, fe)) : h("", !0),
          n("div", ve, [
            g(O) ? (f(), y("button", {
              key: 0,
              type: "button",
              class: "rc-btn rc-btn-secundario",
              disabled: E.value,
              onClick: T
            }, w(E.value ? "Capturando…" : r.captura_pantalla ? "Tomar otra captura" : "Tomar captura"), 9, ye)) : (f(), y("button", {
              key: 1,
              type: "button",
              class: "rc-btn rc-btn-secundario",
              onClick: I
            }, w(r.captura_pantalla ? "Subir otra imagen" : "Subir imagen"), 1)),
            n("input", {
              ref_key: "selectorImagen",
              ref: $,
              type: "file",
              accept: "image/*",
              style: { display: "none" },
              onChange: D
            }, null, 544),
            r.captura_pantalla ? (f(), y("button", {
              key: 2,
              type: "button",
              class: "rc-btn rc-btn-secundario",
              onClick: a[2] || (a[2] = (d) => k.value = !0)
            }, " Editar captura ")) : h("", !0),
            r.captura_pantalla ? (f(), y("button", {
              key: 3,
              type: "button",
              class: "rc-btn rc-btn-secundario",
              onClick: a[3] || (a[3] = (d) => r.captura_pantalla = "")
            }, " Quitar ")) : h("", !0)
          ])
        ], 64)),
        _.value ? (f(), y("div", ge, w(_.value), 1)) : h("", !0)
      ]),
      n("div", be, [
        a[12] || (a[12] = n("div", { class: "rc-info-titulo" }, [
          n("strong", null, "Detalles del elemento")
        ], -1)),
        n("div", null, [
          a[4] || (a[4] = n("strong", null, "Elemento:", -1)),
          a[5] || (a[5] = M()),
          n("code", null, w(g(i).tag), 1)
        ]),
        g(i).texto ? (f(), y("div", _e, [
          a[6] || (a[6] = n("strong", null, "Texto:", -1)),
          M(" " + w(g(i).texto), 1)
        ])) : h("", !0),
        g(i).id_elemento ? (f(), y("div", we, [
          a[7] || (a[7] = n("strong", null, "ID:", -1)),
          a[8] || (a[8] = M()),
          n("code", null, w(g(i).id_elemento), 1)
        ])) : h("", !0),
        g(i).clases_elemento ? (f(), y("div", he, [
          a[9] || (a[9] = n("strong", null, "Clase:", -1)),
          a[10] || (a[10] = M()),
          n("code", null, w(g(i).clases_elemento), 1)
        ])) : h("", !0),
        Object.keys(g(i).atributos_data || {}).length ? (f(), y("div", Ee, [
          a[11] || (a[11] = n("strong", null, "Atributos data:", -1)),
          n("ul", ke, [
            (f(!0), y(X, null, Z(g(i).atributos_data, (d, p) => (f(), y("li", { key: p }, [
              n("code", null, w(p) + '="' + w(d) + '"', 1)
            ]))), 128))
          ])
        ])) : h("", !0),
        n("div", Ce, [
          n("code", null, w(g(i).selector), 1)
        ])
      ]),
      g(s).error ? (f(), y("div", Me, w(g(s).error), 1)) : h("", !0)
    ], 32));
  }
}, Le = { class: "rc-footer" }, $e = ["disabled"], Ne = {
  __name: "ReporteFormFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(e) {
    const o = e, { ocultar_modal: l } = S();
    function u() {
      l(o.parametros._modal_cod);
    }
    return (i, s) => (f(), y("div", Le, [
      n("button", {
        type: "button",
        class: "gmm-btn gmm-btn-secondary",
        onClick: u
      }, "Cancelar"),
      n("button", {
        type: "submit",
        form: "rc-form",
        class: "gmm-btn gmm-btn-success",
        disabled: e.parametros.estado.enviando
      }, w(e.parametros.estado.enviando ? "Enviando…" : "Enviar reporte"), 9, $e)
    ]));
  }
}, K = "rc-movil-ocultar-intro", A = R({
  // Contador: cada pedido incrementa el valor para disparar el watch del contenedor.
  intro: 0,
  // true mientras el usuario está eligiendo un elemento sobre la pantalla.
  seleccionando: !1
});
function Re() {
  try {
    return localStorage.getItem(K) === "1";
  } catch {
    return !1;
  }
}
function Se(e) {
  try {
    e ? localStorage.setItem(K, "1") : localStorage.removeItem(K);
  } catch {
  }
}
function Te() {
  Re() ? A.seleccionando = !0 : A.intro += 1;
}
function V() {
  A.seleccionando = !0;
}
function q() {
  A.seleccionando = !1;
}
const Oe = { class: "rc-intro" }, Ie = { class: "rc-check" }, De = {
  __name: "ReporteMovilIntroModal",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(e) {
    const o = e, { ocultar_modal: l } = S(), u = x(!1);
    return o.parametros._modalState.aceptar = () => {
      var i, s;
      Se(u.value), l(o.parametros._modal_cod), (s = (i = o.parametros).alAceptar) == null || s.call(i);
    }, (i, s) => (f(), y("div", Oe, [
      s[2] || (s[2] = n("p", null, "Así se reporta un elemento desde el móvil:", -1)),
      s[3] || (s[3] = n("ol", null, [
        n("li", null, "Se resaltan los elementos de la pantalla (cajas, campos y botones)."),
        n("li", null, "Toque el elemento que quiere reportar."),
        n("li", null, "Confirme la selección y escriba la nota de desarrollo.")
      ], -1)),
      n("label", Ie, [
        J(n("input", {
          type: "checkbox",
          "onUpdate:modelValue": s[0] || (s[0] = (r) => u.value = r)
        }, null, 512), [
          [re, u.value]
        ]),
        s[1] || (s[1] = M(" No mostrar más ", -1))
      ])
    ]));
  }
}, Pe = { class: "rc-footer" }, je = {
  __name: "ReporteMovilIntroFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(e) {
    const o = e, { ocultar_modal: l } = S();
    function u() {
      var s, r;
      (r = (s = o.parametros._modalState).aceptar) == null || r.call(s);
    }
    function i() {
      l(o.parametros._modal_cod);
    }
    return (s, r) => (f(), y("div", Pe, [
      n("button", {
        type: "button",
        class: "gmm-btn gmm-btn-secondary",
        onClick: i
      }, "Cancelar"),
      n("button", {
        type: "button",
        class: "gmm-btn gmm-btn-success",
        onClick: u
      }, "Entendido")
    ]));
  }
}, Ue = 6, Y = 120, B = 255, qe = 500, Be = 30, ze = 300;
function He(e) {
  const o = {};
  let l = 0;
  for (const u of Array.from(e.attributes || []))
    if (u.name.startsWith("data-")) {
      if (l >= Be) break;
      o[u.name] = u.value.slice(0, ze), l += 1;
    }
  return o;
}
function Xe(e) {
  const o = e.tagName.toLowerCase(), l = e.id ? `#${e.id}` : "", u = typeof e.className == "string" ? e.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((r) => `.${r}`).join("") : "";
  let i = "";
  const s = e.parentElement;
  if (s && !e.id) {
    const r = Array.from(s.children).filter((E) => E.tagName === e.tagName);
    r.length > 1 && (i = `:nth-of-type(${r.indexOf(e) + 1})`);
  }
  return `${o}${l}${u}${i}`;
}
function Ke(e) {
  const o = [];
  let l = e;
  for (; l && l.nodeType === Node.ELEMENT_NODE && o.length < Ue; ) {
    if (l === document.body) {
      o.unshift("body");
      break;
    }
    o.unshift(Xe(l)), l = l.parentElement;
  }
  return o.join(" > ");
}
function We(e) {
  const l = (e.innerText ?? e.textContent ?? "").replace(/\s+/g, " ").trim();
  return l.length > Y ? `${l.slice(0, Y)}…` : l;
}
function oe() {
  const e = navigator.userAgent || "", o = /Mobi|Android|iPhone|iPad|iPod|Windows Phone|IEMobile|Opera Mini/i.test(e), l = typeof window.matchMedia == "function" && window.matchMedia("(pointer: coarse)").matches;
  return o || l;
}
function z(e) {
  const o = e.closest("[data-reporte]"), l = Ke(e);
  return {
    localizacion: (o ? o.getAttribute("data-reporte") : l).slice(0, B),
    selector: l.slice(0, B),
    tag: e.tagName.toLowerCase(),
    texto: We(e),
    id_elemento: e.id ? e.id.slice(0, B) : null,
    clases_elemento: typeof e.className == "string" ? e.className.trim().replace(/\s+/g, " ").slice(0, qe) : "",
    atributos_data: He(e),
    url: window.location.href,
    navegador: navigator.userAgent || "",
    ancho_viewport: window.innerWidth,
    alto_viewport: window.innerHeight,
    es_movil: oe()
  };
}
const Fe = { class: "rc-caja-etiqueta" }, Ge = { class: "rc-overlay-barra" }, Ve = 200, Ye = 40, U = 8, Je = 400, tt = {
  __name: "ReporteContextual",
  props: {
    apiBaseUrl: { type: String, required: !0 },
    // Versión que se precompleta en el reporte (opcional).
    version: { type: String, default: null },
    // Slug del proyecto que se precompleta en el reporte (opcional).
    slugProyecto: { type: String, default: null }
  },
  setup(e) {
    const o = e, { mostrar_modal: l, mostrar_confirm: u } = S(), i = [
      "input",
      "select",
      "textarea",
      "button",
      "a[href]",
      "label",
      "img",
      "video",
      "canvas",
      "table",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      '[role="button"]',
      '[role="tab"]',
      '[role="checkbox"]',
      '[role="switch"]',
      '[role="link"]',
      '[role="menuitem"]',
      '[contenteditable="true"]',
      "[data-reporte]"
    ].join(", "), s = x(null), r = R({ visible: !1, x: 0, y: 0, info: null }), E = ae([]);
    let _ = !1;
    function k() {
      r.visible = !1, r.info = null;
    }
    function L(t) {
      return s.value !== null && s.value.contains(t);
    }
    function T(t) {
      t.altKey && (L(t.target) || t.target instanceof Element && (t.preventDefault(), r.info = z(t.target), r.x = Math.max(U, Math.min(t.clientX, window.innerWidth - Ve - U)), r.y = Math.max(U, Math.min(t.clientY, window.innerHeight - Ye - U)), r.visible = !0));
    }
    function O(t) {
      r.visible && (L(t.target) || k());
    }
    function $(t) {
      _ && t.target instanceof Element && (L(t.target) || (t.preventDefault(), t.stopPropagation(), t.stopImmediatePropagation(), _ = !1, N(z(t.target))));
    }
    function I(t) {
      t.key === "Escape" && (k(), q()), t.key.toLowerCase() === "d" && (_ = !0);
    }
    function D(t) {
      t.key.toLowerCase() === "d" && (_ = !1);
    }
    function P() {
      _ = !1;
    }
    function N(t) {
      if (t === null) {
        console.log("[reporte-contextual] Se intentó reportar sin información del elemento");
        return;
      }
      l(
        { body: Ae, footer: Ne },
        "Reportar elemento",
        {
          info: t,
          apiBaseUrl: o.apiBaseUrl,
          version: o.version,
          slugProyecto: o.slugProyecto,
          estado: R({ enviando: !1, error: "" })
        },
        { size: "lg" }
      );
    }
    function j() {
      const t = r.info;
      k(), N(t);
    }
    function c() {
      const t = [];
      for (const v of document.querySelectorAll(i)) {
        if (v.closest(".rc-overlay, .rc-menu")) continue;
        const m = v.getBoundingClientRect();
        if (!(m.width < 8 || m.height < 8) && !(m.bottom < 0 || m.right < 0 || m.top > window.innerHeight || m.left > window.innerWidth) && getComputedStyle(v).visibility !== "hidden" && (t.push({
          el: v,
          tag: v.tagName.toLowerCase(),
          top: m.top,
          left: m.left,
          width: m.width,
          height: m.height
        }), t.length >= Je))
          break;
      }
      E.value = t;
    }
    function a(t, v) {
      let m = null;
      for (const C of E.value) {
        if (t < C.left || t > C.left + C.width || v < C.top || v > C.top + C.height) continue;
        const W = C.width * C.height;
        (!m || W <= m.area) && (m = { el: C.el, area: W });
      }
      return m ? m.el : null;
    }
    function d(t) {
      const v = a(t.clientX, t.clientY);
      v && (q(), p(v));
    }
    function p(t) {
      const v = z(t), m = v.texto ? `${v.tag}: ${v.texto}` : v.tag;
      u({
        title: "Confirmar elemento",
        text: `¿Confirma la selección de este elemento? (${m})`,
        texto_plano: !0,
        severity_confirmar: "success",
        confirmar_accion: () => N(v),
        // Si cancela, vuelve a resaltar los elementos para elegir otro.
        no_confirma_accion: () => V()
      });
    }
    function b() {
      l(
        { body: De, footer: je },
        "Reportar desde el móvil",
        {
          _modalState: R({}),
          alAceptar: () => V()
        }
      );
    }
    return F(() => A.intro, b), F(
      () => A.seleccionando,
      (t) => {
        t ? (c(), window.addEventListener("scroll", c, { passive: !0 }), window.addEventListener("resize", c)) : (E.value = [], window.removeEventListener("scroll", c), window.removeEventListener("resize", c));
      }
    ), ee(() => {
      document.addEventListener("contextmenu", T, !0), document.addEventListener("mousedown", O, !0), document.addEventListener("click", $, !0), document.addEventListener("keydown", I), document.addEventListener("keyup", D), window.addEventListener("blur", P), window.addEventListener("scroll", k, !0), window.addEventListener("resize", k);
    }), ie(() => {
      document.removeEventListener("contextmenu", T, !0), document.removeEventListener("mousedown", O, !0), document.removeEventListener("click", $, !0), document.removeEventListener("keydown", I), document.removeEventListener("keyup", D), window.removeEventListener("blur", P), window.removeEventListener("scroll", k, !0), window.removeEventListener("resize", k), window.removeEventListener("scroll", c), window.removeEventListener("resize", c);
    }), (t, v) => (f(), Q(le, { to: "body" }, [
      r.visible ? (f(), y("div", {
        key: 0,
        ref_key: "menuRef",
        ref: s,
        class: "rc-menu",
        role: "menu",
        style: G({ top: `${r.y}px`, left: `${r.x}px` }),
        onContextmenu: v[0] || (v[0] = H(() => {
        }, ["prevent"]))
      }, [
        n("button", {
          type: "button",
          class: "rc-menu-item",
          role: "menuitem",
          onClick: j
        }, " Reportar este elemento ")
      ], 36)) : h("", !0),
      g(A).seleccionando ? (f(), y("div", {
        key: 1,
        class: "rc-overlay",
        onClick: d
      }, [
        (f(!0), y(X, null, Z(E.value, (m, C) => (f(), y("div", {
          key: C,
          class: "rc-caja",
          style: G({ top: `${m.top}px`, left: `${m.left}px`, width: `${m.width}px`, height: `${m.height}px` })
        }, [
          n("span", Fe, w(m.tag), 1)
        ], 4))), 128)),
        n("div", Ge, [
          v[2] || (v[2] = n("span", null, "Toque el elemento que quiere reportar", -1)),
          n("button", {
            type: "button",
            class: "rc-btn rc-btn-secundario",
            onClick: v[1] || (v[1] = H((m) => g(q)(), ["stop"]))
          }, " Cancelar ")
        ])
      ])) : h("", !0)
    ]));
  }
}, ot = {
  __name: "BotonReporteMovil",
  setup(e) {
    const o = x(!1);
    return ee(() => {
      o.value = oe();
    }), (l, u) => o.value ? (f(), y("button", {
      key: 0,
      type: "button",
      class: "rc-boton-movil",
      title: "Reportar elemento",
      "aria-label": "Reportar elemento",
      onClick: u[0] || (u[0] = (i) => g(Te)())
    }, [...u[1] || (u[1] = [
      n("svg", {
        viewBox: "0 0 16 16",
        width: "18",
        height: "18",
        "aria-hidden": "true",
        focusable: "false"
      }, [
        n("ellipse", {
          cx: "8",
          cy: "9.5",
          rx: "4",
          ry: "4.8",
          fill: "currentColor"
        }),
        n("circle", {
          cx: "8",
          cy: "3",
          r: "2",
          fill: "currentColor"
        }),
        n("path", {
          d: "M4 6 L1.5 4.5 M4 9 H1 M4 12 L1.5 13.5 M12 6 L14.5 4.5 M12 9 H15 M12 12 L14.5 13.5",
          stroke: "currentColor",
          "stroke-width": "1.3",
          "stroke-linecap": "round",
          fill: "none"
        })
      ], -1)
    ])])) : h("", !0);
  }
};
export {
  ot as BotonReporteMovil,
  tt as ReporteContextual,
  Ae as ReporteFormModal,
  Ke as construirSelector,
  tt as default,
  pe as enviarReporte,
  oe as esDispositivoMovil,
  We as extraerTexto,
  Te as iniciarReporteMovil,
  z as obtenerInfoElemento
};
//# sourceMappingURL=vue-greenborn-reporte-contextual.js.map
