import { openBlock as u, createElementBlock as f, toDisplayString as I, Fragment as $, renderList as J, normalizeClass as R, createElementVNode as h, markRaw as q, ref as K, computed as G, onMounted as Me, onUnmounted as Ce, watch as Ee, createBlock as O, Teleport as Te, normalizeStyle as P, unref as E, withDirectives as Le, withModifiers as M, resolveDynamicComponent as U, createCommentVNode as T, vShow as $e } from "vue";
const Se = {
  key: 0,
  class: "gmm-dialog-confirm gmm-texto-plano"
}, Ie = ["innerHTML"], ce = {
  __name: "DialogConfirm",
  props: ["parametros"],
  setup(t) {
    return (n, s) => t.parametros.texto_plano ? (u(), f("div", Se, I(t.parametros.texto), 1)) : (u(), f("div", {
      key: 1,
      class: "gmm-dialog-confirm",
      innerHTML: t.parametros.texto
    }, null, 8, Ie));
  }
}, Ne = { class: "gmm-footer-bar" }, De = ["autofocus", "disabled", "onClick"], ue = {
  __name: "ModalFooter",
  props: ["parametros"],
  setup(t) {
    const n = t, { ocultar_modal: s } = fe();
    function m() {
      s(n.parametros._modal_cod);
    }
    async function c() {
      return await n.parametros._callback_guardar(n.parametros);
    }
    return (r, b) => (u(), f("div", Ne, [
      t.parametros.botones_footer ? (u(!0), f($, { key: 0 }, J(t.parametros.botones_footer, (v, z) => (u(), f("button", {
        key: z,
        type: "button",
        class: R(["gmm-btn", `gmm-btn-${v.severity || "primary"}`]),
        autofocus: v.autofocus,
        disabled: v.disabled,
        onClick: v.onClick
      }, I(v.label), 11, De))), 128)) : (u(), f($, { key: 1 }, [
        h("button", {
          type: "button",
          class: "gmm-btn gmm-btn-secondary",
          onClick: m
        }, " Cancelar "),
        h("button", {
          type: "button",
          class: "gmm-btn gmm-btn-success",
          onClick: c
        }, I(t.parametros.action === "edit" ? "Guardar" : "Nuevo"), 1)
      ], 64))
    ]));
  }
}, Be = 20, He = 1e4, Ae = 100, Oe = {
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
}, l = K([]), Q = K(He);
let L = 0;
const S = /* @__PURE__ */ new Map();
function ee(t) {
  return Q.value + (t + 1) * Ae;
}
for (let t = 0; t < Be; t++)
  l.value.push({
    ...Oe,
    id: t,
    position: { x: 0, y: 0 },
    resize: { width: null, height: null }
  });
