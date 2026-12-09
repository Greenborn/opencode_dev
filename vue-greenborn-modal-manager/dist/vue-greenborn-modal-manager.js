import { openBlock as d, createElementBlock as _, toDisplayString as I, Fragment as S, renderList as W, normalizeClass as A, createElementVNode as v, markRaw as Z, ref as q, computed as se, onMounted as we, onUnmounted as xe, watch as ke, createBlock as O, Teleport as Me, normalizeStyle as P, unref as T, withModifiers as C, resolveDynamicComponent as V, createCommentVNode as L } from "vue";
const Ce = {
  key: 0,
  class: "gmm-dialog-confirm gmm-texto-plano"
}, Ee = ["innerHTML"], re = {
  __name: "DialogConfirm",
  props: ["parametros"],
  setup(t) {
    return (n, u) => t.parametros.texto_plano ? (d(), _("div", Ce, I(t.parametros.texto), 1)) : (d(), _("div", {
      key: 1,
      class: "gmm-dialog-confirm",
      innerHTML: t.parametros.texto
    }, null, 8, Ee));
  }
}, Te = { class: "gmm-footer-bar" }, Le = ["autofocus", "disabled", "onClick"], le = {
  __name: "ModalFooter",
  props: ["parametros"],
  setup(t) {
    const n = t, { ocultar_modal: u } = ue();
    function s() {
      u(n.parametros._modal_cod);
    }
    async function l() {
      return await n.parametros._callback_guardar(n.parametros);
    }
    return (f, a) => (d(), _("div", Te, [
      t.parametros.botones_footer ? (d(!0), _(S, { key: 0 }, W(t.parametros.botones_footer, (b, z) => (d(), _("button", {
        key: z,
        type: "button",
        class: A(["gmm-btn", `gmm-btn-${b.severity || "primary"}`]),
        autofocus: b.autofocus,
        disabled: b.disabled,
        onClick: b.onClick
      }, I(b.label), 11, Le))), 128)) : (d(), _(S, { key: 1 }, [
        v("button", {
          type: "button",
          class: "gmm-btn gmm-btn-secondary",
          onClick: s
        }, " Cancelar "),
        v("button", {
          type: "button",
          class: "gmm-btn gmm-btn-success",
          onClick: l
        }, I(t.parametros.action === "edit" ? "Guardar" : "Nuevo"), 1)
      ], 64))
    ]));
  }
}, $e = 20, Se = 1e4, Ie = 100, Ne = {
  activo: !1,
  id: 0,
  code: 0,
  zIndex: 0,
  componente: null,
  componente_header: null,
  componente_footer: null,
  parametros: {},
  titulo: "",
  config_modal: {},
  position: { x: 0, y: 0 },
  resize: { width: null, height: null },
  minimized: !1
}, r = q([]), G = q(Se);
let $ = 0;
function U(t) {
  return G.value + (t + 1) * Ie;
}
for (let t = 0; t < $e; t++)
  r.value.push({
    ...Ne,
    id: t,
    position: { x: 0, y: 0 },
    resize: { width: null, height: null }
  });
