import { ref as D, onMounted as Me, onBeforeUnmount as te, openBlock as _, createBlock as J, Teleport as Fe, createElementBlock as C, withModifiers as G, normalizeStyle as me, Fragment as V, renderList as H, createElementVNode as b, normalizeClass as K, toDisplayString as T, createCommentVNode as R, nextTick as $a, inject as Q, computed as L, watchEffect as Se, createTextVNode as qe, reactive as ee, provide as Z, withDirectives as se, createVNode as ge, renderSlot as xa, vShow as Ge, watch as ke, withKeys as $e, unref as P, vModelText as ka, vModelRadio as wa, vModelCheckbox as Aa, resolveDynamicComponent as Ue, withCtx as Ma, mergeProps as Sa, markRaw as Re, defineAsyncComponent as Ea } from "vue";
const Ia = {
  key: 0,
  class: "gdc-menu__sep",
  role: "separator"
}, Na = {
  key: 1,
  class: "gdc-menu__item-wrap"
}, Oa = ["disabled", "onClick", "onMouseenter"], Da = {
  key: 1,
  class: "gdc-menu__icon",
  "aria-hidden": "true"
}, za = { class: "gdc-menu__label" }, Pa = {
  key: 2,
  class: "gdc-menu__arrow",
  "aria-hidden": "true"
}, La = ["onMouseenter"], Ra = {
  key: 0,
  class: "gdc-menu__sep",
  role: "separator"
}, Ta = ["disabled", "onClick"], ja = {
  key: 1,
  class: "gdc-menu__icon",
  "aria-hidden": "true"
}, Va = { class: "gdc-menu__label" }, Xe = {
  __name: "ContextMenu",
  props: {
    items: { type: Array, default: () => [] }
  },
  emits: ["select"],
  setup(e, { expose: n, emit: t }) {
    const a = t, o = D(!1), r = D(null), c = D({ left: 0, top: 0 }), s = D(null);
    function d(u) {
      var I;
      const g = (u == null ? void 0 : u.currentTarget) ?? (u == null ? void 0 : u.target) ?? u, w = ((I = g == null ? void 0 : g.getBoundingClientRect) == null ? void 0 : I.call(g)) ?? { left: 0, bottom: 0 };
      c.value = { left: w.left, top: w.bottom + 4 }, s.value = null, o.value = !0, $a(() => v());
    }
    function v() {
      const u = r.value;
      if (!u) return;
      const g = u.getBoundingClientRect(), w = 8;
      let { left: I, top: E } = c.value;
      g.right > window.innerWidth - w && (I = Math.max(w, window.innerWidth - g.width - w)), g.bottom > window.innerHeight - w && (E = Math.max(w, c.value.top - g.height - 8)), c.value = { left: I, top: E };
    }
    function f() {
      o.value = !1, s.value = null;
    }
    function h(u) {
      o.value ? f() : d(u);
    }
    function k(u) {
      s.value = u;
    }
    function p(u, g) {
      if (!(!u || u.disabled)) {
        if (u.items) {
          s.value = s.value === g ? null : g;
          return;
        }
        u.command && u.command(), a("select", u), f();
      }
    }
    function $(u) {
      o.value && r.value && !r.value.contains(u.target) && f();
    }
    function S(u) {
      u.key === "Escape" && f();
    }
    function y(u) {
      var g;
      o.value && ((g = r.value) != null && g.contains(u == null ? void 0 : u.target) || f());
    }
    return Me(() => {
      document.addEventListener("pointerdown", $, !0), document.addEventListener("keydown", S), window.addEventListener("resize", y), window.addEventListener("scroll", y, !0);
    }), te(() => {
      document.removeEventListener("pointerdown", $, !0), document.removeEventListener("keydown", S), window.removeEventListener("resize", y), window.removeEventListener("scroll", y, !0);
    }), n({ open: d, close: f, toggle: h }), (u, g) => (_(), J(Fe, { to: "body" }, [
      o.value ? (_(), C("div", {
        key: 0,
        ref_key: "raiz",
        ref: r,
        class: "gdc-menu",
        style: me({ left: c.value.left + "px", top: c.value.top + "px" }),
        role: "menu",
        onPointerdown: g[0] || (g[0] = G(() => {
        }, ["stop"])),
        onClick: g[1] || (g[1] = G(() => {
        }, ["stop"])),
        onContextmenu: g[2] || (g[2] = G(() => {
        }, ["prevent"]))
      }, [
        (_(!0), C(V, null, H(e.items, (w, I) => (_(), C(V, { key: I }, [
          w != null && w.separator ? (_(), C("div", Ia)) : w ? (_(), C("div", Na, [
            b("button", {
              type: "button",
              role: "menuitem",
              class: K(["gdc-menu__item", { "is-disabled": w.disabled, "is-active": s.value === I }]),
              disabled: w.disabled || !w.command && !w.items,
              onClick: (E) => p(w, I),
              onMouseenter: (E) => w.items && k(I)
            }, [
              w.colorHex || w.colorVar ? (_(), C("span", {
                key: 0,
                class: K(["gdc-menu__swatch", { "is-elegido": w.elegido }]),
                style: me({ background: w.colorHex || `var(${w.colorVar})` }),
                "aria-hidden": "true"
              }, null, 6)) : w.icon ? (_(), C("span", Da, T(w.icon), 1)) : R("", !0),
              b("span", za, T(w.label), 1),
              w.items ? (_(), C("span", Pa, "›")) : R("", !0)
            ], 42, Oa),
            w.items && s.value === I ? (_(), C("div", {
              key: 0,
              class: "gdc-menu gdc-menu--sub",
              role: "menu",
              onMouseenter: (E) => s.value = I
            }, [
              (_(!0), C(V, null, H(w.items, (E, O) => (_(), C(V, { key: O }, [
                E != null && E.separator ? (_(), C("div", Ra)) : E ? (_(), C("button", {
                  key: 1,
                  type: "button",
                  role: "menuitem",
                  class: K(["gdc-menu__item", { "is-disabled": E.disabled }]),
                  disabled: E.disabled,
                  onClick: (q) => p(E, I)
                }, [
                  E.colorHex || E.colorVar ? (_(), C("span", {
                    key: 0,
                    class: K(["gdc-menu__swatch", { "is-elegido": E.elegido }]),
                    style: me({ background: E.colorHex || `var(${E.colorVar})` }),
                    "aria-hidden": "true"
                  }, null, 6)) : E.icon ? (_(), C("span", ja, T(E.icon), 1)) : R("", !0),
                  b("span", Va, T(E.label), 1)
                ], 10, Ta)) : R("", !0)
              ], 64))), 128))
            ], 40, La)) : R("", !0)
          ])) : R("", !0)
        ], 64))), 128))
      ], 36)) : R("", !0)
    ]));
  }
}, Ee = Symbol("gdc_filtro_cards"), He = Symbol("gdc_textos_card"), Ye = Symbol("gdc_coincidencias_cards");
function pe(e) {
  return Array.from(String(e ?? ""), (n) => {
    const t = n.normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").toLowerCase();
    return t.length === n.length ? t : n.toLowerCase().slice(0, n.length).padEnd(n.length, " ");
  }).join("");
}
function Ba(e, n) {
  const t = pe(n).trim();
  return t ? pe(e).includes(t) : !0;
}
function Fa(e, n) {
  const t = String(e ?? ""), a = pe(n).trim();
  if (!a) return [{ texto: t, marca: !1 }];
  const o = pe(t), r = [];
  let c = 0;
  for (let s = o.indexOf(a); s !== -1; s = o.indexOf(a, s + a.length))
    s > c && r.push({ texto: t.slice(c, s), marca: !1 }), r.push({ texto: t.slice(s, s + a.length), marca: !0 }), c = s + a.length;
  return c < t.length && r.push({ texto: t.slice(c), marca: !1 }), r;
}
const qa = { class: "gdc-texto-resaltado" }, Ga = {
  key: 0,
  class: "gdc-coincidencia"
}, Ua = {
  __name: "TextoResaltado",
  props: { texto: { type: String, default: "" } },
  setup(e) {
    const n = e, t = Q(Ee, D("")), a = Q(He, null), o = Symbol("texto"), r = L(() => Fa(n.texto, t.value));
    return a && (Se(() => a.set(o, n.texto)), te(() => a.delete(o))), (c, s) => (_(), C("span", qa, [
      (_(!0), C(V, null, H(r.value, (d, v) => (_(), C(V, { key: v }, [
        d.marca ? (_(), C("mark", Ga, T(d.texto), 1)) : (_(), C(V, { key: 1 }, [
          qe(T(d.texto), 1)
        ], 64))
      ], 64))), 128))
    ]));
  }
}, be = [
  { clave: "azul", nombre: "Azul", var: "--gdc-color-azul", hex: "#3b82f6" },
  { clave: "verde", nombre: "Verde", var: "--gdc-color-verde", hex: "#22c55e" },
  { clave: "amarillo", nombre: "Amarillo", var: "--gdc-color-amarillo", hex: "#eab308" },
  { clave: "naranja", nombre: "Naranja", var: "--gdc-color-naranja", hex: "#f97316" },
  { clave: "rojo", nombre: "Rojo", var: "--gdc-color-rojo", hex: "#ef4444" },
  { clave: "violeta", nombre: "Violeta", var: "--gdc-color-violeta", hex: "#8b5cf6" },
  { clave: "rosa", nombre: "Rosa", var: "--gdc-color-rosa", hex: "#ec4899" },
  { clave: "gris", nombre: "Gris", var: "--gdc-color-gris", hex: "#64748b" }
];
function Xa(e, n = be) {
  return (n || be).find((t) => t.clave === e) ?? null;
}
const Ke = Symbol("dashboard-cards-config");
function kn() {
  return Q(Ke, { obtener: () => {
  }, guardar: () => {
  } });
}
const Qe = Symbol("gdc_refresco_card");
function Ha(e) {
  const n = Q(Qe, null);
  n && (n(e), te(() => n(null)));
}
const wn = Ha, We = Symbol("gdc_elemento_card"), ve = [];
let xe = !1;
function Ya(e, n) {
  var o, r;
  const t = (o = e.elemento) == null ? void 0 : o.call(e), a = (r = n.elemento) == null ? void 0 : r.call(n);
  return !t || !a || t === a ? 0 : t.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}
