import { reactive as M, ref as C, openBlock as d, createElementBlock as p, withModifiers as D, createElementVNode as s, createTextVNode as E, withDirectives as U, vModelText as B, createBlock as R, unref as f, Fragment as O, createCommentVNode as _, toDisplayString as v, renderList as I, onMounted as j, onBeforeUnmount as z, Teleport as K, normalizeStyle as X } from "vue";
import { useModal as T } from "@greenborn/vue-greenborn-modal-manager";
import { GbImageEditor as q } from "@greenborn/vue-greenborn-image-editor";
const H = "/api/public/notas-desarrollo", F = "/api/public/notas-desarrollo/api-key";
function S(t) {
  if (typeof t != "string" || t.trim() === "")
    throw new Error("apiBaseUrl es requerido");
  return t.trim().replace(/\/+$/, "");
}
async function G({ apiBaseUrl: t }) {
  var o;
  const n = S(t), a = await fetch(`${n}${F}`, {
    method: "GET",
    headers: { Accept: "application/json" }
  }), l = await a.json();
  if (!a.ok || l.status !== !0 || !((o = l.data) != null && o.apiKey))
    throw new Error("No se pudo obtener la apikey del reporte");
  return l.data.apiKey;
}
async function V({ apiBaseUrl: t, payload: n }) {
  const a = S(t);
  if (!n || typeof n != "object")
    throw new Error("payload es requerido");
  const l = await G({ apiBaseUrl: a }), o = await fetch(`${a}${H}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", "X-Api-Key": l },
    body: JSON.stringify(n)
  }), c = await o.json();
  if (!o.ok && c.status !== !1)
    throw new Error(`HTTP ${o.status} al registrar el reporte`);
  return c;
}
const W = { class: "rc-captura" }, Y = ["src"], J = { class: "rc-captura-acciones" }, Q = ["disabled"], Z = {
  key: 2,
  class: "rc-error",
  role: "alert"
}, ee = { class: "rc-info" }, te = { key: 0 }, oe = { key: 1 }, re = { key: 2 }, ne = { key: 3 }, ae = { class: "rc-atributos" }, ie = { class: "rc-muted" }, se = {
  key: 0,
  class: "rc-error",
  role: "alert"
}, le = {
  __name: "ReporteFormModal",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(t) {
    const n = t, { mostrar_alerta: a, ocultar_modal: l } = T(), o = n.parametros.info, c = n.parametros.estado, i = M({
      slug_proyecto: n.parametros.slugProyecto ?? "",
      localizacion_componente: o.localizacion,
      url: o.url,
      version: n.parametros.version ?? "",
      notas: "",
      captura_pantalla: ""
    }), y = C(!1), b = C(""), g = C(!1);
    function k(u) {
      i.captura_pantalla = u, g.value = !1;
    }
    async function A() {
      b.value = "", y.value = !0;
      const u = document.querySelector(".gmm-stack"), r = (u == null ? void 0 : u.style.visibility) ?? "";
      u && (u.style.visibility = "hidden");
      let m = null;
      try {
        m = await navigator.mediaDevices.getDisplayMedia({ video: !0 });
        const e = document.createElement("video");
        e.srcObject = m, await e.play(), await new Promise((N) => {
          if (e.readyState >= 2) return N();
          e.onloadeddata = () => N();
        });
        const w = document.createElement("canvas");
        w.width = e.videoWidth, w.height = e.videoHeight, w.getContext("2d").drawImage(e, 0, 0), i.captura_pantalla = w.toDataURL("image/webp", 0.85);
      } catch (e) {
        (e == null ? void 0 : e.name) !== "NotAllowedError" && (console.log("[reporte-contextual] Error al tomar la captura:", e), b.value = "No se pudo tomar la captura de pantalla.");
      } finally {
        m == null || m.getTracks().forEach((e) => e.stop()), u && (u.style.visibility = r), y.value = !1;
      }
    }
    async function h() {
      c.error = "", c.enviando = !0;
      try {
        const u = await V({
          apiBaseUrl: n.parametros.apiBaseUrl,
          payload: {
            tipo_proyecto: "PROYECTO",
            slug_proyecto: i.slug_proyecto.trim(),
            captura_pantalla: i.captura_pantalla || null,
            localizacion_componente: i.localizacion_componente,
            url: i.url,
            version: i.version,
            notas: i.notas,
            navegador: o.navegador,
            ancho_viewport: o.ancho_viewport,
            alto_viewport: o.alto_viewport,
            es_movil: o.es_movil,
            id_elemento: o.id_elemento,
            clases_elemento: o.clases_elemento,
            atributos_data: o.atributos_data
          }
        });
        if (!u.status) {
          c.error = u.error;
          return;
        }
        l(n.parametros._modal_cod), a("Reporte registrado. ¡Gracias!");
      } catch (u) {
        console.log("[reporte-contextual] Error al enviar el reporte:", u), c.error = "No se pudo enviar el reporte. Intente nuevamente.";
      } finally {
        c.enviando = !1;
      }
    }
    return (u, r) => (d(), p("form", {
      id: "rc-form",
      class: "rc-form",
      onSubmit: D(h, ["prevent"])
    }, [
      r[13] || (r[13] = s("label", {
        class: "rc-label",
        for: "rc-notas"
      }, [
        E("Notas "),
        s("span", { class: "rc-req" }, "*")
      ], -1)),
      U(s("textarea", {
        id: "rc-notas",
        "onUpdate:modelValue": r[0] || (r[0] = (m) => i.notas = m),
        class: "rc-input",
        rows: "5",
        maxlength: "5000",
        required: ""
      }, null, 512), [
        [B, i.notas]
      ]),
      r[14] || (r[14] = s("label", { class: "rc-label" }, [
        E("Captura de pantalla "),
        s("span", { class: "rc-muted" }, "(opcional)")
      ], -1)),
      s("div", W, [
        g.value ? (d(), R(f(q), {
          key: 0,
          src: i.captura_pantalla,
          onGuardar: k,
          onCancelar: r[1] || (r[1] = (m) => g.value = !1)
        }, null, 8, ["src"])) : (d(), p(O, { key: 1 }, [
          i.captura_pantalla ? (d(), p("img", {
            key: 0,
            src: i.captura_pantalla,
            class: "rc-captura-preview",
            alt: "Captura de pantalla"
          }, null, 8, Y)) : _("", !0),
          s("div", J, [
            s("button", {
              type: "button",
              class: "rc-btn rc-btn-secundario",
              disabled: y.value,
              onClick: A
            }, v(y.value ? "Capturando…" : i.captura_pantalla ? "Tomar otra captura" : "Tomar captura"), 9, Q),
            i.captura_pantalla ? (d(), p("button", {
              key: 0,
              type: "button",
              class: "rc-btn rc-btn-secundario",
              onClick: r[2] || (r[2] = (m) => g.value = !0)
            }, " Editar captura ")) : _("", !0),
            i.captura_pantalla ? (d(), p("button", {
              key: 1,
              type: "button",
              class: "rc-btn rc-btn-secundario",
              onClick: r[3] || (r[3] = (m) => i.captura_pantalla = "")
            }, " Quitar ")) : _("", !0)
          ])
        ], 64)),
        b.value ? (d(), p("div", Z, v(b.value), 1)) : _("", !0)
      ]),
      s("div", ee, [
        r[12] || (r[12] = s("div", { class: "rc-info-titulo" }, [
          s("strong", null, "Detalles del elemento")
        ], -1)),
        s("div", null, [
          r[4] || (r[4] = s("strong", null, "Elemento:", -1)),
          r[5] || (r[5] = E()),
          s("code", null, v(f(o).tag), 1)
        ]),
        f(o).texto ? (d(), p("div", te, [
          r[6] || (r[6] = s("strong", null, "Texto:", -1)),
          E(" " + v(f(o).texto), 1)
        ])) : _("", !0),
        f(o).id_elemento ? (d(), p("div", oe, [
          r[7] || (r[7] = s("strong", null, "ID:", -1)),
          r[8] || (r[8] = E()),
          s("code", null, v(f(o).id_elemento), 1)
        ])) : _("", !0),
        f(o).clases_elemento ? (d(), p("div", re, [
          r[9] || (r[9] = s("strong", null, "Clase:", -1)),
          r[10] || (r[10] = E()),
          s("code", null, v(f(o).clases_elemento), 1)
        ])) : _("", !0),
        Object.keys(f(o).atributos_data || {}).length ? (d(), p("div", ne, [
          r[11] || (r[11] = s("strong", null, "Atributos data:", -1)),
          s("ul", ae, [
            (d(!0), p(O, null, I(f(o).atributos_data, (m, e) => (d(), p("li", { key: e }, [
              s("code", null, v(e) + '="' + v(m) + '"', 1)
            ]))), 128))
          ])
        ])) : _("", !0),
        s("div", ie, [
          s("code", null, v(f(o).selector), 1)
        ])
      ]),
      f(c).error ? (d(), p("div", se, v(f(c).error), 1)) : _("", !0)
    ], 32));
  }
}, ce = { class: "rc-footer" }, ue = ["disabled"], de = {
  __name: "ReporteFormFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(t) {
    const n = t, { ocultar_modal: a } = T();
    function l() {
      a(n.parametros._modal_cod);
    }
    return (o, c) => (d(), p("div", ce, [
      s("button", {
        type: "button",
        class: "gmm-btn gmm-btn-secondary",
        onClick: l
      }, "Cancelar"),
      s("button", {
        type: "submit",
        form: "rc-form",
        class: "gmm-btn gmm-btn-success",
        disabled: t.parametros.estado.enviando
      }, v(t.parametros.estado.enviando ? "Enviando…" : "Enviar reporte"), 9, ue)
    ]));
  }
}, pe = 6, P = 120, L = 255, me = 500, fe = 30, ve = 300;
function ye(t) {
  const n = {};
  let a = 0;
  for (const l of Array.from(t.attributes || []))
    if (l.name.startsWith("data-")) {
      if (a >= fe) break;
      n[l.name] = l.value.slice(0, ve), a += 1;
    }
  return n;
}
function _e(t) {
  const n = t.tagName.toLowerCase(), a = t.id ? `#${t.id}` : "", l = typeof t.className == "string" ? t.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((i) => `.${i}`).join("") : "";
  let o = "";
  const c = t.parentElement;
  if (c && !t.id) {
    const i = Array.from(c.children).filter((y) => y.tagName === t.tagName);
    i.length > 1 && (o = `:nth-of-type(${i.indexOf(t) + 1})`);
  }
  return `${n}${a}${l}${o}`;
}
function be(t) {
  const n = [];
  let a = t;
  for (; a && a.nodeType === Node.ELEMENT_NODE && n.length < pe; ) {
    if (a === document.body) {
      n.unshift("body");
      break;
    }
    n.unshift(_e(a)), a = a.parentElement;
  }
  return n.join(" > ");
}
function ge(t) {
  const a = (t.innerText ?? t.textContent ?? "").replace(/\s+/g, " ").trim();
  return a.length > P ? `${a.slice(0, P)}…` : a;
}
function we() {
  const t = navigator.userAgent || "", n = /Mobi|Android|iPhone|iPad|iPod|Windows Phone|IEMobile|Opera Mini/i.test(t), a = typeof window.matchMedia == "function" && window.matchMedia("(pointer: coarse)").matches;
  return n || a;
}
function $(t) {
  const n = t.closest("[data-reporte]"), a = be(t);
  return {
    localizacion: (n ? n.getAttribute("data-reporte") : a).slice(0, L),
    selector: a.slice(0, L),
    tag: t.tagName.toLowerCase(),
    texto: ge(t),
    id_elemento: t.id ? t.id.slice(0, L) : null,
    clases_elemento: typeof t.className == "string" ? t.className.trim().replace(/\s+/g, " ").slice(0, me) : "",
    atributos_data: ye(t),
    url: window.location.href,
    navegador: navigator.userAgent || "",
    ancho_viewport: window.innerWidth,
    alto_viewport: window.innerHeight,
    es_movil: we()
  };
}
const Ee = 200, ke = 40, x = 8, Ce = {
  __name: "ReporteContextual",
  props: {
    apiBaseUrl: { type: String, required: !0 },
    // Versión que se precompleta en el reporte (opcional).
    version: { type: String, default: null },
    // Slug del proyecto que se precompleta en el reporte (opcional).
    slugProyecto: { type: String, default: null }
  },
  setup(t) {
    const n = t, { mostrar_modal: a } = T(), l = C(null), o = M({ visible: !1, x: 0, y: 0, info: null });
    let c = !1;
    function i() {
      o.visible = !1, o.info = null;
    }
    function y(e) {
      return l.value !== null && l.value.contains(e);
    }
    function b(e) {
      e.altKey && (y(e.target) || e.target instanceof Element && (e.preventDefault(), o.info = $(e.target), o.x = Math.max(x, Math.min(e.clientX, window.innerWidth - Ee - x)), o.y = Math.max(x, Math.min(e.clientY, window.innerHeight - ke - x)), o.visible = !0));
    }
    function g(e) {
      o.visible && (y(e.target) || i());
    }
    function k(e) {
      c && e.target instanceof Element && (y(e.target) || (e.preventDefault(), e.stopPropagation(), e.stopImmediatePropagation(), c = !1, r($(e.target))));
    }
    function A(e) {
      e.key === "Escape" && i(), e.key.toLowerCase() === "d" && (c = !0);
    }
    function h(e) {
      e.key.toLowerCase() === "d" && (c = !1);
    }
    function u() {
      c = !1;
    }
    function r(e) {
      if (e === null) {
        console.log("[reporte-contextual] Se intentó reportar sin información del elemento");
        return;
      }
      a(
        { body: le, footer: de },
        "Reportar elemento",
        {
          info: e,
          apiBaseUrl: n.apiBaseUrl,
          version: n.version,
          slugProyecto: n.slugProyecto,
          estado: M({ enviando: !1, error: "" })
        },
        { size: "lg" }
      );
    }
    function m() {
      const e = o.info;
      i(), r(e);
    }
    return j(() => {
      document.addEventListener("contextmenu", b, !0), document.addEventListener("mousedown", g, !0), document.addEventListener("click", k, !0), document.addEventListener("keydown", A), document.addEventListener("keyup", h), window.addEventListener("blur", u), window.addEventListener("scroll", i, !0), window.addEventListener("resize", i);
    }), z(() => {
      document.removeEventListener("contextmenu", b, !0), document.removeEventListener("mousedown", g, !0), document.removeEventListener("click", k, !0), document.removeEventListener("keydown", A), document.removeEventListener("keyup", h), window.removeEventListener("blur", u), window.removeEventListener("scroll", i, !0), window.removeEventListener("resize", i);
    }), (e, w) => (d(), R(K, { to: "body" }, [
      o.visible ? (d(), p("div", {
        key: 0,
        ref_key: "menuRef",
        ref: l,
        class: "rc-menu",
        role: "menu",
        style: X({ top: `${o.y}px`, left: `${o.x}px` }),
        onContextmenu: w[0] || (w[0] = D(() => {
        }, ["prevent"]))
      }, [
        s("button", {
          type: "button",
          class: "rc-menu-item",
          role: "menuitem",
          onClick: m
        }, " Reportar este elemento ")
      ], 36)) : _("", !0)
    ]));
  }
};
export {
  Ce as ReporteContextual,
  le as ReporteFormModal,
  be as construirSelector,
  Ce as default,
  V as enviarReporte,
  ge as extraerTexto,
  $ as obtenerInfoElemento
};
//# sourceMappingURL=vue-greenborn-reporte-contextual.js.map