function Be() {
}
function De() {
  const t = [], n = [];
  for (let s = 0; s < r.value.length; s++)
    r.value[s].activo ? t.push(r.value[s]) : n.push(r.value[s]);
  const u = t.concat(n);
  for (let s = 0; s < u.length; s++)
    u[s].id = s;
  return { modals: u, ultimo_id: t.length - 1 };
}
function J(t, n, u = {}, s = {}) {
  if ($ += 1, !(s != null && s.id)) {
    const w = De();
    r.value = w.modals, s.id = w.ultimo_id + 1;
  }
  const l = r.value[s.id];
  if (!l)
    return console.error("[useModal] No hay un slot libre para el modal; se ignora la apertura.", s), { code: Number($) };
  l.activo && console.warn("[useModal] Se sobreescribe un modal activo; puede dar lugar a errores inesperados.", s), l.activo = !0, l.zIndex = U(l.id), l.position.x = 0, l.position.y = 0, l.resize.width = null, l.resize.height = null;
  const f = !!(t && (t.body || t.header || t.footer)), a = f ? t.body : t, b = f ? t.header : null, z = f ? t.footer : (t == null ? void 0 : t.footer) || null;
  return l.componente = a ? Z(a) : null, l.componente_header = b ? Z(b) : null, l.componente_footer = z ? Z(z) : null, l.parametros = { ...u, _config_modal: s, _modal_cod: $ }, l.titulo = n, l.config_modal = s, l.code = Number($), { code: Number($) };
}
function R(t = null) {
  if (t != null) {
    for (let n = 0; n < r.value.length; n++)
      if (t == r.value[n].code) {
        r.value[n].activo = !1;
        break;
      }
  } else
    for (let n = 0; n < r.value.length; n++)
      r.value[n].activo = !1;
}
function He(t) {
  const n = r.value.find((u) => u.activo && u.code === t);
  n && (n.minimized = !0);
}
function Oe(t) {
  const n = r.value.find((u) => u.activo && u.code === t);
  n && (n.minimized = !1, ce(t));
}
function ce(t) {
  const n = r.value.filter((a) => a.activo);
  if (n.length <= 1) return;
  const u = n.find((a) => a.code === t);
  if (!u || n[n.length - 1] === u) return;
  const s = n.filter((a) => a.code !== t), l = r.value.filter((a) => !a.activo), f = s.concat([u]).concat(l);
  for (let a = 0; a < f.length; a++)
    f[a].id = a;
  for (let a = 0; a < f.length; a++)
    f[a].activo && (f[a].zIndex = U(f[a].id));
  r.value = f;
}
function Ae(t, n, u) {
  const s = r.value.find((l) => l.activo && l.code === t);
  s && (s.position.x = n, s.position.y = u);
}
const ae = {
  info: "Info",
  success: "Éxito",
  warning: "Advertencia",
  error: "Error"
};
function Re(t, n = "info") {
  const { tipo: u, titulo: s, texto_plano: l } = typeof n == "string" ? { tipo: n } : n || {}, f = Object.prototype.hasOwnProperty.call(ae, u) ? u : "info", a = r.value.length - 1;
  J(
    { body: re, footer: le },
    s || ae[f],
    {
      texto: t,
      texto_plano: l,
      botones_footer: [
        { label: "Aceptar", autofocus: !0, onClick: () => R(r.value[a].code) }
      ]
    },
    { id: a, size: "sm", resizable: !1, cssClass: `gmm-alerta gmm-alerta-${f}` }
  );
}
function Xe(t) {
  Object.prototype.hasOwnProperty.call(t, "no_confirma_accion") || (t.no_confirma_accion = () => {
  });
  const n = r.value.length - 1;
  J(
    { body: re, footer: le },
    t.title,
    {
      texto: t.text,
      texto_plano: t.texto_plano,
      botones_footer: [
        {
          label: "No",
          severity: "secondary",
          autofocus: !0,
          onClick: () => {
            R(r.value[n].code), t.no_confirma_accion();
          }
        },
        {
          label: "Sí",
          severity: t.severity_confirmar || "success",
          autofocus: !1,
          onClick: () => {
            R(r.value[n].code), t.confirmar_accion();
          }
        }
      ]
    },
    { id: n, size: "sm", resizable: !1 }
  );
}
function je(t) {
  G.value = Number(t);
  for (let n = 0; n < r.value.length; n++)
    r.value[n].activo && (r.value[n].zIndex = U(r.value[n].id));
}
function ue() {
  return {
    modals_: r,
    z_index_base: G,
    mostrar_modal: J,
    ocultar_modal: R,
    minimizar: He,
    restaurar: Oe,
    traer_al_frente: ce,
    actualizar_posicion: Ae,
    mostrar_alerta: Re,
    mostrar_confirm: Xe,
    inic_modals: Be,
    set_z_index_base: je
  };
}
const Fe = ["onMousedown"], Ye = ["data-modal-code", "onClick"], Ze = ["onMousedown"], Pe = {
  key: 1,
  class: "gmm-header-title"
}, Ve = { class: "gmm-header-controls" }, We = ["onClick"], qe = ["onClick"], Ge = { class: "gmm-body" }, Ue = { class: "gmm-content-wrapper" }, Je = {
  key: 0,
  class: "gmm-footer"
}, Ke = ["onMousedown"], Qe = ["onMousedown"], et = ["onMousedown"], tt = { class: "gmm-taskbar-inner" }, ot = ["title", "onClick"], nt = { class: "gmm-taskbar-title" }, it = 12, st = 280, at = 160, lt = {
  __name: "ModalContainer",
  setup(t) {
    const { modals_: n, z_index_base: u, ocultar_modal: s, minimizar: l, restaurar: f, traer_al_frente: a, actualizar_posicion: b } = ue(), z = se(() => n.value.filter((o) => o.activo && !o.minimized)), w = se(() => n.value.filter((o) => o.activo && o.minimized)), N = q(!1);
    let p = null;
    function K(o) {
      window.innerHeight - o.clientY < it && w.value.length && (p && (clearTimeout(p), p = null), N.value = !0);
    }
    function de() {
      p && (clearTimeout(p), p = null), N.value = !0;
    }
    function me() {
      p && clearTimeout(p), p = setTimeout(() => {
        N.value = !1, p = null;
      }, 300);
    }
    we(() => {
      document.addEventListener("mousemove", K), window.addEventListener("resize", Y);
    }), xe(() => {
      document.removeEventListener("mousemove", K), window.removeEventListener("resize", Y), p && clearTimeout(p), k && clearTimeout(k);
    });
    const X = ["sm", "md", "lg", "full"];
    let B = null, h = null, D = null, H = null;
    function fe(o) {
      var e;
      const i = ((e = o.config_modal) == null ? void 0 : e.styles) || {};
      return {
        ...i.width ? { width: i.width } : {},
        ...i.height ? { height: i.height } : {},
        ...o.resize.width ? { width: o.resize.width } : {},
        ...o.resize.height ? { height: o.resize.height } : {}
      };
    }
    function _e(o) {
      return {
        transform: `translate(${o.position.x}px, ${o.position.y}px)`
      };
    }
    function he(o) {
      const i = o.config_modal || {}, e = i.styles || {}, m = !!e.width || !!o.resize.width, g = !!e.height || !!o.resize.height;
      let c = null;
      return m || (i.size && !X.includes(i.size) && console.warn(
        `[ModalContainer] config_modal.size="${i.size}" no está en la escala (${X.join(", ")}); se ignora.`
      ), c = X.includes(i.size) ? `gmm-size-${i.size}` : "gmm-ancho-auto"), [i.cssClass, c, { "gmm-alto-auto": !g }];
    }
    function j(o) {
      var i;
      return (((i = o.config_modal) == null ? void 0 : i.draggable) ?? !0) !== !1;
    }
    function ge(o) {
      var i;
      return (((i = o.config_modal) == null ? void 0 : i.resizable) ?? !0) !== !1;
    }
    function ve(o, i) {
      var m;
      (((m = o.config_modal) == null ? void 0 : m.dismissableMask) ?? !1) && i.target === i.currentTarget && s(o.code);
    }
    function pe() {
      const o = parseFloat(getComputedStyle(document.documentElement).fontSize);
      return Number.isFinite(o) && o > 0 ? o * 3 : 48;
    }
    function Q(o, i) {
      const e = pe(), m = Math.min(e, o), g = Math.min(e, i);
      return {
        min_left: m - o,
        max_left: window.innerWidth - m,
        min_top: g - i,
        max_top: window.innerHeight - g
      };
    }
    function x(o, i, e) {
      return Math.min(Math.max(o, i), e);
    }
    function be(o, i) {
      B = i.code;
      const e = o.currentTarget.getBoundingClientRect();
      h = {
        mouse_x: o.clientX,
        mouse_y: o.clientY,
        header_left: e.left,
        header_top: e.top,
        bounds: Q(e.width, e.height),
        pos_x: i.position.x,
        pos_y: i.position.y
      }, document.addEventListener("mousemove", ee), document.addEventListener("mouseup", te);
    }
    function ee(o) {
      if (B == null || !h) return;
      const i = x(
        h.header_left + (o.clientX - h.mouse_x),
        h.bounds.min_left,
        h.bounds.max_left
      ), e = x(
        h.header_top + (o.clientY - h.mouse_y),
        h.bounds.min_top,
        h.bounds.max_top
      );
      b(
        B,
        h.pos_x + (i - h.header_left),
        h.pos_y + (e - h.header_top)
      );
    }
    function te() {
      B = null, h = null, document.removeEventListener("mousemove", ee), document.removeEventListener("mouseup", te);
    }
    function ye() {
      return {
        max_width: window.innerWidth * 0.95,
        max_height: window.innerHeight * 0.92
      };
    }
    function F(o, i, e) {
      a(i.code), D = i.code;
      const g = o.currentTarget.closest(".gmm-dialog").getBoundingClientRect();
      H = {
        mode: e,
        mouse_x: o.clientX,
        mouse_y: o.clientY,
        start_width: g.width,
        start_height: g.height,
        bounds: ye()
      }, document.addEventListener("mousemove", oe), document.addEventListener("mouseup", ne);
    }
    function oe(o) {
      if (D == null || !H) return;
      const i = n.value.find((y) => y.activo && y.code === D);
      if (!i) return;
      const { mode: e, mouse_x: m, mouse_y: g, start_width: c, start_height: M, bounds: E } = H;
      if (e === "right" || e === "corner") {
        const y = x(
          c + (o.clientX - m),
          st,
          E.max_width
        );
        i.resize.width = `${y}px`;
      }
      if (e === "bottom" || e === "corner") {
        const y = x(
          M + (o.clientY - g),
          at,
          E.max_height
        );
        i.resize.height = `${y}px`;
      }
    }
    function ne() {
      D = null, H = null, document.removeEventListener("mousemove", oe), document.removeEventListener("mouseup", ne);
    }
    function Y() {
      const o = document.querySelectorAll(".gmm-layer .gmm-overlay[data-modal-code]");
      for (const i of o) {
        const e = Number(i.dataset.modalCode), m = n.value.find((ie) => ie.activo && ie.code === e), g = i.querySelector(".gmm-header");
        if (!m || !g) continue;
        const c = g.getBoundingClientRect(), M = Q(c.width, c.height), E = x(c.left, M.min_left, M.max_left), y = x(c.top, M.min_top, M.max_top);
        (E !== c.left || y !== c.top) && b(
          e,
          m.position.x + (E - c.left),
          m.position.y + (y - c.top)
        );
      }
    }
    let k = null;
    function ze() {
      k && clearTimeout(k), k = setTimeout(() => {
        k = null, Y();
      }, 200);
    }
    return ke(
      () => z.value.map((o) => o.code).join(","),
      ze
    ), (o, i) => (d(), O(Me, { to: "body" }, [
      v("div", {
        class: "gmm-stack",
        style: P(`z-index: ${T(u)}`)
      }, [
        (d(!0), _(S, null, W(z.value, (e) => {
          var m, g;
          return d(), _("div", {
            key: e.code,
            class: "gmm-layer",
            style: P(`z-index: ${e.zIndex}`),
            onMousedown: (c) => T(a)(e.code)
          }, [
            v("div", {
              class: "gmm-overlay",
              "data-modal-code": e.code,
              onClick: (c) => ve(e, c)
            }, [
              v("div", {
                class: A(["gmm-dialog", [...he(e), ...j(e) ? ["gmm-draggable"] : []]]),
                style: P({ ...fe(e), ..._e(e) }),
                role: "dialog",
                "aria-modal": "true",
                onMousedown: i[2] || (i[2] = C(() => {
                }, ["stop"]))
              }, [
                v("div", {
                  class: A(["gmm-header", j(e) ? "gmm-header-drag" : ""]),
                  onMousedown: (c) => j(e) && be(c, e)
                }, [
                  e.componente_header ? (d(), O(V(e.componente_header), {
                    key: 0,
                    parametros: e.parametros
                  }, null, 8, ["parametros"])) : (d(), _("span", Pe, I(e.titulo), 1)),
                  v("div", Ve, [
                    ((m = e.config_modal) == null ? void 0 : m.minimizable) === !0 ? (d(), _("button", {
                      key: 0,
                      type: "button",
                      class: "gmm-header-minimize",
                      "aria-label": "Minimizar",
                      onMousedown: i[0] || (i[0] = C(() => {
                      }, ["stop"])),
                      onClick: (c) => T(l)(e.code)
                    }, " − ", 40, We)) : L("", !0),
                    ((g = e.config_modal) == null ? void 0 : g.closable) !== !1 ? (d(), _("button", {
                      key: 1,
                      type: "button",
                      class: "gmm-header-close",
                      "aria-label": "Cerrar",
                      onMousedown: i[1] || (i[1] = C(() => {
                      }, ["stop"])),
                      onClick: (c) => T(s)(e.code)
                    }, " × ", 40, qe)) : L("", !0)
                  ])
                ], 42, Ze),
                v("div", Ge, [
                  v("div", Ue, [
                    (d(), O(V(e.componente), {
                      parametros: e.parametros
                    }, null, 8, ["parametros"]))
                  ])
                ]),
                e.componente_footer ? (d(), _("div", Je, [
                  (d(), O(V(e.componente_footer), {
                    parametros: e.parametros
                  }, null, 8, ["parametros"]))
                ])) : L("", !0),
                ge(e) ? (d(), _(S, { key: 1 }, [
                  v("div", {
                    class: "gmm-resize-handle gmm-resize-handle--right",
                    onMousedown: C((c) => F(c, e, "right"), ["stop"])
                  }, null, 40, Ke),
                  v("div", {
                    class: "gmm-resize-handle gmm-resize-handle--bottom",
                    onMousedown: C((c) => F(c, e, "bottom"), ["stop"])
                  }, null, 40, Qe),
                  v("div", {
                    class: "gmm-resize-handle gmm-resize-handle--corner",
                    onMousedown: C((c) => F(c, e, "corner"), ["stop"])
                  }, null, 40, et)
                ], 64)) : L("", !0)
              ], 38)
            ], 8, Ye)
          ], 44, Fe);
        }), 128)),
        w.value.length ? (d(), _("div", {
          key: 0,
          class: A(["gmm-taskbar", { visible: N.value }]),
          onMouseenter: de,
          onMouseleave: me
        }, [
          v("div", tt, [
            (d(!0), _(S, null, W(w.value, (e) => (d(), _("div", {
              key: `min-${e.code}`,
              class: "gmm-taskbar-item",
              title: e.titulo,
              onClick: (m) => T(f)(e.code)
            }, [
              v("span", nt, I(e.titulo), 1)
            ], 8, ot))), 128))
          ])
        ], 34)) : L("", !0)
      ], 4)
    ]));
  }
};
export {
  re as DialogConfirm,
  lt as ModalContainer,
  le as ModalFooter,
  lt as default,
  ue as useModal
};
//# sourceMappingURL=vue-greenborn-modal-manager.js.map