async function Ka() {
  if (!xe) {
    for (xe = !0; ve.length; ) {
      ve.sort(Ya);
      const e = ve.shift();
      if (e.vigente())
        try {
          await e.consulta();
        } catch (n) {
          console.error("[vue-greenborn-dashboard-cards] la consulta falló", n);
        }
      e.listo();
    }
    xe = !1;
  }
}
function Ie(e, { vigente: n = () => !0, elemento: t = null } = {}) {
  return new Promise((a) => {
    ve.push({ consulta: e, vigente: n, elemento: t, listo: a }), Ka();
  });
}
function Qa() {
  const e = Q(We, null);
  let n = !0;
  return te(() => {
    n = !1;
  }), (t) => Ie(t, { vigente: () => n, elemento: e });
}
const An = Ie, Mn = Qa, Wa = ["data-card"], Ja = { class: "gdc-card" }, Za = ["data-help"], et = { class: "gdc-card__titulo" }, at = {
  key: 0,
  class: "gdc-card__spinner",
  role: "status",
  "aria-label": "Actualizando"
}, tt = { class: "gdc-card__body" }, nt = {
  __name: "DashboardCard",
  props: {
    clave: { type: String, required: !0 },
    titulo: { type: String, required: !0 },
    ancho: { type: Number, required: !0 },
    anchoElegido: { type: Boolean, default: !1 },
    primera: { type: Boolean, default: !1 },
    ultima: { type: Boolean, default: !1 },
    color: { type: String, default: null },
    destinos: { type: Array, default: () => [] },
    enOtras: { type: Boolean, default: !1 },
    puedeMover: { type: Boolean, default: !0 },
    actualizando: { type: Boolean, default: !1 },
    colores: { type: Array, default: () => be },
    config: { type: Object, default: null },
    menuItems: { type: [Array, Function], default: () => [] }
  },
  emits: ["cambiarAncho", "cambiarColor", "mover", "ocultar", "moverA", "copiarA", "quitar", "cambiarConfig"],
  setup(e, { expose: n, emit: t }) {
    const a = e, o = t, r = Q(Ee, D("")), c = ee(/* @__PURE__ */ new Map());
    Z(He, c);
    const s = L(() => [...c.values()].some((u) => Ba(u, r.value))), d = Q(Ye, null);
    d && (Se(() => d.set(a.clave, s.value)), te(() => d.delete(a.clave)));
    const v = L(() => Xa(a.color, a.colores)), f = (u) => a.destinos.length ? a.destinos.map((g) => ({ label: g.nombre, command: () => o(u, g.id) })) : void 0;
    Z(Ke, {
      obtener: (u) => {
        var g;
        return (g = a.config) == null ? void 0 : g[u];
      },
      guardar: (u, g) => o("cambiarConfig", u, g)
    });
    let h = null;
    Z(Qe, (u) => {
      h = u;
    }), n({
      refrescar: () => h ? Promise.resolve(h()) : null
    });
    const k = D(null);
    Z(We, () => k.value);
    const p = D(), $ = L(() => {
      const u = typeof a.menuItems == "function" ? a.menuItems({ clave: a.clave, titulo: a.titulo }) : a.menuItems;
      return Array.isArray(u) ? u.filter(Boolean) : [];
    }), S = L(() => [
      ...$.value.length ? [...$.value, { separator: !0 }] : [],
      {
        label: "Ancho",
        icon: "↔",
        items: [
          ...[1, 2, 3, 4].map((u) => ({
            label: u === 1 ? "1 columna" : `${u} columnas`,
            icon: u === a.ancho ? "✓" : " ",
            command: () => o("cambiarAncho", u)
          })),
          { separator: !0 },
          {
            label: "Restablecer ancho",
            icon: "↺",
            disabled: !a.anchoElegido,
            command: () => o("cambiarAncho", null)
          }
        ]
      },
      {
        label: "Color de resaltado",
        icon: "◐",
        items: [
          ...a.colores.map((u) => {
            var g;
            return {
              label: u.nombre,
              colorVar: u.var,
              colorHex: u.hex,
              elegido: u.clave === ((g = v.value) == null ? void 0 : g.clave),
              command: () => o("cambiarColor", u.clave)
            };
          }),
          { separator: !0 },
          {
            label: "Sin color",
            icon: "×",
            disabled: !v.value,
            command: () => o("cambiarColor", null)
          }
        ]
      },
      { separator: !0 },
      { label: "Mover a la izquierda", icon: "←", disabled: a.primera, command: () => o("mover", -1) },
      { label: "Mover a la derecha", icon: "→", disabled: a.ultima, command: () => o("mover", 1) },
      { separator: !0 },
      ...a.puedeMover ? [{ label: "Mover a pestaña…", icon: "⤴", disabled: !a.destinos.length, items: f("moverA") }] : [],
      { label: "Copiar a pestaña…", icon: "⧉", disabled: !a.destinos.length, items: f("copiarA") },
      ...a.enOtras ? [{ label: "Quitar de esta pestaña", icon: "⊖", command: () => o("quitar") }] : [],
      { separator: !0 },
      { label: "Ocultar card", icon: "◌", command: () => o("ocultar") }
    ]);
    function y(u) {
      p.value.open(u);
    }
    return (u, g) => se((_(), C("div", {
      ref_key: "raiz",
      ref: k,
      class: K(["gdc-card-celda", [`gdc-card-celda--ancho-${e.ancho}`, { "gdc-card-celda--con-color": v.value, "gdc-card-celda--actualizando": e.actualizando }]]),
      style: me(v.value ? { "--gdc-dash-color": v.value.var ? `var(${v.value.var}, ${v.value.hex})` : v.value.hex } : null),
      "data-card": e.clave
    }, [
      b("div", Ja, [
        b("div", {
          class: "gdc-card__header gdc-card__handle",
          "data-help": e.primera ? "gdc-dashboard-arrastre" : void 0
        }, [
          g[1] || (g[1] = b("span", {
            class: "gdc-card__drag",
            "aria-hidden": "true"
          }, "⠿", -1)),
          b("span", et, [
            ge(Ua, { texto: e.titulo }, null, 8, ["texto"])
          ]),
          e.actualizando ? (_(), C("span", at, "⟳")) : R("", !0),
          b("button", {
            type: "button",
            class: "gdc-card__gear",
            "aria-label": "Configurar card",
            title: "Configurar",
            onPointerdown: g[0] || (g[0] = G(() => {
            }, ["stop"])),
            onClick: G(y, ["stop"])
          }, "⚙", 32)
        ], 8, Za),
        b("div", tt, [
          xa(u.$slots, "default")
        ])
      ]),
      ge(Xe, {
        ref_key: "menu",
        ref: p,
        items: S.value
      }, null, 8, ["items"])
    ], 14, Wa)), [
      [Ge, s.value]
    ]);
  }
}, ot = {
  class: "gdc-card-celda gdc-card-celda--ancho-1 gdc-card-celda--ocultas",
  "data-gdc-card-ocultas": ""
}, rt = { class: "gdc-card" }, st = { class: "gdc-card__body gdc-card__body--center" }, lt = { class: "gdc-ocultas__num" }, ct = { class: "gdc-ocultas__texto" }, it = {
  __name: "CardOcultas",
  props: {
    ocultas: { type: Array, required: !0 }
  },
  emits: ["abrir"],
  setup(e, { emit: n }) {
    const t = n;
    return (a, o) => (_(), C("div", ot, [
      b("div", rt, [
        o[1] || (o[1] = b("div", { class: "gdc-card__header" }, [
          b("span", { class: "gdc-card__titulo" }, "Cards ocultas")
        ], -1)),
        b("div", st, [
          b("b", lt, T(e.ocultas.length), 1),
          b("button", {
            type: "button",
            class: "gdc-btn gdc-btn--info",
            onClick: o[0] || (o[0] = (r) => t("abrir"))
          }, "Mostrar cards"),
          b("small", ct, T(e.ocultas.length === 1 ? "1 card que no se muestra" : `${e.ocultas.length} cards que no se muestran`), 1)
        ])
      ])
    ]));
  }
}, ut = { class: "gdc-tabs-bar" }, dt = ["data-tab", "aria-selected", "onClick", "onKeydown"], mt = { class: "gdc-tab__name" }, vt = ["aria-label", "onClick"], ft = { class: "gdc-tabs__filter" }, gt = ["value"], pt = 5, bt = {
  __name: "TabsBar",
  props: {
    pestanas: { type: Array, required: !0 },
    activa: { type: String, required: !0 },
    actualizando: { type: Boolean, default: !1 },
    filtro: { type: String, default: "" }
  },
  emits: [
    "update:filtro",
    "actualizar",
    "activar",
    "agregar",
    "renombrar",
    "mover",
    "reordenar",
    "eliminar"
  ],
  setup(e, { expose: n, emit: t }) {
    const a = e, o = t, r = D([]);
    ke(() => a.pestanas, (y) => {
      r.value = [...y];
    }, { immediate: !0 });
    const c = D(), s = D([]);
    function d(y, u, g) {
      const w = g === r.value.length - 1;
      s.value = [
        {
          label: "Actualizar todas las cards",
          icon: "⟳",
          disabled: u.id !== a.activa || a.actualizando,
          command: () => o("actualizar")
        },
        { separator: !0 },
        ...u.general ? [] : [{ label: "Renombrar", icon: "✎", command: () => o("renombrar", u.id) }],
        { label: "Mover a la izquierda", icon: "←", disabled: g === 0, command: () => o("mover", u.id, -1) },
        { label: "Mover a la derecha", icon: "→", disabled: w, command: () => o("mover", u.id, 1) },
        ...u.general ? [] : [
          { separator: !0 },
          { label: "Eliminar pestaña", icon: "🗑", command: () => o("eliminar", u.id) }
        ]
      ], c.value.open(y);
    }
    const v = D(null);
    let f = null, h = null, k = null;
    function p(y) {
      if (y.button > 0 || y.target.closest("button")) return;
      const u = y.target.closest("[data-tab]");
      u && (y.pointerType === "touch" && !y.target.closest(".gdc-tab__handle") || (f = u.dataset.tab, h = { x: y.clientX, y: y.clientY }));
    }
    function $(y) {
      var E, O, q, U;
      if (!f) return;
      if (!v.value) {
        if (Math.hypot(y.clientX - h.x, y.clientY - h.y) < pt) return;
        v.value = f, k = r.value.map((X) => X.id).join("|"), (O = (E = y.currentTarget).setPointerCapture) == null || O.call(E, y.pointerId);
      }
      const u = (U = (q = document.elementFromPoint(y.clientX, y.clientY)) == null ? void 0 : q.closest("[data-tab]")) == null ? void 0 : U.dataset.tab;
      if (!u || u === v.value) return;
      const g = r.value.findIndex((X) => X.id === v.value), w = r.value.findIndex((X) => X.id === u), [I] = r.value.splice(g, 1);
      r.value.splice(w, 0, I);
    }
    function S(y) {
      var g, w;
      if (f = null, !v.value) return;
      v.value = null, (w = (g = y.currentTarget).hasPointerCapture) != null && w.call(g, y.pointerId) && y.currentTarget.releasePointerCapture(y.pointerId);
      const u = r.value.map((I) => I.id);
      u.join("|") !== k && o("reordenar", u);
    }
    return n({ abrirMenu: d }), (y, u) => (_(), C("div", ut, [
      b("div", {
        class: "gdc-tabs-scroll",
        role: "tablist",
        "aria-label": "Pestañas del dashboard",
        onPointerdown: p,
        onPointermove: $,
        onPointerup: S,
        onPointercancel: S
      }, [
        (_(!0), C(V, null, H(r.value, (g, w) => (_(), C("div", {
          key: g.id,
          role: "tab",
          tabindex: "0",
          class: K(["gdc-tab", { "is-activa": g.id === e.activa, "is-arrastrada": g.id === v.value }]),
          "data-tab": g.id,
          "aria-selected": g.id === e.activa,
          onClick: (I) => o("activar", g.id),
          onKeydown: [
            $e(G((I) => o("activar", g.id), ["prevent"]), ["enter"]),
            $e(G((I) => o("activar", g.id), ["prevent"]), ["space"])
          ]
        }, [
          u[5] || (u[5] = b("span", {
            class: "gdc-tab__handle",
            "aria-hidden": "true"
          }, "⠿", -1)),
          b("span", mt, T(g.nombre), 1),
          b("button", {
            type: "button",
            class: "gdc-tab__menu",
            "aria-label": `Opciones de la pestaña ${g.nombre}`,
            title: "Opciones",
            onPointerdown: u[0] || (u[0] = G(() => {
            }, ["stop"])),
            onClick: G((I) => d(I, g, w), ["stop"])
          }, "⋯", 40, vt)
        ], 42, dt))), 128))
      ], 32),
      b("button", {
        type: "button",
        class: "gdc-tabs__add",
        "aria-label": "Agregar pestaña",
        title: "Agregar pestaña",
        onClick: u[1] || (u[1] = (g) => o("agregar"))
      }, "+"),
      b("div", ft, [
        u[6] || (u[6] = b("span", {
          class: "gdc-tabs__filter-icon",
          "aria-hidden": "true"
        }, "⌕", -1)),
        b("input", {
          value: e.filtro,
          type: "search",
          class: "gdc-tabs__filter-input",
          placeholder: "Filtrar cards",
          "aria-label": "Filtrar cards de todas las pestañas por título y subtítulo",
          onInput: u[2] || (u[2] = (g) => o("update:filtro", g.target.value)),
          onKeydown: u[3] || (u[3] = $e((g) => o("update:filtro", ""), ["esc"]))
        }, null, 40, gt),
        e.filtro ? (_(), C("button", {
          key: 0,
          type: "button",
          class: "gdc-tabs__filter-clear",
          "aria-label": "Limpiar filtro",
          title: "Limpiar filtro",
          onClick: u[4] || (u[4] = (g) => o("update:filtro", ""))
        }, "×")) : R("", !0)
      ]),
      ge(Xe, {
        ref_key: "menu",
        ref: c,
        items: s.value
      }, null, 8, ["items"])
    ]));
  }
}, Je = 2, z = "general", le = "Todas", Te = 2, ce = 40, Ze = [1, 2, 3, 4];
function ea(e) {
  const n = typeof e == "string" ? e : e == null ? void 0 : e.clave;
  if (typeof n != "string" || !n) return null;
  const t = { clave: n };
  Ze.includes(e == null ? void 0 : e.ancho) && (t.ancho = e.ancho), typeof (e == null ? void 0 : e.color) == "string" && e.color && (t.color = e.color);
  const a = ht(e == null ? void 0 : e.config);
  return a && (t.config = a), t;
}
const aa = (e) => typeof e == "string" || typeof e == "boolean" || Number.isFinite(e);
function ht(e) {
  if (!e || typeof e != "object" || Array.isArray(e)) return null;
  const n = Object.entries(e).filter(([, t]) => aa(t));
  return n.length ? Object.fromEntries(n) : null;
}
function we(e = [], n = []) {
  return { id: z, nombre: le, general: !0, cards: e, ocultas: n };
}
function j(e) {
  return String(e ?? "").normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").replace(/\s+/g, " ").trim().toLocaleLowerCase("es");
}
function _t(e, n) {
  var t;
  return (t = e.find((a) => a.clave === n)) == null ? void 0 : t.tipo;
}
function re(e, n) {
  const t = _t(e, n);
  return t == null || t === "NUMERO";
}
function Ae(e) {
  const n = [], t = (a) => {
    if (typeof a != "string") return;
    const o = a.trim();
    o && !n.some((r) => j(r) === j(o)) && n.push(o);
  };
  t(e == null ? void 0 : e.pestanaDefault), t(e == null ? void 0 : e.pestanaInicial);
  for (const a of (e == null ? void 0 : e.categorias) ?? []) t(a);
  return n;
}
function yt(e, n = null) {
  var c;
  const t = [], a = [], o = Object.entries(e ?? {}).filter(([, s]) => s && typeof s == "object").map(([s, d]) => ({ clave: s, ...ea(d) })), r = new Map((n ?? []).map((s, d) => [s.clave, d]));
  o.sort((s, d) => (r.get(s.clave) ?? Number.MAX_SAFE_INTEGER) - (r.get(d.clave) ?? Number.MAX_SAFE_INTEGER));
  for (const s of o)
    (c = e[s.clave]) != null && c.oculta ? a.push(s) : t.push(s);
  return {
    version: Je,
    activa: z,
    pestanas: [we(t, a)]
  };
}
function je(e, n = null) {
  const t = e && typeof e == "object" ? e : {}, a = Array.isArray(t.pestanas) ? t : yt(t, n), o = /* @__PURE__ */ new Set(), r = [];
  for (const f of a.pestanas) {
    if (!f || typeof f != "object" || typeof f.id != "string" || !f.id || o.has(f.id)) continue;
    const h = f.id === z, k = h ? le : typeof f.nombre == "string" ? f.nombre.trim().slice(0, ce).trim() : "";
    if (!k) continue;
    const p = /* @__PURE__ */ new Set(), $ = (u) => (Array.isArray(u) ? u : []).map(ea).filter((g) => !g || p.has(g.clave) ? !1 : (p.add(g.clave), !0)), S = $(f.cards), y = $(f.ocultas);
    o.add(f.id), r.push(h ? we(S, y) : { id: f.id, nombre: k, cards: S, ocultas: y });
  }
  const c = /* @__PURE__ */ new Set();
  c.add(j(le));
  const s = r.map((f) => {
    if (f.general) return f;
    let h = f.nombre;
    for (let k = 2; c.has(j(h)); k++) {
      const p = ` (${k})`;
      h = f.nombre.slice(0, ce - p.length).trim() + p;
    }
    return c.add(j(h)), h === f.nombre ? f : { ...f, nombre: h };
  });
  s.some((f) => f.id === z) || s.unshift(we());
  const d = s.some((f) => f.id === a.activa) ? a.activa : z, v = na(t);
  return { version: Je, activa: d, ...v ? { iniciales: v } : {}, pestanas: s };
}
function F(e, n) {
  return e.pestanas.find((t) => t.id === n) ?? null;
}
function fe(e) {
  return F(e, e.activa) ?? F(e, z);
}
function W(e, n) {
  return e.cards.some((t) => t.clave === n) || e.ocultas.some((t) => t.clave === n);
}
function ta(e, n) {
  return e.pestanas.filter((t) => W(t, n));
}
function Ct(e, n) {
  return e.pestanas.filter((t) => !W(t, n)).map((t) => ({ id: t.id, nombre: t.nombre }));
}
function $t(e, n, t) {
  const a = n.filter((c) => re(t, c.clave)), o = n.filter((c) => !re(t, c.clave));
  let r = 0;
  return e.cards.forEach((c, s) => {
    re(t, c.clave) && (r = s + 1);
  }), { ...e, cards: [...a, ...e.cards.slice(0, r), ...o, ...e.cards.slice(r)] };
}
function xt(e, n) {
  const t = "i_" + j(n).normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").replace(/[^a-z0-9]+/g, "_");
  let a = t;
  for (let o = 2; e.pestanas.some((r) => r.id === a); o++) a = `${t}_${o}`;
  return a;
}
function kt(e, n) {
  const t = j(n);
  return e.pestanas.find((a) => j(a.nombre) === t) ?? null;
}
function na(e) {
  return (e == null ? void 0 : e.iniciales) === !0 ? 1 : Number.isInteger(e == null ? void 0 : e.iniciales) && e.iniciales > 0 ? e.iniciales : 0;
}
function oa(e) {
  return (e ?? []).map((n) => typeof n == "string" ? { clave: n, tipo: "NUMERO" } : n);
}
function wt(e, n) {
  const t = oa(n), a = t.filter((s) => !e.pestanas.some((d) => W(d, s.clave)));
  if (!a.length) return e;
  const o = /* @__PURE__ */ new Map(), r = (s, d) => o.set(s, [...o.get(s) ?? [], { clave: d }]);
  for (const s of a) {
    r(z, s.clave);
    for (const d of Ae(s)) {
      const v = kt(e, d);
      v && v.id !== z && r(v.id, s.clave);
    }
  }
  let c = e;
  for (const [s, d] of o) c = B(c, s, (v) => $t(v, d, t));
  return c;
}
function At(e, n) {
  const t = na(e);
  if (t >= Te) return e;
  const a = oa(n), o = (v) => [...v.filter((f) => re(a, f.clave)), ...v.filter((f) => !re(a, f.clave))], r = (v, f) => {
    for (const h of [F(v, z), ...v.pestanas]) {
      if (h.cards.some((k) => k.clave === f)) return { e: h.cards.find((k) => k.clave === f), oculta: !1 };
      if (h.ocultas.some((k) => k.clave === f)) return { e: h.ocultas.find((k) => k.clave === f), oculta: !0 };
    }
    return { e: null, oculta: !1 };
  };
  let c = { ...e, iniciales: Te };
  if (t < 1) {
    const v = [];
    for (const f of a)
      for (const h of Ae(f))
        v.some((k) => j(k) === j(h)) || v.push(h);
    for (const f of v) {
      if (ie(c, f)) continue;
      const h = [], k = [];
      for (const p of a.filter(($) => Ae($).some((S) => j(S) === j(f)))) {
        const { e: $, oculta: S } = r(c, p.clave);
        (S ? k : h).push(ae($, p.clave));
      }
      !h.length && !k.length || (c = { ...c, pestanas: [...c.pestanas, { id: xt(c, f), nombre: f, cards: o(h), ocultas: k }] });
    }
  }
  const s = F(c, z), d = a.filter((v) => !W(s, v.clave)).map((v) => ae(r(c, v.clave).e, v.clave));
  return B(c, z, (v) => ({ ...v, cards: o([...v.cards, ...d]) }));
}
function ie(e, n, t = null) {
  const a = String(n ?? "").trim();
  return a ? a.length > ce ? `El nombre no puede pasar de ${ce} caracteres.` : j(a) === j(le) ? `"${le}" es el nombre de la pestaña fija.` : e.pestanas.some((o) => o.id !== t && j(o.nombre) === j(a)) ? "Ya hay una pestaña con ese nombre." : null : "El nombre es obligatorio.";
}
function B(e, n, t) {
  return { ...e, pestanas: e.pestanas.map((a) => a.id === n ? t(a) : a) };
}
function Ne(e, n) {
  const t = { ...e };
  return delete t[n], t;
}
function ue(e, n) {
  return e.cards.find((t) => t.clave === n) ?? e.ocultas.find((t) => t.clave === n) ?? null;
}
function Oe(e, n) {
  return { ...e, cards: e.cards.filter((t) => t.clave !== n), ocultas: e.ocultas.filter((t) => t.clave !== n) };
}
function ae(e, n) {
  return e ? e.config ? { ...e, config: { ...e.config } } : { ...e } : { clave: n };
}
function Mt(e, n = Math.random) {
  let t;
  do
    t = "p" + Math.floor(n() * 36 ** 6).toString(36).padStart(6, "0");
  while (e.pestanas.some((a) => a.id === t));
  return t;
}
function St(e, n) {
  return F(e, n) ? { ...e, activa: n } : e;
}
function Ve(e, n, t) {
  return B(e, n, (a) => {
    const o = new Set(t), r = new Map(a.cards.map((d) => [d.clave, d]));
    let c = 0;
    const s = a.cards.map((d) => o.has(d.clave) ? r.get(t[c++]) ?? d : d);
    return { ...a, cards: s };
  });
}
function Et(e, n, t, a) {
  return B(e, n, (o) => ({
    ...o,
    cards: o.cards.map((r) => {
      if (r.clave !== t) return r;
      const c = Ne(r, "ancho");
      return Ze.includes(a) ? { ...c, ancho: a } : c;
    })
  }));
}
function It(e, n, t, a) {
  return B(e, n, (o) => ({
    ...o,
    cards: o.cards.map((r) => {
      if (r.clave !== t) return r;
      const c = Ne(r, "color");
      return typeof a == "string" && a ? { ...c, color: a } : c;
    })
  }));
}
function Nt(e, n, t, a, o) {
  var v, f;
  const r = F(e, n), c = r && ue(r, t);
  if (!c) return e;
  const s = o == null;
  if (!s && !aa(o) || (s ? ((v = c.config) == null ? void 0 : v[a]) === void 0 : ((f = c.config) == null ? void 0 : f[a]) === o)) return e;
  const d = (h) => {
    if (h.clave !== t) return h;
    const k = { ...h.config, [a]: o };
    return s && delete k[a], Object.keys(k).length ? { ...h, config: k } : Ne(h, "config");
  };
  return B(e, n, (h) => ({ ...h, cards: h.cards.map(d), ocultas: h.ocultas.map(d) }));
}
function Ot(e, n, t) {
  return B(e, n, (a) => {
    const o = a.cards.find((r) => r.clave === t);
    return o ? { ...a, cards: a.cards.filter((r) => r !== o), ocultas: [...a.ocultas, o] } : a;
  });
}
function Dt(e, n, t) {
  return B(e, n, (a) => {
    const o = t.map((r) => a.ocultas.find((c) => c.clave === r)).filter(Boolean);
    return { ...a, cards: [...a.cards, ...o], ocultas: a.ocultas.filter((r) => !o.includes(r)) };
  });
}
function zt(e, n, t = [], a = Mt(e)) {
  if (ie(e, n)) return e;
  const o = fe(e), r = [], c = /* @__PURE__ */ new Set();
  for (const { clave: d, accion: v } of t) {
    if (r.some((h) => h.clave === d)) continue;
    const f = ue(o, d);
    if (v === "mover" && f)
      r.push(ae(f, d)), c.add(d);
    else if (v === "mover" || v === "copiar") {
      const h = f ?? e.pestanas.map((k) => ue(k, d)).find(Boolean);
      r.push(ae(h, d));
    }
  }
  let s = o.id === z ? e : B(e, o.id, (d) => [...c].reduce(Oe, d));
  return s = { ...s, pestanas: [...s.pestanas, { id: a, nombre: String(n).trim(), cards: r, ocultas: [] }] }, St(s, a);
}
function Pt(e, n, t) {
  return n === z || ie(e, t, n) ? e : B(e, n, (a) => ({ ...a, nombre: String(t).trim() }));
}
function ra(e, n) {
  const t = new Map(e.pestanas.map((r) => [r.id, r])), a = n.map((r) => t.get(r)).filter(Boolean), o = e.pestanas.filter((r) => !a.includes(r));
  return { ...e, pestanas: [...a, ...o] };
}
function Lt(e, n, t) {
  const a = e.pestanas.map((c) => c.id), o = a.indexOf(n), r = o + t;
  return o === -1 || r < 0 || r >= a.length ? e : (a.splice(o, 1), a.splice(r, 0, n), ra(e, a));
}
function Rt(e, n) {
  const t = F(e, n);
  if (!t || n === z) return e;
  const a = F(e, z), o = t.cards.filter((s) => !W(a, s.clave)), r = t.ocultas.filter((s) => !W(a, s.clave)), c = B(e, z, (s) => ({
    ...s,
    cards: [...s.cards, ...o],
    ocultas: [...s.ocultas, ...r]
  }));
  return {
    ...c,
    activa: c.activa === n ? z : c.activa,
    pestanas: c.pestanas.filter((s) => s.id !== n)
  };
}
function Tt(e, n, t, a) {
  if (n === z) return e;
  const o = F(e, n), r = F(e, t), c = o && ue(o, a);
  if (!c || !r || W(r, a)) return e;
  const s = B(e, n, (d) => Oe(d, a));
  return B(s, t, (d) => ({ ...d, cards: [...d.cards, ae(c, a)] }));
}
function jt(e, n, t, a) {
  const o = F(e, n), r = F(e, t);
  if (!o || !r || W(r, a)) return e;
  const c = ue(o, a);
  return c ? B(e, t, (s) => ({ ...s, cards: [...s.cards, ae(c, a)] })) : e;
}
function Vt(e, n, t) {
  return n === z || ta(e, t).filter((a) => a.id !== n).length === 0 ? e : B(e, n, (a) => Oe(a, t));
}
const Bt = {
  class: "gdc-form__label",
  for: "gdc-tab-nombre"
}, Ft = ["maxlength"], qt = {
  key: 0,
  class: "gdc-form__error"
}, Gt = { class: "gdc-form__row-label" }, Ut = { class: "gdc-form__choices" }, Xt = ["onUpdate:modelValue", "name", "value"], Ht = { class: "gdc-form__footer" }, Yt = ["disabled"], Be = {
  __name: "TabFormModal",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(e) {
    const n = e, t = n.parametros.modelo, a = n.parametros.cards ?? [], o = n.parametros.modo ?? "alta", r = D(!1), c = L(() => n.parametros.validar(t.nombre)), s = { label: "No incluir", value: "no" }, d = { label: "Mover", value: "mover" }, v = { label: "Copiar", value: "copiar" };
    function f(p) {
      return p.enActiva ? [s, d, v] : [s, v];
    }
    function h() {
      var p, $;
      ($ = (p = n.parametros).cerrar) == null || $.call(p);
    }
    function k() {
      var $, S;
      if (r.value = !0, c.value) return;
      const p = a.map((y) => ({ clave: y.clave, accion: t.elecciones[y.clave] })).filter((y) => y.accion === "mover" || y.accion === "copiar");
      (S = ($ = n.parametros).onGuardar) == null || S.call($, { nombre: t.nombre, elecciones: p }), h();
    }
    return Se(() => {
      t.nombre && (r.value = !0);
    }), (p, $) => (_(), C("form", {
      class: "gdc-form",
      onSubmit: G(k, ["prevent"])
    }, [
      b("label", Bt, [
        $[2] || ($[2] = b("b", null, "Nombre", -1)),
        se(b("input", {
          id: "gdc-tab-nombre",
          "onUpdate:modelValue": $[0] || ($[0] = (S) => P(t).nombre = S),
          class: K(["gdc-form__input", { "is-invalid": r.value && !!c.value }]),
          maxlength: P(ce),
          autocomplete: "off",
          autofocus: "",
          onBlur: $[1] || ($[1] = (S) => r.value = !0)
        }, null, 42, Ft), [
          [ka, P(t).nombre]
        ]),
        r.value && c.value ? (_(), C("small", qt, T(c.value), 1)) : R("", !0)
      ]),
      P(a).length ? (_(), C(V, { key: 0 }, [
        $[3] || ($[3] = b("div", { class: "gdc-form__hint" }, [
          b("b", null, "Cards"),
          b("small", null, ' "Mover" la saca de la pestaña en la que estás; "Copiar" la deja donde está. Las cards que no están en esta pestaña sólo se pueden copiar, y desde "Todas" también: esa pestaña tiene todas. ')
        ], -1)),
        (_(!0), C(V, null, H(P(a), (S) => (_(), C("div", {
          key: S.clave,
          class: "gdc-form__row"
        }, [
          b("span", Gt, T(S.titulo), 1),
          b("span", Ut, [
            (_(!0), C(V, null, H(f(S), (y) => (_(), C("label", {
              key: y.value,
              class: "gdc-form__choice"
            }, [
              se(b("input", {
                "onUpdate:modelValue": (u) => P(t).elecciones[S.clave] = u,
                type: "radio",
                name: `gdc-eleccion-${S.clave}`,
                value: y.value
              }, null, 8, Xt), [
                [wa, P(t).elecciones[S.clave]]
              ]),
              qe(" " + T(y.label), 1)
            ]))), 128))
          ])
        ]))), 128))
      ], 64)) : R("", !0),
      b("div", Ht, [
        b("button", {
          type: "button",
          class: "gdc-btn gdc-btn--secondary",
          onClick: h
        }, "Cancelar"),
        b("button", {
          type: "submit",
          class: "gdc-btn gdc-btn--success",
          disabled: !!c.value
        }, T(P(o) === "renombrar" ? "Guardar" : "Crear"), 9, Yt)
      ])
    ], 32));
  }
}, Kt = { class: "gdc-form" }, Qt = { class: "gdc-form__check gdc-form__check--all" }, Wt = ["checked"], Jt = ["value"], Zt = { class: "gdc-form__footer" }, en = ["disabled"], an = {
  __name: "SelectorCardsOcultas",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(e) {
    const n = e, t = n.parametros.ocultas ?? [], a = D([]), o = L(() => t.length > 0 && a.value.length === t.length);
    function r(d) {
      a.value = d ? t.map((v) => v.clave) : [];
    }
    function c() {
      var d, v;
      (v = (d = n.parametros).cerrar) == null || v.call(d);
    }
    function s() {
      var d, v;
      (v = (d = n.parametros).onMostrar) == null || v.call(d, [...a.value]), c();
    }
    return (d, v) => (_(), C("div", Kt, [
      b("label", Qt, [
        b("input", {
          type: "checkbox",
          checked: o.value,
          onChange: v[0] || (v[0] = (f) => r(f.target.checked))
        }, null, 40, Wt),
        v[2] || (v[2] = b("b", null, "Seleccionar todas", -1))
      ]),
      (_(!0), C(V, null, H(P(t), (f) => (_(), C("div", {
        key: f.clave,
        class: "gdc-form__check"
      }, [
        se(b("input", {
          "onUpdate:modelValue": v[1] || (v[1] = (h) => a.value = h),
          type: "checkbox",
          value: f.clave
        }, null, 8, Jt), [
          [Aa, a.value]
        ]),
        b("span", null, T(f.titulo), 1)
      ]))), 128)),
      b("div", Zt, [
        b("button", {
          type: "button",
          class: "gdc-btn gdc-btn--secondary",
          onClick: c
        }, "Cancelar"),
        b("button", {
          type: "button",
          class: "gdc-btn gdc-btn--info",
          disabled: !a.value.length,
          onClick: s
        }, " Mostrar ", 8, en)
      ])
    ]));
  }
}, tn = ["aria-label"], nn = { class: "gdc-dialog__header" }, on = { class: "gdc-dialog__title" }, rn = { class: "gdc-dialog__body" }, sn = {
  __name: "InternalDialog",
  props: {
    dialogo: { type: Object, required: !0 }
  },
  emits: ["cerrar"],
  setup(e, { emit: n }) {
    const t = n;
    function a(o) {
      o.key === "Escape" && t("cerrar");
    }
    return Me(() => document.addEventListener("keydown", a)), te(() => document.removeEventListener("keydown", a)), (o, r) => (_(), J(Fe, { to: "body" }, [
      b("div", {
        class: "gdc-dialog-overlay",
        role: "presentation",
        onPointerdown: r[1] || (r[1] = G((c) => t("cerrar"), ["self"]))
      }, [
        b("div", {
          class: "gdc-dialog",
          role: "dialog",
          "aria-modal": "true",
          "aria-label": e.dialogo.titulo
        }, [
          b("div", nn, [
            b("h3", on, T(e.dialogo.titulo), 1),
            b("button", {
              type: "button",
              class: "gdc-dialog__close",
              "aria-label": "Cerrar",
              onClick: r[0] || (r[0] = (c) => t("cerrar"))
            }, "×")
          ]),
          b("div", rn, [
            (_(), J(Ue(e.dialogo.componente), {
              parametros: e.dialogo.props
            }, null, 8, ["parametros"]))
          ])
        ], 8, tn)
      ], 32)
    ]));
  }
}, sa = Symbol("dashboard-cards-context");
function ln(e) {
  Z(sa, e || {});
}
function Sn() {
  const e = Q(sa, null);
  return e || console.warn(
    '[vue-greenborn-dashboard-cards] No se encontró contexto. Usar provideDashboardCardsContext() o la prop "contexto" de DashboardCardsGrid.'
  ), e || {};
}
function cn({ prefijo: e = "gdc:", almacen: n } = {}) {
  const t = () => n ?? globalThis.localStorage;
  return {
    async cargar(a) {
      try {
        return JSON.parse(t().getItem(e + a));
      } catch {
        return null;
      }
    },
    async guardar(a, o) {
      t().setItem(e + a, JSON.stringify(o));
    }
  };
}
const un = {
  key: 0,
  class: "gdc-grid-wrapper"
}, dn = ["data-grupo"], mn = { class: "gdc-grupo__nombre" }, vn = ["onClick"], fn = {
  key: 1,
  class: "gdc-pestana-vacia"
}, gn = {
  key: 2,
  class: "gdc-pestana-vacia"
}, En = {
  __name: "DashboardCardsGrid",
  props: {
    cards: { type: Array, default: () => [] },
    contexto: { type: Object, default: () => ({}) },
    preferenciasClave: { type: String, default: "dashboard_cards" },
    colores: { type: Array, default: null },
    // 'localStorage' guarda en el navegador si el contexto no trae `preferencias`.
    almacenamiento: { type: String, default: null, validator: (e) => e === null || e === "localStorage" }
  },
  emits: ["preferencia-cambiada"],
  setup(e, { expose: n, emit: t }) {
    const a = e, o = t;
    ln(a.contexto);
    const r = L(() => a.contexto || {}), c = L(() => a.colores || r.value.colores || be), s = /* @__PURE__ */ new Map();
    function d(l) {
      const m = l.componente;
      return m == null ? null : typeof m == "function" ? (s.has(l.clave) || s.set(l.clave, Re(Ea(m))), s.get(l.clave)) : (s.has(l.clave) || s.set(l.clave, Re(m)), s.get(l.clave));
    }
    function v(l) {
      return l.permiso ? typeof r.value.tienePermiso != "function" || r.value.tienePermiso(l.permiso) : !0;
    }
    const f = L(() => {
      const l = [];
      for (const m of a.cards) {
        if (!(m != null && m.clave) || !v(m)) continue;
        const i = d(m);
        if (!i) {
          console.warn("[vue-greenborn-dashboard-cards] card sin componente", m.clave);
          continue;
        }
        l.push({ ...m, componenteVue: i });
      }
      return l;
    });
    let h;
    const k = D(!1), p = D(je(null)), $ = D([]);
    function S() {
      const l = f.value;
      p.value = At(wt(je(h, l), l), l);
    }
    function y(l, m) {
      return {
        clave: l.clave,
        titulo: l.titulo,
        componenteVue: l.componenteVue,
        props: l.props,
        menuItems: l.menuItems,
        ancho: m.ancho ?? l.anchoDefault ?? 1,
        anchoElegido: m.ancho != null,
        color: m.color ?? null,
        config: m.config ?? null
      };
    }
    function u() {
      const l = new Map(f.value.map((i) => [i.clave, i])), m = fe(p.value);
      $.value = m.cards.filter((i) => l.has(i.clave)).map((i) => ({ ...y(l.get(i.clave), i), pestana: m.id }));
    }
    ke(f, S, { immediate: !0 }), ke(p, u, { immediate: !0 });
    const g = L(() => p.value.pestanas.map((l) => ({ id: l.id, nombre: l.nombre, general: !!l.general }))), w = a.almacenamiento === "localStorage" ? cn() : null, I = () => r.value.preferencias ?? w;
    Me(async () => {
      const l = I();
      try {
        h = typeof (l == null ? void 0 : l.cargar) == "function" ? await l.cargar(a.preferenciasClave) : null;
      } catch (m) {
        console.warn("[vue-greenborn-dashboard-cards] Error cargando preferencias de cards:", m), h = null;
      } finally {
        S(), k.value = !0;
      }
    });
    function E() {
      if (!k.value) return;
      const l = p.value;
      o("preferencia-cambiada", l);
      const m = I();
      typeof (m == null ? void 0 : m.guardar) == "function" && Promise.resolve(m.guardar(a.preferenciasClave, l)).catch((i) => {
        console.warn("[vue-greenborn-dashboard-cards] Error guardando preferencias de cards:", i);
      });
    }
    function O(l) {
      !l || l === p.value || (p.value = l, E());
    }
    const q = D("");
    Z(Ee, q);
    const U = L(() => q.value.trim() !== ""), X = ee(/* @__PURE__ */ new Map());
    Z(Ye, X);
    const la = L(() => ![...X.values()].some(Boolean)), he = L(() => {
      if (!U.value) return $.value;
      const l = new Map(f.value.map((x) => [x.clave, x])), m = /* @__PURE__ */ new Set(), i = [], M = [...p.value.pestanas.filter((x) => !x.general), ...p.value.pestanas.filter((x) => x.general)];
      for (const x of M) {
        const N = x.cards.filter((A) => l.has(A.clave) && !m.has(A.clave));
        if (N.length) {
          i.push({ grupo: x.id, nombre: x.nombre, claves: N.map((A) => A.clave) });
          for (const A of N)
            m.add(A.clave), i.push({ ...y(l.get(A.clave), A), pestana: x.id });
        }
      }
      return i;
    }), De = L(() => {
      const l = /* @__PURE__ */ new Map(), m = he.value.filter((i) => !i.grupo);
      return m.forEach((i, M) => l.set(i.clave, { primera: M === 0, ultima: M === m.length - 1 })), l;
    });
    function ca(l) {
      const m = he.value.find((i) => i.grupo === l);
      return !!(m != null && m.claves.some((i) => X.get(i)));
    }
    function ia(l) {
      q.value = "", _e(l);
    }
    function _e(l) {
      q.value = "", l !== p.value.activa && O({ ...p.value, activa: l });
    }
    function ua(l, m) {
      O(Lt(p.value, l, m));
    }
    function da(l) {
      O(ra(p.value, l));
    }
    const ne = D(null);
    function ye(l, m, i, M) {
      let x = () => {
      };
      const N = { ...i, cerrar: () => x() };
      if (typeof r.value.abrirModal == "function") {
        const A = r.value.abrirModal(l, m, N, M);
        x = () => {
          typeof (A == null ? void 0 : A.cerrar) == "function" ? A.cerrar() : typeof r.value.cerrarModal == "function" && (A == null ? void 0 : A.code) != null && r.value.cerrarModal(A.code);
        };
      } else
        ne.value = { componente: l, titulo: m, props: N, opciones: M }, x = () => {
          ne.value = null;
        };
    }
    function ma() {
      const l = fe(p.value), m = (x) => !l.general && (l.cards.some((N) => N.clave === x) || l.ocultas.some((N) => N.clave === x)), i = f.value.map((x) => ({ clave: x.clave, titulo: x.titulo, enActiva: m(x.clave) })), M = ee({ nombre: "", elecciones: Object.fromEntries(i.map((x) => [x.clave, "no"])) });
      ye(Be, "Nueva pestaña", {
        modelo: M,
        cards: i,
        modo: "alta",
        validar: (x) => ie(p.value, x),
        onGuardar: ({ nombre: x, elecciones: N }) => O(zt(p.value, x, N))
      }, { size: "md" });
    }
    function va(l) {
      const m = F(p.value, l);
      if (!m || m.general) return;
      const i = ee({ nombre: m.nombre });
      ye(Be, "Renombrar pestaña", {
        modelo: i,
        modo: "renombrar",
        validar: (M) => ie(p.value, M, l),
        onGuardar: ({ nombre: M }) => O(Pt(p.value, l, M))
      }, { size: "sm" });
    }
    function fa(l) {
      const m = F(p.value, l);
      if (!m || m.general) return;
      const i = () => O(Rt(p.value, l)), M = `Se eliminará la pestaña "${m.nombre}". Sus cards siguen en "Todas". ¿Desea continuar?`;
      typeof r.value.confirmar == "function" ? r.value.confirmar({
        title: "Eliminar pestaña",
        text: M,
        confirmLabel: "Eliminar",
        onConfirm: i
      }) : typeof window < "u" && window.confirm(M) && i();
    }
    const de = L(() => {
      const l = new Set(fe(p.value).ocultas.map((m) => m.clave));
      return f.value.filter((m) => l.has(m.clave)).map((m) => ({ clave: m.clave, titulo: m.titulo }));
    });
    function ga() {
      const l = de.value;
      ye(an, "Cards ocultas", {
        ocultas: l,
        onMostrar: (m) => O(Dt(p.value, p.value.activa, m))
      }, { size: "sm" });
    }
    const Ce = /* @__PURE__ */ new Map();
    function pa(l, m) {
      m ? Ce.set(l, m) : Ce.delete(l);
    }
    const oe = D(null);
    async function ze() {
      if (oe.value !== null) return;
      const l = p.value.activa;
      try {
        for (const m of $.value.map((i) => i.clave)) {
          if (p.value.activa !== l) break;
          await Ie(async () => {
            const i = Ce.get(m);
            i && (oe.value = m, await i.refrescar());
          }, { vigente: () => p.value.activa === l });
        }
      } finally {
        oe.value = null;
      }
    }
    const Y = D(null);
    let Pe = null;
    function ba(l, m) {
      var i, M;
      return ((M = (i = document.elementFromPoint(l, m)) == null ? void 0 : i.closest("[data-card]")) == null ? void 0 : M.dataset.card) ?? null;
    }
    function ha(l) {
      var i, M, x;
      const m = l.target.closest(".gdc-card__handle");
      U.value || !m || l.target.closest("button") || l.button > 0 || (Y.value = ((i = m.closest("[data-card]")) == null ? void 0 : i.dataset.card) ?? null, Y.value && (Pe = $.value.map((N) => N.clave).join("|"), (x = (M = l.currentTarget).setPointerCapture) == null || x.call(M, l.pointerId), l.preventDefault()));
    }
    function _a(l) {
      if (!Y.value) return;
      const m = ba(l.clientX, l.clientY);
      if (!m || m === Y.value) return;
      const i = $.value.findIndex((N) => N.clave === Y.value), M = $.value.findIndex((N) => N.clave === m);
      if (i === -1 || M === -1) return;
      const [x] = $.value.splice(i, 1);
      $.value.splice(M, 0, x);
    }
    function Le(l) {
      var i, M;
      if (!Y.value) return;
      Y.value = null, (M = (i = l.currentTarget).hasPointerCapture) != null && M.call(i, l.pointerId) && l.currentTarget.releasePointerCapture(l.pointerId);
      const m = $.value.map((x) => x.clave);
      m.join("|") !== Pe && O(Ve(p.value, p.value.activa, m));
    }
    function ya(l, m) {
      const i = $.value.map((N) => N.clave), M = i.indexOf(l.clave), x = M + m;
      x < 0 || x >= i.length || (i.splice(M, 1), i.splice(x, 0, l.clave), O(Ve(p.value, p.value.activa, i)));
    }
    return n({ actualizarTodas: ze, activar: _e }), (l, m) => f.value.length ? (_(), C("div", un, [
      ge(bt, {
        filtro: q.value,
        "onUpdate:filtro": m[0] || (m[0] = (i) => q.value = i),
        pestanas: g.value,
        activa: p.value.activa,
        actualizando: oe.value !== null,
        onActualizar: ze,
        onActivar: _e,
        onAgregar: ma,
        onRenombrar: va,
        onMover: ua,
        onReordenar: da,
        onEliminar: fa
      }, null, 8, ["filtro", "pestanas", "activa", "actualizando"]),
      b("div", {
        class: "gdc-grid",
        onPointerdown: ha,
        onPointermove: _a,
        onPointerup: Le,
        onPointercancel: Le
      }, [
        (_(!0), C(V, null, H(he.value, (i, M) => {
          var x, N;
          return _(), C(V, {
            key: i.grupo ? "grupo_" + i.grupo : i.pestana + "/" + i.clave
          }, [
            i.grupo ? se((_(), C("div", {
              key: 0,
              class: "gdc-grupo",
              "data-grupo": i.grupo
            }, [
              m[2] || (m[2] = b("span", {
                class: "gdc-grupo__icono",
                "aria-hidden": "true"
              }, "▸", -1)),
              b("span", mn, T(i.nombre), 1),
              b("button", {
                type: "button",
                class: "gdc-btn gdc-btn--secondary gdc-btn--sm",
                onClick: (A) => ia(i.grupo)
              }, " Ir a la pestaña ", 8, vn)
            ], 8, dn)), [
              [Ge, ca(i.grupo)]
            ]) : (_(), J(nt, {
              key: 1,
              ref_for: !0,
              ref: (A) => pa(i.clave, A),
              clave: i.clave,
              titulo: i.titulo,
              ancho: i.ancho,
              "ancho-elegido": i.anchoElegido,
              color: i.color,
              primera: U.value || ((x = De.value.get(i.clave)) == null ? void 0 : x.primera),
              ultima: U.value || ((N = De.value.get(i.clave)) == null ? void 0 : N.ultima),
              destinos: P(Ct)(p.value, i.clave),
              "en-otras": i.pestana !== P(z) && P(ta)(p.value, i.clave).length > 1,
              "puede-mover": i.pestana !== P(z),
              actualizando: i.clave === oe.value,
              colores: c.value,
              "menu-items": i.menuItems,
              config: i.config,
              onCambiarConfig: (A, Ca) => O(P(Nt)(p.value, i.pestana, i.clave, A, Ca)),
              class: K({ "gdc-card-celda--arrastrada": i.clave === Y.value }),
              onCambiarAncho: (A) => O(P(Et)(p.value, i.pestana, i.clave, A)),
              onCambiarColor: (A) => O(P(It)(p.value, i.pestana, i.clave, A)),
              onMover: (A) => ya(i, A),
              onMoverA: (A) => O(P(Tt)(p.value, i.pestana, A, i.clave)),
              onCopiarA: (A) => O(P(jt)(p.value, i.pestana, A, i.clave)),
              onQuitar: (A) => O(P(Vt)(p.value, i.pestana, i.clave)),
              onOcultar: (A) => O(P(Ot)(p.value, i.pestana, i.clave))
            }, {
              default: Ma(() => [
                k.value ? (_(), J(Ue(i.componenteVue), Sa({
                  key: 0,
                  ref_for: !0
                }, i.props || {}), null, 16)) : R("", !0)
              ]),
              _: 2
            }, 1032, ["clave", "titulo", "ancho", "ancho-elegido", "color", "primera", "ultima", "destinos", "en-otras", "puede-mover", "actualizando", "colores", "menu-items", "config", "onCambiarConfig", "class", "onCambiarAncho", "onCambiarColor", "onMover", "onMoverA", "onCopiarA", "onQuitar", "onOcultar"]))
          ], 64);
        }), 128)),
        de.value.length && !U.value ? (_(), J(it, {
          key: 0,
          ocultas: de.value,
          onAbrir: ga
        }, null, 8, ["ocultas"])) : R("", !0),
        U.value && la.value ? (_(), C("div", fn, " Ninguna card de ninguna pestaña tiene «" + T(q.value.trim()) + "» en el título o el subtítulo. ", 1)) : R("", !0),
        !U.value && !$.value.length && !de.value.length ? (_(), C("div", gn, ' Esta pestaña no tiene cards. Se suman desde el engranaje de una card, con "Copiar a pestaña…" o "Mover a pestaña…". ')) : R("", !0)
      ], 32),
      ne.value ? (_(), J(sn, {
        key: 0,
        dialogo: ne.value,
        onCerrar: m[1] || (m[1] = (i) => ne.value = null)
      }, null, 8, ["dialogo"])) : R("", !0)
    ])) : R("", !0);
  }
}, pn = (e, n) => {
  const t = e.__vccOpts || e;
  for (const [a, o] of n)
    t[a] = o;
  return t;
}, bn = ["width", "height", "viewBox", "aria-label"], hn = ["d", "fill"], _n = ["d", "stroke"], yn = ["cx", "cy", "r", "fill"], Cn = {
  __name: "Sparkline",
  props: {
    valores: { type: Array, default: () => [] },
    min: { type: Number, default: 0 },
    max: { type: Number, default: null },
    color: { type: String, default: "#0d6efd" },
    alto: { type: Number, default: 40 },
    ancho: { type: Number, default: 120 },
    relleno: { type: Boolean, default: !0 },
    etiqueta: { type: String, default: "Tendencia" },
    // Array paralelo a `valores`: posiciones (truthy) donde resaltar el punto con un círculo,
    // por ejemplo donde se disparó una alarma/notificación en esa muestra.
    marcadores: { type: Array, default: () => [] },
    colorMarcador: { type: String, default: "#dc3545" },
    radioMarcador: { type: Number, default: 3 }
  },
  setup(e) {
    const n = e, t = L(() => {
      const c = n.valores;
      if (!c.length) return [];
      const s = n.max !== null ? n.max : Math.max(...c, n.min), d = Math.max(s - n.min, 1e-6), v = c.length > 1 ? n.ancho / (c.length - 1) : n.ancho;
      return c.map((f, h) => {
        const k = c.length > 1 ? h * v : 0, p = Math.min(Math.max((f - n.min) / d, 0), 1), $ = n.alto - p * n.alto;
        return [k, $];
      });
    }), a = L(() => t.value.length ? t.value.map(([c, s], d) => `${d === 0 ? "M" : "L"}${c.toFixed(2)},${s.toFixed(2)}`).join(" ") : ""), o = L(() => n.marcadores.length ? t.value.filter((c, s) => n.marcadores[s]) : []), r = L(() => {
      if (!t.value.length) return "";
      const c = t.value[t.value.length - 1], s = t.value[0];
      return `${a.value} L${c[0].toFixed(2)},${n.alto} L${s[0].toFixed(2)},${n.alto} Z`;
    });
    return (c, s) => (_(), C("svg", {
      width: e.ancho,
      height: e.alto,
      viewBox: `0 0 ${e.ancho} ${e.alto}`,
      role: "img",
      "aria-label": e.etiqueta,
      class: "gdc-sparkline"
    }, [
      b("title", null, T(e.etiqueta), 1),
      e.relleno && r.value ? (_(), C("path", {
        key: 0,
        d: r.value,
        class: "gdc-sparkline__area",
        fill: e.color
      }, null, 8, hn)) : R("", !0),
      b("path", {
        d: a.value,
        class: "gdc-sparkline__line",
        stroke: e.color,
        fill: "none"
      }, null, 8, _n),
      (_(!0), C(V, null, H(o.value, (d, v) => (_(), C("circle", {
        key: v,
        cx: d[0],
        cy: d[1],
        r: e.radioMarcador,
        fill: e.colorMarcador,
        class: "gdc-sparkline__marcador"
      }, null, 8, yn))), 128))
    ], 8, bn));
  }
}, In = /* @__PURE__ */ pn(Cn, [["__scopeId", "data-v-9a60a4be"]]);
function Nn(e = []) {
  const n = ee([...e]);
  function t(o) {
    n.push(o);
  }
  function a() {
    return n;
  }
  return { cards: n, registrar: t, listar: a };
}
const $n = "dashboard_cards";
function On(e, n = $n) {
  const t = ee({});
  let a = !1;
  async function o() {
    if (!e || typeof e.cargar != "function") {
      a = !0;
      return;
    }
    try {
      const d = await e.cargar(n);
      d && typeof d == "object" && Object.assign(t, d);
    } catch (d) {
      console.warn("[vue-greenborn-dashboard-cards] Error cargando preferencias de cards:", d);
    } finally {
      a = !0;
    }
  }
  function r() {
    !e || typeof e.guardar != "function" || e.guardar(n, { ...t }).catch((d) => {
      console.warn("[vue-greenborn-dashboard-cards] Error guardando preferencias de cards:", d);
    });
  }
  function c(d, v) {
    t[d] = { ...t[d] || {}, ...v }, r();
  }
  function s(d) {
    return t[d] || {};
  }
  return { overrides: t, cargar: o, setOverride: c, getOverride: s, estaCargado: () => a };
}
export {
  Ye as CLAVE_COINCIDENCIAS,
  Ke as CLAVE_CONFIG_CARD,
  We as CLAVE_ELEMENTO_CARD,
  Ee as CLAVE_FILTRO,
  Qe as CLAVE_REFRESCO,
  He as CLAVE_TEXTOS_CARD,
  be as COLORES_CARDS,
  it as CardOcultas,
  Xe as ContextMenu,
  sa as DASHBOARD_CARDS_CONTEXT_KEY,
  nt as DashboardCard,
  En as DashboardCardsGrid,
  z as ID_GENERAL,
  Te as INICIALES,
  sn as InternalDialog,
  ce as MAX_NOMBRE,
  le as NOMBRE_GENERAL,
  an as SelectorCardsOcultas,
  In as Sparkline,
  Be as TabFormModal,
  bt as TabsBar,
  Ua as TextoResaltado,
  Je as VERSION,
  fe as activa,
  St as activar,
  wt as addNewCards,
  zt as agregarPestana,
  Et as cambiarAncho,
  It as cambiarColor,
  Nt as cambiarConfig,
  Ba as coincide,
  Xa as colorDe,
  At as conIniciales,
  wt as conNuevas,
  jt as copiarCard,
  cn as crearAdaptadorLocalStorage,
  Nn as createCardRegistry,
  En as default,
  Ct as destinos,
  Rt as eliminarPestana,
  Ie as encolar,
  An as enqueue,
  At as ensureInitialTabs,
  ie as errorDeNombre,
  je as leer,
  Dt as mostrar,
  Ct as moveTargets,
  Tt as moverCard,
  Lt as moverPestana,
  pe as normalizar,
  Mt as nuevoId,
  Ot as ocultar,
  Fa as partes,
  F as pestana,
  ta as pestanasCon,
  Ae as pestanasInicialesDe,
  ln as provideDashboardCardsContext,
  Vt as quitarCard,
  wn as registerRefresh,
  Pt as renombrar,
  Ve as reordenarCards,
  ra as reordenarPestanas,
  ta as tabsWithCard,
  Qa as usarCola,
  Ha as usarRefresco,
  kn as useCardConfig,
  On as useCardPreferences,
  Sn as useDashboardCardsContext,
  Mn as useQueryQueue
};
//# sourceMappingURL=vue-greenborn-dashboard-cards.js.map