function Re() {
}
function de(t) {
  for (let n = 0; n < t.length; n++)
    t[n].id = n, t[n].activo && (t[n].zIndex = ee(n));
  l.value = t;
}
function Xe() {
  const t = l.value.filter((s) => s.activo), n = l.value.filter((s) => !s.activo);
  return de(t.concat(n)), t.length;
}
function te(t, n, s = {}, m = {}) {
  L += 1;
  const c = { ...m ?? {} };
  c.id == null && (c.id = Xe());
  const r = l.value[c.id];
  if (!r)
    return console.error("[useModal] No hay un slot libre para el modal; se ignora la apertura.", c), { code: Number(L) };
  r.activo && (console.warn("[useModal] Se sobreescribe un modal activo; puede dar lugar a errores inesperados.", c), S.delete(r.code)), r.activo = !0, r.minimized = !1, r.zIndex = ee(r.id), r.position.x = 0, r.position.y = 0, r.resize.width = null, r.resize.height = null;
  const b = !!(t && (t.body || t.header || t.footer)), v = b ? t.body : t, z = b ? t.header : null, N = b ? t.footer : null;
  return r.componente = v ? q(v) : null, r.componente_header = z ? q(z) : null, r.componente_footer = N ? q(N) : null, r.parametros = { ...s, _config_modal: c, _modal_cod: L }, r.titulo = n, r.config_modal = c, r.code = Number(L), { code: Number(L) };
}
function X(t = null) {
  if (t != null) {
    for (let s = 0; s < l.value.length; s++)
      if (t == l.value[s].code) {
        l.value[s].activo = !1;
        break;
      }
    const n = S.get(Number(t));
    n && (S.delete(Number(t)), n());
  } else {
    S.clear();
    for (let n = 0; n < l.value.length; n++)
      l.value[n].activo = !1;
  }
}
function je(t) {
  const n = l.value.find((s) => s.activo && s.code === t);
  n && (n.minimized = !0);
}
function Fe(t) {
  const n = l.value.find((s) => s.activo && s.code === t);
  n && (n.minimized = !1, me(t));
}
function me(t) {
  const n = l.value.filter((r) => r.activo);
  if (n.length <= 1) return;
  const s = n.find((r) => r.code === t);
  if (!s || n[n.length - 1] === s) return;
  const m = n.filter((r) => r.code !== t), c = l.value.filter((r) => !r.activo);
  de(m.concat([s]).concat(c));
}
function Ye(t, n, s) {
  const m = l.value.find((c) => c.activo && c.code === t);
  m && (m.position.x = n, m.position.y = s);
}
const le = {
  info: "Info",
  success: "Éxito",
  warning: "Advertencia",
  error: "Error"
};
function Ze(t, n = "info") {
  const { tipo: s, titulo: m, texto_plano: c } = typeof n == "string" ? { tipo: n } : n || {}, r = Object.prototype.hasOwnProperty.call(le, s) ? s : "info", { code: b } = te(
    { body: ce, footer: ue },
    m || le[r],
    {
      texto: t,
      texto_plano: c,
      botones_footer: [
        { label: "Aceptar", autofocus: !0, onClick: () => X(b) }
      ]
    },
    { size: "sm", resizable: !1, cssClass: `gmm-alerta gmm-alerta-${r}` }
  );
}
function Ve(t) {
  let n = !1, s = null;
  const m = () => {
    n || (n = !0, typeof t.no_confirma_accion == "function" && t.no_confirma_accion());
  }, c = () => {
    n || (n = !0, X(s), t.confirmar_accion());
  };
  s = te(
    { body: ce, footer: ue },
    t.title,
    {
      texto: t.text,
      texto_plano: t.texto_plano,
      botones_footer: [
        {
          label: "No",
          severity: "secondary",
          autofocus: !0,
          // `ocultar_modal` ejecuta `rechazar` a través de `al_cerrar_por_code`.
          onClick: () => X(s)
        },
        {
          label: "Sí",
          severity: t.severity_confirmar || "success",
          autofocus: !1,
          onClick: c
        }
      ]
    },
    { size: "sm", resizable: !1 }
  ).code, l.value.some((r) => r.activo && r.code === s) && S.set(s, m);
}
function We(t) {
  Q.value = Number(t);
  for (let n = 0; n < l.value.length; n++)
    l.value[n].activo && (l.value[n].zIndex = ee(l.value[n].id));
}
function fe() {
  return {
    modals_: l,
    z_index_base: Q,
    mostrar_modal: te,
    ocultar_modal: X,
    minimizar: je,
    restaurar: Fe,
    traer_al_frente: me,
    actualizar_posicion: Ye,
    mostrar_alerta: Ze,
    mostrar_confirm: Ve,
    inic_modals: Re,
    set_z_index_base: We
  };
}
const qe = ["onMousedown"], Ge = ["data-modal-code", "onClick"], Pe = ["onMousedown"], Ue = {
  key: 1,
  class: "gmm-header-title"
}, Je = { class: "gmm-header-controls" }, Ke = ["onClick"], Qe = ["onClick"], et = { class: "gmm-body" }, tt = { class: "gmm-content-wrapper" }, ot = {
  key: 0,
  class: "gmm-footer"
}, nt = ["onMousedown"], it = ["onMousedown"], st = ["onMousedown"], rt = { class: "gmm-taskbar-inner" }, at = ["title", "onClick"], lt = { class: "gmm-taskbar-title" }, ct = 12, ut = 280, dt = 160, ft = {
  __name: "ModalContainer",
  setup(t) {
    const { modals_: n, z_index_base: s, ocultar_modal: m, minimizar: c, restaurar: r, traer_al_frente: b, actualizar_posicion: v } = fe(), z = G(
      () => n.value.filter((o) => o.activo).sort((o, i) => o.code - i.code)
    ), N = G(() => z.value.filter((o) => !o.minimized)), j = G(() => n.value.filter((o) => o.activo && o.minimized)), D = K(!1);
    let p = null;
    function oe(o) {
      window.innerHeight - o.clientY < ct && j.value.length && (p && (clearTimeout(p), p = null), D.value = !0);
    }
    function _e() {
      p && (clearTimeout(p), p = null), D.value = !0;
    }
    function ge() {
      p && clearTimeout(p), p = setTimeout(() => {
        D.value = !1, p = null;
      }, 300);
    }
    Me(() => {
      document.addEventListener("mousemove", oe), window.addEventListener("resize", V);
    }), Ce(() => {
      document.removeEventListener("mousemove", oe), window.removeEventListener("resize", V), p && clearTimeout(p), x && clearTimeout(x);
    });
    const F = ["sm", "md", "lg", "full"];
    let B = null, _ = null, H = null, A = null;
    function he(o) {
      var e;
      const i = ((e = o.config_modal) == null ? void 0 : e.styles) || {};
      return {
        ...i.width ? { width: i.width } : {},
        ...i.height ? { height: i.height } : {},
        ...o.resize.width ? { width: o.resize.width } : {},
        ...o.resize.height ? { height: o.resize.height } : {}
      };
    }
    function pe(o) {
      return {
        transform: `translate(${o.position.x}px, ${o.position.y}px)`
      };
    }
    function ve(o) {
      const i = o.config_modal || {}, e = i.styles || {}, d = !!e.width || !!o.resize.width, g = !!e.height || !!o.resize.height;
      let a = null;
      return d || (i.size && !F.includes(i.size) && console.warn(
        `[ModalContainer] config_modal.size="${i.size}" no está en la escala (${F.join(", ")}); se ignora.`
      ), a = F.includes(i.size) ? `gmm-size-${i.size}` : "gmm-ancho-auto"), [i.cssClass, a, { "gmm-alto-auto": !g }];
    }
    function Y(o) {
      var i;
      return (((i = o.config_modal) == null ? void 0 : i.draggable) ?? !0) !== !1;
    }
    function be(o) {
      var i;
      return (((i = o.config_modal) == null ? void 0 : i.resizable) ?? !0) !== !1;
    }
    function ye(o, i) {
      var d;
      (((d = o.config_modal) == null ? void 0 : d.dismissableMask) ?? !1) && i.target === i.currentTarget && m(o.code);
    }
    function ze() {
      const o = parseFloat(getComputedStyle(document.documentElement).fontSize);
      return Number.isFinite(o) && o > 0 ? o * 3 : 48;
    }
    function ne(o, i) {
      const e = ze(), d = Math.min(e, o), g = Math.min(e, i);
      return {
        min_left: d - o,
        max_left: window.innerWidth - d,
        min_top: g - i,
        max_top: window.innerHeight - g
      };
    }
    function w(o, i, e) {
      return Math.min(Math.max(o, i), e);
    }
    function we(o, i) {
      B = i.code;
      const e = o.currentTarget.getBoundingClientRect();
      _ = {
        mouse_x: o.clientX,
        mouse_y: o.clientY,
        header_left: e.left,
        header_top: e.top,
        bounds: ne(e.width, e.height),
        pos_x: i.position.x,
        pos_y: i.position.y
      }, document.addEventListener("mousemove", ie), document.addEventListener("mouseup", se);
    }
    function ie(o) {
      if (B == null || !_) return;
      const i = w(
        _.header_left + (o.clientX - _.mouse_x),
        _.bounds.min_left,
        _.bounds.max_left
      ), e = w(
        _.header_top + (o.clientY - _.mouse_y),
        _.bounds.min_top,
        _.bounds.max_top
      );
      v(
        B,
        _.pos_x + (i - _.header_left),
        _.pos_y + (e - _.header_top)
      );
    }
    function se() {
      B = null, _ = null, document.removeEventListener("mousemove", ie), document.removeEventListener("mouseup", se);
    }
    function xe() {
      return {
        max_width: window.innerWidth * 0.95,
        max_height: window.innerHeight * 0.92
      };
    }
    function Z(o, i, e) {
      b(i.code), H = i.code;
      const g = o.currentTarget.closest(".gmm-dialog").getBoundingClientRect();
      A = {
        mode: e,
        mouse_x: o.clientX,
        mouse_y: o.clientY,
        start_width: g.width,
        start_height: g.height,
        bounds: xe()
      }, document.addEventListener("mousemove", re), document.addEventListener("mouseup", ae);
    }
    function re(o) {
      if (H == null || !A) return;
      const i = n.value.find((y) => y.activo && y.code === H);
      if (!i) return;
      const { mode: e, mouse_x: d, mouse_y: g, start_width: a, start_height: k, bounds: C } = A;
      if (e === "right" || e === "corner") {
        const y = w(
          a + (o.clientX - d),
          ut,
          C.max_width
        );
        i.resize.width = `${y}px`;
      }
      if (e === "bottom" || e === "corner") {
        const y = w(
          k + (o.clientY - g),
          dt,
          C.max_height
        );
        i.resize.height = `${y}px`;
      }
    }
    function ae() {
      H = null, A = null, document.removeEventListener("mousemove", re), document.removeEventListener("mouseup", ae);
    }
    function V() {
      const o = document.querySelectorAll(".gmm-layer .gmm-overlay[data-modal-code]");
      for (const i of o) {
        const e = Number(i.dataset.modalCode), d = n.value.find((W) => W.activo && !W.minimized && W.code === e), g = i.querySelector(".gmm-header");
        if (!d || !g) continue;
        const a = g.getBoundingClientRect(), k = ne(a.width, a.height), C = w(a.left, k.min_left, k.max_left), y = w(a.top, k.min_top, k.max_top);
        (C !== a.left || y !== a.top) && v(
          e,
          d.position.x + (C - a.left),
          d.position.y + (y - a.top)
        );
      }
    }
    let x = null;
    function ke() {
      x && clearTimeout(x), x = setTimeout(() => {
        x = null, V();
      }, 200);
    }
    return Ee(
      () => N.value.map((o) => o.code).join(","),
      ke
    ), (o, i) => (u(), O(Te, { to: "body" }, [
      h("div", {
        class: "gmm-stack",
        style: P(`z-index: ${E(s)}`)
      }, [
        (u(!0), f($, null, J(z.value, (e) => {
          var d, g;
          return Le((u(), f("div", {
            key: e.code,
            class: "gmm-layer",
            style: P(`z-index: ${e.zIndex}`),
            onMousedown: (a) => E(b)(e.code)
          }, [
            h("div", {
              class: "gmm-overlay",
              "data-modal-code": e.code,
              onClick: (a) => ye(e, a)
            }, [
              h("div", {
                class: R(["gmm-dialog", [...ve(e), ...Y(e) ? ["gmm-draggable"] : []]]),
                style: P({ ...he(e), ...pe(e) }),
                role: "dialog",
                "aria-modal": "true",
                onMousedown: i[2] || (i[2] = M(() => {
                }, ["stop"]))
              }, [
                h("div", {
                  class: R(["gmm-header", Y(e) ? "gmm-header-drag" : ""]),
                  onMousedown: (a) => Y(e) && we(a, e)
                }, [
                  e.componente_header ? (u(), O(U(e.componente_header), {
                    key: 0,
                    parametros: e.parametros
                  }, null, 8, ["parametros"])) : (u(), f("span", Ue, I(e.titulo), 1)),
                  h("div", Je, [
                    ((d = e.config_modal) == null ? void 0 : d.minimizable) === !0 ? (u(), f("button", {
                      key: 0,
                      type: "button",
                      class: "gmm-header-minimize",
                      "aria-label": "Minimizar",
                      onMousedown: i[0] || (i[0] = M(() => {
                      }, ["stop"])),
                      onClick: (a) => E(c)(e.code)
                    }, " − ", 40, Ke)) : T("", !0),
                    ((g = e.config_modal) == null ? void 0 : g.closable) !== !1 ? (u(), f("button", {
                      key: 1,
                      type: "button",
                      class: "gmm-header-close",
                      "aria-label": "Cerrar",
                      onMousedown: i[1] || (i[1] = M(() => {
                      }, ["stop"])),
                      onClick: (a) => E(m)(e.code)
                    }, " × ", 40, Qe)) : T("", !0)
                  ])
                ], 42, Pe),
                h("div", et, [
                  h("div", tt, [
                    (u(), O(U(e.componente), {
                      parametros: e.parametros
                    }, null, 8, ["parametros"]))
                  ])
                ]),
                e.componente_footer ? (u(), f("div", ot, [
                  (u(), O(U(e.componente_footer), {
                    parametros: e.parametros
                  }, null, 8, ["parametros"]))
                ])) : T("", !0),
                be(e) ? (u(), f($, { key: 1 }, [
                  h("div", {
                    class: "gmm-resize-handle gmm-resize-handle--right",
                    onMousedown: M((a) => Z(a, e, "right"), ["stop"])
                  }, null, 40, nt),
                  h("div", {
                    class: "gmm-resize-handle gmm-resize-handle--bottom",
                    onMousedown: M((a) => Z(a, e, "bottom"), ["stop"])
                  }, null, 40, it),
                  h("div", {
                    class: "gmm-resize-handle gmm-resize-handle--corner",
                    onMousedown: M((a) => Z(a, e, "corner"), ["stop"])
                  }, null, 40, st)
                ], 64)) : T("", !0)
              ], 38)
            ], 8, Ge)
          ], 44, qe)), [
            [$e, !e.minimized]
          ]);
        }), 128)),
        j.value.length ? (u(), f("div", {
          key: 0,
          class: R(["gmm-taskbar", { visible: D.value }]),
          onMouseenter: _e,
          onMouseleave: ge
        }, [
          h("div", rt, [
            (u(!0), f($, null, J(j.value, (e) => (u(), f("div", {
              key: `min-${e.code}`,
              class: "gmm-taskbar-item",
              title: e.titulo,
              onClick: (d) => E(r)(e.code)
            }, [
              h("span", lt, I(e.titulo), 1)
            ], 8, at))), 128))
          ])
        ], 34)) : T("", !0)
      ], 4)
    ]));
  }
};
export {
  ce as DialogConfirm,
  ft as ModalContainer,
  ue as ModalFooter,
  ft as default,
  fe as useModal
};
//# sourceMappingURL=vue-greenborn-modal-manager.js.map
