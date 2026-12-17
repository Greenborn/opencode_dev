import { ref as O, onMounted as Ee, onBeforeUnmount as te, openBlock as b, createBlock as Y, Teleport as Xe, createElementBlock as _, withModifiers as G, normalizeStyle as ve, Fragment as B, renderList as H, createElementVNode as y, normalizeClass as K, toDisplayString as T, createCommentVNode as D, nextTick as Sa, inject as Q, computed as R, watchEffect as Ne, createTextVNode as He, reactive as ee, provide as J, withDirectives as le, createVNode as we, renderSlot as Ea, vShow as Ye, watch as Ae, withKeys as xe, unref as L, vModelText as Na, vModelRadio as Pa, vModelCheckbox as Ia, resolveDynamicComponent as Ke, withCtx as Oa, mergeProps as Da, markRaw as je, defineAsyncComponent as za } from "vue";
const La = {
  key: 0,
  class: "gdc-menu__sep",
  role: "separator"
}, Ra = {
  key: 1,
  class: "gdc-menu__item-wrap"
}, Ta = ["disabled", "onClick", "onMouseenter"], ja = {
  key: 1,
  class: "gdc-menu__icon",
  "aria-hidden": "true"
}, Ba = { class: "gdc-menu__label" }, Va = {
  key: 2,
  class: "gdc-menu__arrow",
  "aria-hidden": "true"
}, Fa = ["onMouseenter"], qa = {
  key: 0,
  class: "gdc-menu__sep",
  role: "separator"
}, Ga = ["disabled", "onClick"], Ua = {
  key: 1,
  class: "gdc-menu__icon",
  "aria-hidden": "true"
}, Xa = { class: "gdc-menu__label" }, Qe = {
  __name: "ContextMenu",
  props: {
    items: { type: Array, default: () => [] }
  },
  emits: ["select"],
  setup(e, { expose: n, emit: t }) {
    const a = t, o = O(!1), r = O(null), i = O({ left: 0, top: 0 }), c = O(null);
    function m(u) {
      var P;
      const p = (u == null ? void 0 : u.currentTarget) ?? (u == null ? void 0 : u.target) ?? u, w = ((P = p == null ? void 0 : p.getBoundingClientRect) == null ? void 0 : P.call(p)) ?? { left: 0, bottom: 0 };
      i.value = { left: w.left, top: w.bottom + 4 }, c.value = null, o.value = !0, Sa(() => v());
    }
    function v() {
      const u = r.value;
      if (!u) return;
      const p = u.getBoundingClientRect(), w = 8;
      let { left: P, top: E } = i.value;
      p.right > window.innerWidth - w && (P = Math.max(w, window.innerWidth - p.width - w)), p.bottom > window.innerHeight - w && (E = Math.max(w, i.value.top - p.height - 8)), i.value = { left: P, top: E };
    }
    function f() {
      o.value = !1, c.value = null;
    }
    function h(u) {
      o.value ? f() : m(u);
    }
    function k(u) {
      c.value = u;
    }
    function g(u, p) {
      if (!(!u || u.disabled)) {
        if (u.items) {
          c.value = c.value === p ? null : p;
          return;
        }
        u.command && u.command(), a("select", u), f();
      }
    }
    function x(u) {
      o.value && r.value && !r.value.contains(u.target) && f();
    }
    function S(u) {
      u.key === "Escape" && f();
    }
    function C(u) {
      var p;
      o.value && ((p = r.value) != null && p.contains(u == null ? void 0 : u.target) || f());
    }
    return Ee(() => {
      document.addEventListener("pointerdown", x, !0), document.addEventListener("keydown", S), window.addEventListener("resize", C), window.addEventListener("scroll", C, !0);
    }), te(() => {
      document.removeEventListener("pointerdown", x, !0), document.removeEventListener("keydown", S), window.removeEventListener("resize", C), window.removeEventListener("scroll", C, !0);
    }), n({ open: m, close: f, toggle: h }), (u, p) => (b(), Y(Xe, { to: "body" }, [
      o.value ? (b(), _("div", {
        key: 0,
        ref_key: "raiz",
        ref: r,
        class: "gdc-menu",
        style: ve({ left: i.value.left + "px", top: i.value.top + "px" }),
        role: "menu",
        onPointerdown: p[0] || (p[0] = G(() => {
        }, ["stop"])),
        onClick: p[1] || (p[1] = G(() => {
        }, ["stop"])),
        onContextmenu: p[2] || (p[2] = G(() => {
        }, ["prevent"]))
      }, [
        (b(!0), _(B, null, H(e.items, (w, P) => (b(), _(B, { key: P }, [
          w != null && w.separator ? (b(), _("div", La)) : w ? (b(), _("div", Ra, [
            y("button", {
              type: "button",
              role: "menuitem",
              class: K(["gdc-menu__item", { "is-disabled": w.disabled, "is-active": c.value === P }]),
              disabled: w.disabled || !w.command && !w.items,
              onClick: (E) => g(w, P),
              onMouseenter: (E) => w.items && k(P)
            }, [
              w.colorHex || w.colorVar ? (b(), _("span", {
                key: 0,
                class: K(["gdc-menu__swatch", { "is-elegido": w.elegido }]),
                style: ve({ background: w.colorHex || `var(${w.colorVar})` }),
                "aria-hidden": "true"
              }, null, 6)) : w.icon ? (b(), _("span", ja, T(w.icon), 1)) : D("", !0),
              y("span", Ba, T(w.label), 1),
              w.items ? (b(), _("span", Va, "›")) : D("", !0)
            ], 42, Ta),
            w.items && c.value === P ? (b(), _("div", {
              key: 0,
              class: "gdc-menu gdc-menu--sub",
              role: "menu",
              onMouseenter: (E) => c.value = P
            }, [
              (b(!0), _(B, null, H(w.items, (E, Z) => (b(), _(B, { key: Z }, [
                E != null && E.separator ? (b(), _("div", qa)) : E ? (b(), _("button", {
                  key: 1,
                  type: "button",
                  role: "menuitem",
                  class: K(["gdc-menu__item", { "is-disabled": E.disabled }]),
                  disabled: E.disabled,
                  onClick: (z) => g(E, P)
                }, [
                  E.colorHex || E.colorVar ? (b(), _("span", {
                    key: 0,
                    class: K(["gdc-menu__swatch", { "is-elegido": E.elegido }]),
                    style: ve({ background: E.colorHex || `var(${E.colorVar})` }),
                    "aria-hidden": "true"
                  }, null, 6)) : E.icon ? (b(), _("span", Ua, T(E.icon), 1)) : D("", !0),
                  y("span", Xa, T(E.label), 1)
                ], 10, Ga)) : D("", !0)
              ], 64))), 128))
            ], 40, Fa)) : D("", !0)
          ])) : D("", !0)
        ], 64))), 128))
      ], 36)) : D("", !0)
    ]));
  }
}, Pe = Symbol("gdc_filtro_cards"), We = Symbol("gdc_textos_card"), Je = Symbol("gdc_coincidencias_cards");
function pe(e) {
  return Array.from(String(e ?? ""), (n) => {
    const t = n.normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").toLowerCase();
    return t.length === n.length ? t : n.toLowerCase().slice(0, n.length).padEnd(n.length, " ");
  }).join("");
}
function Ha(e, n) {
  const t = pe(n).trim();
  return t ? pe(e).includes(t) : !0;
}
function Ya(e, n) {
  const t = String(e ?? ""), a = pe(n).trim();
  if (!a) return [{ texto: t, marca: !1 }];
  const o = pe(t), r = [];
  let i = 0;
  for (let c = o.indexOf(a); c !== -1; c = o.indexOf(a, c + a.length))
    c > i && r.push({ texto: t.slice(i, c), marca: !1 }), r.push({ texto: t.slice(c, c + a.length), marca: !0 }), i = c + a.length;
  return i < t.length && r.push({ texto: t.slice(i), marca: !1 }), r;
}
const Ka = { class: "gdc-texto-resaltado" }, Qa = {
  key: 0,
  class: "gdc-coincidencia"
}, Wa = {
  __name: "TextoResaltado",
  props: { texto: { type: String, default: "" } },
  setup(e) {
    const n = e, t = Q(Pe, O("")), a = Q(We, null), o = Symbol("texto"), r = R(() => Ya(n.texto, t.value));
    return a && (Ne(() => a.set(o, n.texto)), te(() => a.delete(o))), (i, c) => (b(), _("span", Ka, [
      (b(!0), _(B, null, H(r.value, (m, v) => (b(), _(B, { key: v }, [
        m.marca ? (b(), _("mark", Qa, T(m.texto), 1)) : (b(), _(B, { key: 1 }, [
          He(T(m.texto), 1)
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
function Ja(e, n = be) {
  return (n || be).find((t) => t.clave === e) ?? null;
}
const Ze = Symbol("dashboard-cards-config");
function Sn() {
  return Q(Ze, { obtener: () => {
  }, guardar: () => {
  } });
}
const ea = Symbol("gdc_refresco_card");
function Za(e) {
  const n = Q(ea, null);
  n && (n(e), te(() => n(null)));
}
const En = Za, aa = Symbol("gdc_elemento_card"), fe = [];
let ke = !1;
function et(e, n) {
  var o, r;
  const t = (o = e.elemento) == null ? void 0 : o.call(e), a = (r = n.elemento) == null ? void 0 : r.call(n);
  return !t || !a || t === a ? 0 : t.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}
async function at() {
  if (!ke) {
    for (ke = !0; fe.length; ) {
      fe.sort(et);
      const e = fe.shift();
      if (e.vigente())
        try {
          await e.consulta();
        } catch (n) {
          console.error("[vue-greenborn-dashboard-cards] la consulta falló", n);
        }
      e.listo();
    }
    ke = !1;
  }
}
function Ie(e, { vigente: n = () => !0, elemento: t = null } = {}) {
  return new Promise((a) => {
    fe.push({ consulta: e, vigente: n, elemento: t, listo: a }), at();
  });
}
function tt() {
  const e = Q(aa, null);
  let n = !0;
  return te(() => {
    n = !1;
  }), (t) => Ie(t, { vigente: () => n, elemento: e });
}
const Nn = Ie, Pn = tt, nt = ["data-card"], ot = { class: "gdc-card" }, rt = ["data-help"], st = { class: "gdc-card__titulo" }, lt = {
  key: 0,
  class: "gdc-card__spinner",
  role: "status",
  "aria-label": "Actualizando"
}, ct = { class: "gdc-card__body" }, it = {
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
    sinPestanas: { type: Boolean, default: !1 },
    actualizando: { type: Boolean, default: !1 },
    colores: { type: Array, default: () => be },
    config: { type: Object, default: null },
    menuItems: { type: [Array, Function], default: () => [] }
  },
  emits: ["cambiarAncho", "cambiarColor", "mover", "ocultar", "moverA", "copiarA", "quitar", "cambiarConfig"],
  setup(e, { expose: n, emit: t }) {
    const a = e, o = t, r = Q(Pe, O("")), i = ee(/* @__PURE__ */ new Map());
    J(We, i);
    const c = R(() => [...i.values()].some((u) => Ha(u, r.value))), m = Q(Je, null);
    m && (Ne(() => m.set(a.clave, c.value)), te(() => m.delete(a.clave)));
    const v = R(() => Ja(a.color, a.colores)), f = (u) => a.destinos.length ? a.destinos.map((p) => ({ label: p.nombre, command: () => o(u, p.id) })) : void 0;
    J(Ze, {
      obtener: (u) => {
        var p;
        return (p = a.config) == null ? void 0 : p[u];
      },
      guardar: (u, p) => o("cambiarConfig", u, p)
    });
    let h = null;
    J(ea, (u) => {
      h = u;
    }), n({
      refrescar: () => h ? Promise.resolve(h()) : null
    });
    const k = O(null);
    J(aa, () => k.value);
    const g = O(), x = R(() => {
      const u = typeof a.menuItems == "function" ? a.menuItems({ clave: a.clave, titulo: a.titulo }) : a.menuItems;
      return Array.isArray(u) ? u.filter(Boolean) : [];
    }), S = R(() => [
      ...x.value.length ? [...x.value, { separator: !0 }] : [],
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
            var p;
            return {
              label: u.nombre,
              colorVar: u.var,
              colorHex: u.hex,
              elegido: u.clave === ((p = v.value) == null ? void 0 : p.clave),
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
      ...a.sinPestanas ? [] : [{ label: "Copiar a pestaña…", icon: "⧉", disabled: !a.destinos.length, items: f("copiarA") }],
      ...a.enOtras ? [{ label: "Quitar de esta pestaña", icon: "⊖", command: () => o("quitar") }] : [],
      { separator: !0 },
      { label: "Ocultar card", icon: "◌", command: () => o("ocultar") }
    ]);
    function C(u) {
      g.value.open(u);
    }
    return (u, p) => le((b(), _("div", {
      ref_key: "raiz",
      ref: k,
      class: K(["gdc-card-celda", [`gdc-card-celda--ancho-${e.ancho}`, { "gdc-card-celda--con-color": v.value, "gdc-card-celda--actualizando": e.actualizando }]]),
      style: ve(v.value ? { "--gdc-dash-color": v.value.var ? `var(${v.value.var}, ${v.value.hex})` : v.value.hex } : null),
      "data-card": e.clave
    }, [
      y("div", ot, [
        y("div", {
          class: "gdc-card__header gdc-card__handle",
          "data-help": e.primera ? "gdc-dashboard-arrastre" : void 0
        }, [
          p[1] || (p[1] = y("span", {
            class: "gdc-card__drag",
            "aria-hidden": "true"
          }, "⠿", -1)),
          y("span", st, [
            we(Wa, { texto: e.titulo }, null, 8, ["texto"])
          ]),
          e.actualizando ? (b(), _("span", lt, "⟳")) : D("", !0),
          y("button", {
            type: "button",
            class: "gdc-card__gear",
            "aria-label": "Configurar card",
            title: "Configurar",
            onPointerdown: p[0] || (p[0] = G(() => {
            }, ["stop"])),
            onClick: G(C, ["stop"])
          }, "⚙", 32)
        ], 8, rt),
        y("div", ct, [
          Ea(u.$slots, "default")
        ])
      ]),
      we(Qe, {
        ref_key: "menu",
        ref: g,
        items: S.value
      }, null, 8, ["items"])
    ], 14, nt)), [
      [Ye, c.value]
    ]);
  }
}, ut = {
  class: "gdc-card-celda gdc-card-celda--ancho-1 gdc-card-celda--ocultas",
  "data-gdc-card-ocultas": ""
}, dt = { class: "gdc-card" }, mt = { class: "gdc-card__body gdc-card__body--center" }, vt = { class: "gdc-ocultas__num" }, ft = { class: "gdc-ocultas__texto" }, gt = {
  __name: "CardOcultas",
  props: {
    ocultas: { type: Array, required: !0 }
  },
  emits: ["abrir"],
  setup(e, { emit: n }) {
    const t = n;
    return (a, o) => (b(), _("div", ut, [
      y("div", dt, [
        o[1] || (o[1] = y("div", { class: "gdc-card__header" }, [
          y("span", { class: "gdc-card__titulo" }, "Cards ocultas")
        ], -1)),
        y("div", mt, [
          y("b", vt, T(e.ocultas.length), 1),
          y("button", {
            type: "button",
            class: "gdc-btn gdc-btn--info",
            onClick: o[0] || (o[0] = (r) => t("abrir"))
          }, "Mostrar cards"),
          y("small", ft, T(e.ocultas.length === 1 ? "1 card que no se muestra" : `${e.ocultas.length} cards que no se muestran`), 1)
        ])
      ])
    ]));
  }
}, pt = { class: "gdc-tabs-bar" }, bt = ["data-tab", "aria-selected", "onClick", "onKeydown"], ht = { class: "gdc-tab__name" }, yt = ["aria-label", "onClick"], _t = {
  key: 2,
  class: "gdc-tabs__filter"
}, Ct = ["value"], $t = 5, xt = {
  __name: "TabsBar",
  props: {
    pestanas: { type: Array, required: !0 },
    activa: { type: String, required: !0 },
    actualizando: { type: Boolean, default: !1 },
    filtro: { type: String, default: "" },
    permitirNuevasPestanas: { type: Boolean, default: !0 },
    mostrarFiltro: { type: Boolean, default: !0 },
    // Pestaña donde se está soltando una card arrastrada desde la grilla (null si ninguna).
    destinoArrastre: { type: String, default: null }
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
    const a = e, o = t, r = O([]);
    Ae(() => a.pestanas, (C) => {
      r.value = [...C];
    }, { immediate: !0 });
    const i = O(), c = O([]);
    function m(C, u, p) {
      const w = p === r.value.length - 1;
      c.value = [
        {
          label: "Actualizar todas las cards",
          icon: "⟳",
          disabled: u.id !== a.activa || a.actualizando,
          command: () => o("actualizar")
        },
        { separator: !0 },
        ...u.general ? [] : [{ label: "Renombrar", icon: "✎", command: () => o("renombrar", u.id) }],
        { label: "Mover a la izquierda", icon: "←", disabled: p === 0, command: () => o("mover", u.id, -1) },
        { label: "Mover a la derecha", icon: "→", disabled: w, command: () => o("mover", u.id, 1) },
        ...u.general ? [] : [
          { separator: !0 },
          { label: "Eliminar pestaña", icon: "🗑", command: () => o("eliminar", u.id) }
        ]
      ], i.value.open(C);
    }
    const v = O(null);
    let f = null, h = null, k = null;
    function g(C) {
      if (C.button > 0 || C.target.closest("button")) return;
      const u = C.target.closest("[data-tab]");
      u && (C.pointerType === "touch" && !C.target.closest(".gdc-tab__handle") || (f = u.dataset.tab, h = { x: C.clientX, y: C.clientY }));
    }
    function x(C) {
      var E, Z, z, U;
      if (!f) return;
      if (!v.value) {
        if (Math.hypot(C.clientX - h.x, C.clientY - h.y) < $t) return;
        v.value = f, k = r.value.map((q) => q.id).join("|"), (Z = (E = C.currentTarget).setPointerCapture) == null || Z.call(E, C.pointerId);
      }
      const u = (U = (z = document.elementFromPoint(C.clientX, C.clientY)) == null ? void 0 : z.closest("[data-tab]")) == null ? void 0 : U.dataset.tab;
      if (!u || u === v.value) return;
      const p = r.value.findIndex((q) => q.id === v.value), w = r.value.findIndex((q) => q.id === u), [P] = r.value.splice(p, 1);
      r.value.splice(w, 0, P);
    }
    function S(C) {
      var p, w;
      if (f = null, !v.value) return;
      v.value = null, (w = (p = C.currentTarget).hasPointerCapture) != null && w.call(p, C.pointerId) && C.currentTarget.releasePointerCapture(C.pointerId);
      const u = r.value.map((P) => P.id);
      u.join("|") !== k && o("reordenar", u);
    }
    return n({ abrirMenu: m }), (C, u) => (b(), _("div", pt, [
      e.permitirNuevasPestanas ? (b(), _("div", {
        key: 0,
        class: "gdc-tabs-scroll",
        role: "tablist",
        "aria-label": "Pestañas del dashboard",
        onPointerdown: g,
        onPointermove: x,
        onPointerup: S,
        onPointercancel: S
      }, [
        (b(!0), _(B, null, H(r.value, (p, w) => (b(), _("div", {
          key: p.id,
          role: "tab",
          tabindex: "0",
          class: K(["gdc-tab", { "is-activa": p.id === e.activa, "is-arrastrada": p.id === v.value, "is-destino": p.id === e.destinoArrastre }]),
          "data-tab": p.id,
          "aria-selected": p.id === e.activa,
          onClick: (P) => o("activar", p.id),
          onKeydown: [
            xe(G((P) => o("activar", p.id), ["prevent"]), ["enter"]),
            xe(G((P) => o("activar", p.id), ["prevent"]), ["space"])
          ]
        }, [
          u[5] || (u[5] = y("span", {
            class: "gdc-tab__handle",
            "aria-hidden": "true"
          }, "⠿", -1)),
          y("span", ht, T(p.nombre), 1),
          y("button", {
            type: "button",
            class: "gdc-tab__menu",
            "aria-label": `Opciones de la pestaña ${p.nombre}`,
            title: "Opciones",
            onPointerdown: u[0] || (u[0] = G(() => {
            }, ["stop"])),
            onClick: G((P) => m(P, p, w), ["stop"])
          }, "⋯", 40, yt)
        ], 42, bt))), 128))
      ], 32)) : D("", !0),
      e.permitirNuevasPestanas ? (b(), _("button", {
        key: 1,
        type: "button",
        class: "gdc-tabs__add",
        "aria-label": "Agregar pestaña",
        title: "Agregar pestaña",
        onClick: u[1] || (u[1] = (p) => o("agregar"))
      }, "+")) : D("", !0),
      e.mostrarFiltro ? (b(), _("div", _t, [
        u[6] || (u[6] = y("span", {
          class: "gdc-tabs__filter-icon",
          "aria-hidden": "true"
        }, "⌕", -1)),
        y("input", {
          value: e.filtro,
          type: "search",
          class: "gdc-tabs__filter-input",
          placeholder: "Filtrar cards",
          "aria-label": "Filtrar cards de todas las pestañas por título y subtítulo",
          onInput: u[2] || (u[2] = (p) => o("update:filtro", p.target.value)),
          onKeydown: u[3] || (u[3] = xe((p) => o("update:filtro", ""), ["esc"]))
        }, null, 40, Ct),
        e.filtro ? (b(), _("button", {
          key: 0,
          type: "button",
          class: "gdc-tabs__filter-clear",
          "aria-label": "Limpiar filtro",
          title: "Limpiar filtro",
          onClick: u[4] || (u[4] = (p) => o("update:filtro", ""))
        }, "×")) : D("", !0)
      ])) : D("", !0),
      we(Qe, {
        ref_key: "menu",
        ref: i,
        items: c.value
      }, null, 8, ["items"])
    ]));
  }
}, ta = 2, I = "general", ce = "Todas", Be = 2, ie = 40, na = [1, 2, 3, 4];
function oa(e) {
  const n = typeof e == "string" ? e : e == null ? void 0 : e.clave;
  if (typeof n != "string" || !n) return null;
  const t = { clave: n };
  na.includes(e == null ? void 0 : e.ancho) && (t.ancho = e.ancho), typeof (e == null ? void 0 : e.color) == "string" && e.color && (t.color = e.color);
  const a = kt(e == null ? void 0 : e.config);
  return a && (t.config = a), t;
}
const ra = (e) => typeof e == "string" || typeof e == "boolean" || Number.isFinite(e);
function kt(e) {
  if (!e || typeof e != "object" || Array.isArray(e)) return null;
  const n = Object.entries(e).filter(([, t]) => ra(t));
  return n.length ? Object.fromEntries(n) : null;
}
function Me(e = [], n = []) {
  return { id: I, nombre: ce, general: !0, cards: e, ocultas: n };
}
function j(e) {
  return String(e ?? "").normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").replace(/\s+/g, " ").trim().toLocaleLowerCase("es");
}
function wt(e, n) {
  var t;
  return (t = e.find((a) => a.clave === n)) == null ? void 0 : t.tipo;
}
function se(e, n) {
  const t = wt(e, n);
  return t == null || t === "NUMERO";
}
function Se(e) {
  const n = [], t = (a) => {
    if (typeof a != "string") return;
    const o = a.trim();
    o && !n.some((r) => j(r) === j(o)) && n.push(o);
  };
  t(e == null ? void 0 : e.pestanaDefault), t(e == null ? void 0 : e.pestanaInicial);
  for (const a of (e == null ? void 0 : e.categorias) ?? []) t(a);
  return n;
}
function At(e, n = null) {
  var i;
  const t = [], a = [], o = Object.entries(e ?? {}).filter(([, c]) => c && typeof c == "object").map(([c, m]) => ({ clave: c, ...oa(m) })), r = new Map((n ?? []).map((c, m) => [c.clave, m]));
  o.sort((c, m) => (r.get(c.clave) ?? Number.MAX_SAFE_INTEGER) - (r.get(m.clave) ?? Number.MAX_SAFE_INTEGER));
  for (const c of o)
    (i = e[c.clave]) != null && i.oculta ? a.push(c) : t.push(c);
  return {
    version: ta,
    activa: I,
    pestanas: [Me(t, a)]
  };
}
function Ve(e, n = null) {
  const t = e && typeof e == "object" ? e : {}, a = Array.isArray(t.pestanas) ? t : At(t, n), o = /* @__PURE__ */ new Set(), r = [];
  for (const f of a.pestanas) {
    if (!f || typeof f != "object" || typeof f.id != "string" || !f.id || o.has(f.id)) continue;
    const h = f.id === I, k = h ? ce : typeof f.nombre == "string" ? f.nombre.trim().slice(0, ie).trim() : "";
    if (!k) continue;
    const g = /* @__PURE__ */ new Set(), x = (u) => (Array.isArray(u) ? u : []).map(oa).filter((p) => !p || g.has(p.clave) ? !1 : (g.add(p.clave), !0)), S = x(f.cards), C = x(f.ocultas);
    o.add(f.id), r.push(h ? Me(S, C) : { id: f.id, nombre: k, cards: S, ocultas: C });
  }
  const i = /* @__PURE__ */ new Set();
  i.add(j(ce));
  const c = r.map((f) => {
    if (f.general) return f;
    let h = f.nombre;
    for (let k = 2; i.has(j(h)); k++) {
      const g = ` (${k})`;
      h = f.nombre.slice(0, ie - g.length).trim() + g;
    }
    return i.add(j(h)), h === f.nombre ? f : { ...f, nombre: h };
  });
  c.some((f) => f.id === I) || c.unshift(Me());
  const m = c.some((f) => f.id === a.activa) ? a.activa : I, v = la(t);
  return { version: ta, activa: m, ...v ? { iniciales: v } : {}, pestanas: c };
}
function V(e, n) {
  return e.pestanas.find((t) => t.id === n) ?? null;
}
function ge(e) {
  return V(e, e.activa) ?? V(e, I);
}
function W(e, n) {
  return e.cards.some((t) => t.clave === n) || e.ocultas.some((t) => t.clave === n);
}
function sa(e, n) {
  return e.pestanas.filter((t) => W(t, n));
}
function Mt(e, n) {
  return e.pestanas.filter((t) => !W(t, n)).map((t) => ({ id: t.id, nombre: t.nombre }));
}
function St(e, n, t) {
  const a = n.filter((i) => se(t, i.clave)), o = n.filter((i) => !se(t, i.clave));
  let r = 0;
  return e.cards.forEach((i, c) => {
    se(t, i.clave) && (r = c + 1);
  }), { ...e, cards: [...a, ...e.cards.slice(0, r), ...o, ...e.cards.slice(r)] };
}
function Et(e, n) {
  const t = "i_" + j(n).normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").replace(/[^a-z0-9]+/g, "_");
  let a = t;
  for (let o = 2; e.pestanas.some((r) => r.id === a); o++) a = `${t}_${o}`;
  return a;
}
function Nt(e, n) {
  const t = j(n);
  return e.pestanas.find((a) => j(a.nombre) === t) ?? null;
}
function la(e) {
  return (e == null ? void 0 : e.iniciales) === !0 ? 1 : Number.isInteger(e == null ? void 0 : e.iniciales) && e.iniciales > 0 ? e.iniciales : 0;
}
function ca(e) {
  return (e ?? []).map((n) => typeof n == "string" ? { clave: n, tipo: "NUMERO" } : n);
}
function Pt(e, n) {
  const t = ca(n), a = t.filter((c) => !e.pestanas.some((m) => W(m, c.clave)));
  if (!a.length) return e;
  const o = /* @__PURE__ */ new Map(), r = (c, m) => o.set(c, [...o.get(c) ?? [], { clave: m }]);
  for (const c of a) {
    r(I, c.clave);
    for (const m of Se(c)) {
      const v = Nt(e, m);
      v && v.id !== I && r(v.id, c.clave);
    }
  }
  let i = e;
  for (const [c, m] of o) i = F(i, c, (v) => St(v, m, t));
  return i;
}
function It(e, n) {
  const t = la(e);
  if (t >= Be) return e;
  const a = ca(n), o = (v) => [...v.filter((f) => se(a, f.clave)), ...v.filter((f) => !se(a, f.clave))], r = (v, f) => {
    for (const h of [V(v, I), ...v.pestanas]) {
      if (h.cards.some((k) => k.clave === f)) return { e: h.cards.find((k) => k.clave === f), oculta: !1 };
      if (h.ocultas.some((k) => k.clave === f)) return { e: h.ocultas.find((k) => k.clave === f), oculta: !0 };
    }
    return { e: null, oculta: !1 };
  };
  let i = { ...e, iniciales: Be };
  if (t < 1) {
    const v = [];
    for (const f of a)
      for (const h of Se(f))
        v.some((k) => j(k) === j(h)) || v.push(h);
    for (const f of v) {
      if (ue(i, f)) continue;
      const h = [], k = [];
      for (const g of a.filter((x) => Se(x).some((S) => j(S) === j(f)))) {
        const { e: x, oculta: S } = r(i, g.clave);
        (S ? k : h).push(ae(x, g.clave));
      }
      !h.length && !k.length || (i = { ...i, pestanas: [...i.pestanas, { id: Et(i, f), nombre: f, cards: o(h), ocultas: k }] });
    }
  }
  const c = V(i, I), m = a.filter((v) => !W(c, v.clave)).map((v) => ae(r(i, v.clave).e, v.clave));
  return F(i, I, (v) => ({ ...v, cards: o([...v.cards, ...m]) }));
}
function ue(e, n, t = null) {
  const a = String(n ?? "").trim();
  return a ? a.length > ie ? `El nombre no puede pasar de ${ie} caracteres.` : j(a) === j(ce) ? `"${ce}" es el nombre de la pestaña fija.` : e.pestanas.some((o) => o.id !== t && j(o.nombre) === j(a)) ? "Ya hay una pestaña con ese nombre." : null : "El nombre es obligatorio.";
}
function F(e, n, t) {
  return { ...e, pestanas: e.pestanas.map((a) => a.id === n ? t(a) : a) };
}
function Oe(e, n) {
  const t = { ...e };
  return delete t[n], t;
}
function de(e, n) {
  return e.cards.find((t) => t.clave === n) ?? e.ocultas.find((t) => t.clave === n) ?? null;
}
function De(e, n) {
  return { ...e, cards: e.cards.filter((t) => t.clave !== n), ocultas: e.ocultas.filter((t) => t.clave !== n) };
}
function ae(e, n) {
  return e ? e.config ? { ...e, config: { ...e.config } } : { ...e } : { clave: n };
}
function Ot(e, n = Math.random) {
  let t;
  do
    t = "p" + Math.floor(n() * 36 ** 6).toString(36).padStart(6, "0");
  while (e.pestanas.some((a) => a.id === t));
  return t;
}
function Dt(e, n) {
  return V(e, n) ? { ...e, activa: n } : e;
}
function Fe(e, n, t) {
  return F(e, n, (a) => {
    const o = new Set(t), r = new Map(a.cards.map((m) => [m.clave, m]));
    let i = 0;
    const c = a.cards.map((m) => o.has(m.clave) ? r.get(t[i++]) ?? m : m);
    return { ...a, cards: c };
  });
}
function zt(e, n, t, a) {
  return F(e, n, (o) => ({
    ...o,
    cards: o.cards.map((r) => {
      if (r.clave !== t) return r;
      const i = Oe(r, "ancho");
      return na.includes(a) ? { ...i, ancho: a } : i;
    })
  }));
}
function Lt(e, n, t, a) {
  return F(e, n, (o) => ({
    ...o,
    cards: o.cards.map((r) => {
      if (r.clave !== t) return r;
      const i = Oe(r, "color");
      return typeof a == "string" && a ? { ...i, color: a } : i;
    })
  }));
}
function Rt(e, n, t, a, o) {
  var v, f;
  const r = V(e, n), i = r && de(r, t);
  if (!i) return e;
  const c = o == null;
  if (!c && !ra(o) || (c ? ((v = i.config) == null ? void 0 : v[a]) === void 0 : ((f = i.config) == null ? void 0 : f[a]) === o)) return e;
  const m = (h) => {
    if (h.clave !== t) return h;
    const k = { ...h.config, [a]: o };
    return c && delete k[a], Object.keys(k).length ? { ...h, config: k } : Oe(h, "config");
  };
  return F(e, n, (h) => ({ ...h, cards: h.cards.map(m), ocultas: h.ocultas.map(m) }));
}
function Tt(e, n, t) {
  return F(e, n, (a) => {
    const o = a.cards.find((r) => r.clave === t);
    return o ? { ...a, cards: a.cards.filter((r) => r !== o), ocultas: [...a.ocultas, o] } : a;
  });
}
function jt(e, n, t) {
  return F(e, n, (a) => {
    const o = t.map((r) => a.ocultas.find((i) => i.clave === r)).filter(Boolean);
    return { ...a, cards: [...a.cards, ...o], ocultas: a.ocultas.filter((r) => !o.includes(r)) };
  });
}
function Bt(e, n, t = [], a = Ot(e)) {
  if (ue(e, n)) return e;
  const o = ge(e), r = [], i = /* @__PURE__ */ new Set();
  for (const { clave: m, accion: v } of t) {
    if (r.some((h) => h.clave === m)) continue;
    const f = de(o, m);
    if (v === "mover" && f)
      r.push(ae(f, m)), i.add(m);
    else if (v === "mover" || v === "copiar") {
      const h = f ?? e.pestanas.map((k) => de(k, m)).find(Boolean);
      r.push(ae(h, m));
    }
  }
  let c = o.id === I ? e : F(e, o.id, (m) => [...i].reduce(De, m));
  return c = { ...c, pestanas: [...c.pestanas, { id: a, nombre: String(n).trim(), cards: r, ocultas: [] }] }, Dt(c, a);
}
function Vt(e, n, t) {
  return n === I || ue(e, t, n) ? e : F(e, n, (a) => ({ ...a, nombre: String(t).trim() }));
}
function ia(e, n) {
  const t = new Map(e.pestanas.map((r) => [r.id, r])), a = n.map((r) => t.get(r)).filter(Boolean), o = e.pestanas.filter((r) => !a.includes(r));
  return { ...e, pestanas: [...a, ...o] };
}
function Ft(e, n, t) {
  const a = e.pestanas.map((i) => i.id), o = a.indexOf(n), r = o + t;
  return o === -1 || r < 0 || r >= a.length ? e : (a.splice(o, 1), a.splice(r, 0, n), ia(e, a));
}
function qt(e, n) {
  const t = V(e, n);
  if (!t || n === I) return e;
  const a = V(e, I), o = t.cards.filter((c) => !W(a, c.clave)), r = t.ocultas.filter((c) => !W(a, c.clave)), i = F(e, I, (c) => ({
    ...c,
    cards: [...c.cards, ...o],
    ocultas: [...c.ocultas, ...r]
  }));
  return {
    ...i,
    activa: i.activa === n ? I : i.activa,
    pestanas: i.pestanas.filter((c) => c.id !== n)
  };
}
function qe(e, n, t, a) {
  if (n === I) return e;
  const o = V(e, n), r = V(e, t), i = o && de(o, a);
  if (!i || !r || W(r, a)) return e;
  const c = F(e, n, (m) => De(m, a));
  return F(c, t, (m) => ({ ...m, cards: [...m.cards, ae(i, a)] }));
}
function Ge(e, n, t, a) {
  const o = V(e, n), r = V(e, t);
  if (!o || !r || W(r, a)) return e;
  const i = de(o, a);
  return i ? F(e, t, (c) => ({ ...c, cards: [...c.cards, ae(i, a)] })) : e;
}
function Gt(e, n, t) {
  return n === I || sa(e, t).filter((a) => a.id !== n).length === 0 ? e : F(e, n, (a) => De(a, t));
}
const Ut = {
  class: "gdc-form__label",
  for: "gdc-tab-nombre"
}, Xt = ["maxlength"], Ht = {
  key: 0,
  class: "gdc-form__error"
}, Yt = { class: "gdc-form__row-label" }, Kt = { class: "gdc-form__choices" }, Qt = ["onUpdate:modelValue", "name", "value"], Wt = { class: "gdc-form__footer" }, Jt = ["disabled"], Ue = {
  __name: "TabFormModal",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(e) {
    const n = e, t = n.parametros.modelo, a = n.parametros.cards ?? [], o = n.parametros.modo ?? "alta", r = O(!1), i = R(() => n.parametros.validar(t.nombre)), c = { label: "No incluir", value: "no" }, m = { label: "Mover", value: "mover" }, v = { label: "Copiar", value: "copiar" };
    function f(g) {
      return g.enActiva ? [c, m, v] : [c, v];
    }
    function h() {
      var g, x;
      (x = (g = n.parametros).cerrar) == null || x.call(g);
    }
    function k() {
      var x, S;
      if (r.value = !0, i.value) return;
      const g = a.map((C) => ({ clave: C.clave, accion: t.elecciones[C.clave] })).filter((C) => C.accion === "mover" || C.accion === "copiar");
      (S = (x = n.parametros).onGuardar) == null || S.call(x, { nombre: t.nombre, elecciones: g }), h();
    }
    return Ne(() => {
      t.nombre && (r.value = !0);
    }), (g, x) => (b(), _("form", {
      class: "gdc-form",
      onSubmit: G(k, ["prevent"])
    }, [
      y("label", Ut, [
        x[2] || (x[2] = y("b", null, "Nombre", -1)),
        le(y("input", {
          id: "gdc-tab-nombre",
          "onUpdate:modelValue": x[0] || (x[0] = (S) => L(t).nombre = S),
          class: K(["gdc-form__input", { "is-invalid": r.value && !!i.value }]),
          maxlength: L(ie),
          autocomplete: "off",
          autofocus: "",
          onBlur: x[1] || (x[1] = (S) => r.value = !0)
        }, null, 42, Xt), [
          [Na, L(t).nombre]
        ]),
        r.value && i.value ? (b(), _("small", Ht, T(i.value), 1)) : D("", !0)
      ]),
      L(a).length ? (b(), _(B, { key: 0 }, [
        x[3] || (x[3] = y("div", { class: "gdc-form__hint" }, [
          y("b", null, "Cards"),
          y("small", null, ' "Mover" la saca de la pestaña en la que estás; "Copiar" la deja donde está. Las cards que no están en esta pestaña sólo se pueden copiar, y desde "Todas" también: esa pestaña tiene todas. ')
        ], -1)),
        (b(!0), _(B, null, H(L(a), (S) => (b(), _("div", {
          key: S.clave,
          class: "gdc-form__row"
        }, [
          y("span", Yt, T(S.titulo), 1),
          y("span", Kt, [
            (b(!0), _(B, null, H(f(S), (C) => (b(), _("label", {
              key: C.value,
              class: "gdc-form__choice"
            }, [
              le(y("input", {
                "onUpdate:modelValue": (u) => L(t).elecciones[S.clave] = u,
                type: "radio",
                name: `gdc-eleccion-${S.clave}`,
                value: C.value
              }, null, 8, Qt), [
                [Pa, L(t).elecciones[S.clave]]
              ]),
              He(" " + T(C.label), 1)
            ]))), 128))
          ])
        ]))), 128))
      ], 64)) : D("", !0),
      y("div", Wt, [
        y("button", {
          type: "button",
          class: "gdc-btn gdc-btn--secondary",
          onClick: h
        }, "Cancelar"),
        y("button", {
          type: "submit",
          class: "gdc-btn gdc-btn--success",
          disabled: !!i.value
        }, T(L(o) === "renombrar" ? "Guardar" : "Crear"), 9, Jt)
      ])
    ], 32));
  }
}, Zt = { class: "gdc-form" }, en = { class: "gdc-form__check gdc-form__check--all" }, an = ["checked"], tn = ["value"], nn = { class: "gdc-form__footer" }, on = ["disabled"], rn = {
  __name: "SelectorCardsOcultas",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(e) {
    const n = e, t = n.parametros.ocultas ?? [], a = O([]), o = R(() => t.length > 0 && a.value.length === t.length);
    function r(m) {
      a.value = m ? t.map((v) => v.clave) : [];
    }
    function i() {
      var m, v;
      (v = (m = n.parametros).cerrar) == null || v.call(m);
    }
    function c() {
      var m, v;
      (v = (m = n.parametros).onMostrar) == null || v.call(m, [...a.value]), i();
    }
    return (m, v) => (b(), _("div", Zt, [
      y("label", en, [
        y("input", {
          type: "checkbox",
          checked: o.value,
          onChange: v[0] || (v[0] = (f) => r(f.target.checked))
        }, null, 40, an),
        v[2] || (v[2] = y("b", null, "Seleccionar todas", -1))
      ]),
      (b(!0), _(B, null, H(L(t), (f) => (b(), _("div", {
        key: f.clave,
        class: "gdc-form__check"
      }, [
        le(y("input", {
          "onUpdate:modelValue": v[1] || (v[1] = (h) => a.value = h),
          type: "checkbox",
          value: f.clave
        }, null, 8, tn), [
          [Ia, a.value]
        ]),
        y("span", null, T(f.titulo), 1)
      ]))), 128)),
      y("div", nn, [
        y("button", {
          type: "button",
          class: "gdc-btn gdc-btn--secondary",
          onClick: i
        }, "Cancelar"),
        y("button", {
          type: "button",
          class: "gdc-btn gdc-btn--info",
          disabled: !a.value.length,
          onClick: c
        }, " Mostrar ", 8, on)
      ])
    ]));
  }
}, sn = ["aria-label"], ln = { class: "gdc-dialog__header" }, cn = { class: "gdc-dialog__title" }, un = { class: "gdc-dialog__body" }, dn = {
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
    return Ee(() => document.addEventListener("keydown", a)), te(() => document.removeEventListener("keydown", a)), (o, r) => (b(), Y(Xe, { to: "body" }, [
      y("div", {
        class: "gdc-dialog-overlay",
        role: "presentation",
        onPointerdown: r[1] || (r[1] = G((i) => t("cerrar"), ["self"]))
      }, [
        y("div", {
          class: "gdc-dialog",
          role: "dialog",
          "aria-modal": "true",
          "aria-label": e.dialogo.titulo
        }, [
          y("div", ln, [
            y("h3", cn, T(e.dialogo.titulo), 1),
            y("button", {
              type: "button",
              class: "gdc-dialog__close",
              "aria-label": "Cerrar",
              onClick: r[0] || (r[0] = (i) => t("cerrar"))
            }, "×")
          ]),
          y("div", un, [
            (b(), Y(Ke(e.dialogo.componente), {
              parametros: e.dialogo.props
            }, null, 8, ["parametros"]))
          ])
        ], 8, sn)
      ], 32)
    ]));
  }
}, ua = Symbol("dashboard-cards-context");
function mn(e) {
  J(ua, e || {});
}
function In() {
  const e = Q(ua, null);
  return e || console.warn(
    '[vue-greenborn-dashboard-cards] No se encontró contexto. Usar provideDashboardCardsContext() o la prop "contexto" de DashboardCardsGrid.'
  ), e || {};
}
function vn({ prefijo: e = "gdc:", almacen: n } = {}) {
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
const fn = {
  key: 0,
  class: "gdc-grid-wrapper"
}, gn = ["data-grupo"], pn = { class: "gdc-grupo__nombre" }, bn = ["onClick"], hn = {
  key: 1,
  class: "gdc-pestana-vacia"
}, yn = {
  key: 2,
  class: "gdc-pestana-vacia"
}, On = {
  __name: "DashboardCardsGrid",
  props: {
    cards: { type: Array, default: () => [] },
    contexto: { type: Object, default: () => ({}) },
    preferenciasClave: { type: String, default: "dashboard_cards" },
    colores: { type: Array, default: null },
    // 'localStorage' guarda en el navegador si el contexto no trae `preferencias`.
    almacenamiento: { type: String, default: null, validator: (e) => e === null || e === "localStorage" },
    // false = pestaña única ("Todas"): sin barra de pestañas ni copiar/mover a otra pestaña.
    permitirNuevasPestanas: { type: Boolean, default: !0 },
    // false = sin filtro de cards.
    mostrarFiltro: { type: Boolean, default: !0 }
  },
  emits: ["preferencia-cambiada"],
  setup(e, { expose: n, emit: t }) {
    const a = e, o = t;
    mn(a.contexto);
    const r = R(() => a.contexto || {}), i = R(() => a.colores || r.value.colores || be), c = /* @__PURE__ */ new Map();
    function m(s) {
      const d = s.componente;
      return d == null ? null : typeof d == "function" ? (c.has(s.clave) || c.set(s.clave, je(za(d))), c.get(s.clave)) : (c.has(s.clave) || c.set(s.clave, je(d)), c.get(s.clave));
    }
    function v(s) {
      return s.permiso ? typeof r.value.tienePermiso != "function" || r.value.tienePermiso(s.permiso) : !0;
    }
    const f = R(() => {
      const s = [];
      for (const d of a.cards) {
        if (!(d != null && d.clave) || !v(d)) continue;
        const l = m(d);
        if (!l) {
          console.warn("[vue-greenborn-dashboard-cards] card sin componente", d.clave);
          continue;
        }
        s.push({ ...d, componenteVue: l });
      }
      return s;
    });
    let h;
    const k = O(!1), g = O(Ve(null)), x = O([]);
    function S() {
      const s = f.value;
      g.value = It(Pt(Ve(h, s), s), s);
    }
    function C(s, d) {
      return {
        clave: s.clave,
        titulo: s.titulo,
        componenteVue: s.componenteVue,
        props: s.props,
        menuItems: s.menuItems,
        ancho: d.ancho ?? s.anchoDefault ?? 1,
        anchoElegido: d.ancho != null,
        color: d.color ?? null,
        config: d.config ?? null
      };
    }
    const u = () => a.permitirNuevasPestanas ? ge(g.value) : V(g.value, I) ?? ge(g.value);
    function p() {
      const s = new Map(f.value.map((l) => [l.clave, l])), d = u();
      x.value = d.cards.filter((l) => s.has(l.clave)).map((l) => ({ ...C(s.get(l.clave), l), pestana: d.id }));
    }
    Ae(f, S, { immediate: !0 }), Ae(g, p, { immediate: !0 });
    const w = R(() => g.value.pestanas.map((s) => ({ id: s.id, nombre: s.nombre, general: !!s.general }))), P = a.almacenamiento === "localStorage" ? vn() : null, E = () => r.value.preferencias ?? P;
    Ee(async () => {
      const s = E();
      try {
        h = typeof (s == null ? void 0 : s.cargar) == "function" ? await s.cargar(a.preferenciasClave) : null;
      } catch (d) {
        console.warn("[vue-greenborn-dashboard-cards] Error cargando preferencias de cards:", d), h = null;
      } finally {
        S(), k.value = !0;
      }
    });
    function Z() {
      if (!k.value) return;
      const s = g.value;
      o("preferencia-cambiada", s);
      const d = E();
      typeof (d == null ? void 0 : d.guardar) == "function" && Promise.resolve(d.guardar(a.preferenciasClave, s)).catch((l) => {
        console.warn("[vue-greenborn-dashboard-cards] Error guardando preferencias de cards:", l);
      });
    }
    function z(s) {
      !s || s === g.value || (g.value = s, Z());
    }
    const U = O("");
    J(Pe, U);
    const q = R(() => a.mostrarFiltro && U.value.trim() !== ""), he = ee(/* @__PURE__ */ new Map());
    J(Je, he);
    const da = R(() => ![...he.values()].some(Boolean)), ye = R(() => {
      if (!q.value) return x.value;
      const s = new Map(f.value.map(($) => [$.clave, $])), d = /* @__PURE__ */ new Set(), l = [], M = [...g.value.pestanas.filter(($) => !$.general), ...g.value.pestanas.filter(($) => $.general)];
      for (const $ of M) {
        const N = $.cards.filter((A) => s.has(A.clave) && !d.has(A.clave));
        if (N.length) {
          l.push({ grupo: $.id, nombre: $.nombre, claves: N.map((A) => A.clave) });
          for (const A of N)
            d.add(A.clave), l.push({ ...C(s.get(A.clave), A), pestana: $.id });
        }
      }
      return l;
    }), ze = R(() => {
      const s = /* @__PURE__ */ new Map(), d = ye.value.filter((l) => !l.grupo);
      return d.forEach((l, M) => s.set(l.clave, { primera: M === 0, ultima: M === d.length - 1 })), s;
    });
    function ma(s) {
      const d = ye.value.find((l) => l.grupo === s);
      return !!(d != null && d.claves.some((l) => he.get(l)));
    }
    function va(s) {
      U.value = "", _e(s);
    }
    function _e(s) {
      U.value = "", s !== g.value.activa && z({ ...g.value, activa: s });
    }
    function fa(s, d) {
      z(Ft(g.value, s, d));
    }
    function ga(s) {
      z(ia(g.value, s));
    }
    const ne = O(null);
    function Ce(s, d, l, M) {
      let $ = () => {
      };
      const N = { ...l, cerrar: () => $() };
      if (typeof r.value.abrirModal == "function") {
        const A = r.value.abrirModal(s, d, N, M);
        $ = () => {
          typeof (A == null ? void 0 : A.cerrar) == "function" ? A.cerrar() : typeof r.value.cerrarModal == "function" && (A == null ? void 0 : A.code) != null && r.value.cerrarModal(A.code);
        };
      } else
        ne.value = { componente: s, titulo: d, props: N, opciones: M }, $ = () => {
          ne.value = null;
        };
    }
    function pa() {
      const s = ge(g.value), d = ($) => !s.general && (s.cards.some((N) => N.clave === $) || s.ocultas.some((N) => N.clave === $)), l = f.value.map(($) => ({ clave: $.clave, titulo: $.titulo, enActiva: d($.clave) })), M = ee({ nombre: "", elecciones: Object.fromEntries(l.map(($) => [$.clave, "no"])) });
      Ce(Ue, "Nueva pestaña", {
        modelo: M,
        cards: l,
        modo: "alta",
        validar: ($) => ue(g.value, $),
        onGuardar: ({ nombre: $, elecciones: N }) => z(Bt(g.value, $, N))
      }, { size: "md" });
    }
    function ba(s) {
      const d = V(g.value, s);
      if (!d || d.general) return;
      const l = ee({ nombre: d.nombre });
      Ce(Ue, "Renombrar pestaña", {
        modelo: l,
        modo: "renombrar",
        validar: (M) => ue(g.value, M, s),
        onGuardar: ({ nombre: M }) => z(Vt(g.value, s, M))
      }, { size: "sm" });
    }
    function ha(s) {
      const d = V(g.value, s);
      if (!d || d.general) return;
      const l = () => z(qt(g.value, s)), M = `Se eliminará la pestaña "${d.nombre}". Sus cards siguen en "Todas". ¿Desea continuar?`;
      typeof r.value.confirmar == "function" ? r.value.confirmar({
        title: "Eliminar pestaña",
        text: M,
        confirmLabel: "Eliminar",
        onConfirm: l
      }) : typeof window < "u" && window.confirm(M) && l();
    }
    const me = R(() => {
      const s = new Set(u().ocultas.map((d) => d.clave));
      return f.value.filter((d) => s.has(d.clave)).map((d) => ({ clave: d.clave, titulo: d.titulo }));
    });
    function ya() {
      const s = me.value;
      Ce(rn, "Cards ocultas", {
        ocultas: s,
        onMostrar: (d) => z(jt(g.value, g.value.activa, d))
      }, { size: "sm" });
    }
    const $e = /* @__PURE__ */ new Map();
    function _a(s, d) {
      d ? $e.set(s, d) : $e.delete(s);
    }
    const oe = O(null);
    async function Le() {
      if (oe.value !== null) return;
      const s = g.value.activa;
      try {
        for (const d of x.value.map((l) => l.clave)) {
          if (g.value.activa !== s) break;
          await Ie(async () => {
            const l = $e.get(d);
            l && (oe.value = d, await l.refrescar());
          }, { vigente: () => g.value.activa === s });
        }
      } finally {
        oe.value = null;
      }
    }
    const X = O(null), re = O(null);
    let Re = null;
    function Ca(s, d) {
      var l, M;
      return ((M = (l = document.elementFromPoint(s, d)) == null ? void 0 : l.closest("[data-card]")) == null ? void 0 : M.dataset.card) ?? null;
    }
    function $a(s, d) {
      var l, M;
      return ((M = (l = document.elementFromPoint(s, d)) == null ? void 0 : l.closest(".gdc-tabs-bar [data-tab]")) == null ? void 0 : M.dataset.tab) ?? null;
    }
    function xa(s) {
      var l, M, $;
      const d = s.target.closest(".gdc-card__handle");
      q.value || !d || s.target.closest("button") || s.button > 0 || (X.value = ((l = d.closest("[data-card]")) == null ? void 0 : l.dataset.card) ?? null, X.value && (Re = x.value.map((N) => N.clave).join("|"), ($ = (M = s.currentTarget).setPointerCapture) == null || $.call(M, s.pointerId), s.preventDefault()));
    }
    function ka(s) {
      if (!X.value) return;
      const d = a.permitirNuevasPestanas ? $a(s.clientX, s.clientY) : null;
      if (re.value = d && d !== g.value.activa ? d : null, re.value) return;
      const l = Ca(s.clientX, s.clientY);
      if (!l || l === X.value) return;
      const M = x.value.findIndex((A) => A.clave === X.value), $ = x.value.findIndex((A) => A.clave === l);
      if (M === -1 || $ === -1) return;
      const [N] = x.value.splice(M, 1);
      x.value.splice($, 0, N);
    }
    function Te(s) {
      var $, N;
      if (!X.value) return;
      const d = X.value, l = re.value;
      if (X.value = null, re.value = null, (N = ($ = s.currentTarget).hasPointerCapture) != null && N.call($, s.pointerId) && s.currentTarget.releasePointerCapture(s.pointerId), l) {
        p(), wa(d, l);
        return;
      }
      const M = x.value.map((A) => A.clave);
      M.join("|") !== Re && z(Fe(g.value, g.value.activa, M));
    }
    function wa(s, d) {
      const l = g.value.pestanas.find((N) => N.id === d);
      if (!l || l.general) return;
      const M = g.value.activa;
      z((M === I ? Ge : qe)(g.value, M, d, s));
    }
    function Aa(s, d) {
      const l = x.value.map((N) => N.clave), M = l.indexOf(s.clave), $ = M + d;
      $ < 0 || $ >= l.length || (l.splice(M, 1), l.splice($, 0, s.clave), z(Fe(g.value, g.value.activa, l)));
    }
    return n({ actualizarTodas: Le, activar: _e }), (s, d) => f.value.length ? (b(), _("div", fn, [
      e.permitirNuevasPestanas || e.mostrarFiltro ? (b(), Y(xt, {
        key: 0,
        filtro: U.value,
        "onUpdate:filtro": d[0] || (d[0] = (l) => U.value = l),
        "permitir-nuevas-pestanas": e.permitirNuevasPestanas,
        "mostrar-filtro": e.mostrarFiltro,
        pestanas: w.value,
        activa: g.value.activa,
        actualizando: oe.value !== null,
        "destino-arrastre": re.value,
        onActualizar: Le,
        onActivar: _e,
        onAgregar: pa,
        onRenombrar: ba,
        onMover: fa,
        onReordenar: ga,
        onEliminar: ha
      }, null, 8, ["filtro", "permitir-nuevas-pestanas", "mostrar-filtro", "pestanas", "activa", "actualizando", "destino-arrastre"])) : D("", !0),
      y("div", {
        class: "gdc-grid",
        onPointerdown: xa,
        onPointermove: ka,
        onPointerup: Te,
        onPointercancel: Te
      }, [
        (b(!0), _(B, null, H(ye.value, (l, M) => {
          var $, N;
          return b(), _(B, {
            key: l.grupo ? "grupo_" + l.grupo : l.pestana + "/" + l.clave
          }, [
            l.grupo ? le((b(), _("div", {
              key: 0,
              class: "gdc-grupo",
              "data-grupo": l.grupo
            }, [
              d[2] || (d[2] = y("span", {
                class: "gdc-grupo__icono",
                "aria-hidden": "true"
              }, "▸", -1)),
              y("span", pn, T(l.nombre), 1),
              y("button", {
                type: "button",
                class: "gdc-btn gdc-btn--secondary gdc-btn--sm",
                onClick: (A) => va(l.grupo)
              }, " Ir a la pestaña ", 8, bn)
            ], 8, gn)), [
              [Ye, ma(l.grupo)]
            ]) : (b(), Y(it, {
              key: 1,
              ref_for: !0,
              ref: (A) => _a(l.clave, A),
              clave: l.clave,
              titulo: l.titulo,
              ancho: l.ancho,
              "ancho-elegido": l.anchoElegido,
              color: l.color,
              primera: q.value || (($ = ze.value.get(l.clave)) == null ? void 0 : $.primera),
              ultima: q.value || ((N = ze.value.get(l.clave)) == null ? void 0 : N.ultima),
              destinos: e.permitirNuevasPestanas ? L(Mt)(g.value, l.clave) : [],
              "sin-pestanas": !e.permitirNuevasPestanas,
              "en-otras": e.permitirNuevasPestanas && l.pestana !== L(I) && L(sa)(g.value, l.clave).length > 1,
              "puede-mover": e.permitirNuevasPestanas && l.pestana !== L(I),
              actualizando: l.clave === oe.value,
              colores: i.value,
              "menu-items": l.menuItems,
              config: l.config,
              onCambiarConfig: (A, Ma) => z(L(Rt)(g.value, l.pestana, l.clave, A, Ma)),
              class: K({ "gdc-card-celda--arrastrada": l.clave === X.value }),
              onCambiarAncho: (A) => z(L(zt)(g.value, l.pestana, l.clave, A)),
              onCambiarColor: (A) => z(L(Lt)(g.value, l.pestana, l.clave, A)),
              onMover: (A) => Aa(l, A),
              onMoverA: (A) => z(L(qe)(g.value, l.pestana, A, l.clave)),
              onCopiarA: (A) => z(L(Ge)(g.value, l.pestana, A, l.clave)),
              onQuitar: (A) => z(L(Gt)(g.value, l.pestana, l.clave)),
              onOcultar: (A) => z(L(Tt)(g.value, l.pestana, l.clave))
            }, {
              default: Oa(() => [
                k.value ? (b(), Y(Ke(l.componenteVue), Da({
                  key: 0,
                  ref_for: !0
                }, l.props || {}), null, 16)) : D("", !0)
              ]),
              _: 2
            }, 1032, ["clave", "titulo", "ancho", "ancho-elegido", "color", "primera", "ultima", "destinos", "sin-pestanas", "en-otras", "puede-mover", "actualizando", "colores", "menu-items", "config", "onCambiarConfig", "class", "onCambiarAncho", "onCambiarColor", "onMover", "onMoverA", "onCopiarA", "onQuitar", "onOcultar"]))
          ], 64);
        }), 128)),
        me.value.length && !q.value ? (b(), Y(gt, {
          key: 0,
          ocultas: me.value,
          onAbrir: ya
        }, null, 8, ["ocultas"])) : D("", !0),
        q.value && da.value ? (b(), _("div", hn, " Ninguna card de ninguna pestaña tiene «" + T(U.value.trim()) + "» en el título o el subtítulo. ", 1)) : D("", !0),
        !q.value && !x.value.length && !me.value.length ? (b(), _("div", yn, ' Esta pestaña no tiene cards. Se suman desde el engranaje de una card, con "Copiar a pestaña…" o "Mover a pestaña…". ')) : D("", !0)
      ], 32),
      ne.value ? (b(), Y(dn, {
        key: 1,
        dialogo: ne.value,
        onCerrar: d[1] || (d[1] = (l) => ne.value = null)
      }, null, 8, ["dialogo"])) : D("", !0)
    ])) : D("", !0);
  }
}, _n = (e, n) => {
  const t = e.__vccOpts || e;
  for (const [a, o] of n)
    t[a] = o;
  return t;
}, Cn = ["width", "height", "viewBox", "aria-label"], $n = ["d", "fill"], xn = ["d", "stroke"], kn = ["cx", "cy", "r", "fill"], wn = {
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
    const n = e, t = R(() => {
      const i = n.valores;
      if (!i.length) return [];
      const c = n.max !== null ? n.max : Math.max(...i, n.min), m = Math.max(c - n.min, 1e-6), v = i.length > 1 ? n.ancho / (i.length - 1) : n.ancho;
      return i.map((f, h) => {
        const k = i.length > 1 ? h * v : 0, g = Math.min(Math.max((f - n.min) / m, 0), 1), x = n.alto - g * n.alto;
        return [k, x];
      });
    }), a = R(() => t.value.length ? t.value.map(([i, c], m) => `${m === 0 ? "M" : "L"}${i.toFixed(2)},${c.toFixed(2)}`).join(" ") : ""), o = R(() => n.marcadores.length ? t.value.filter((i, c) => n.marcadores[c]) : []), r = R(() => {
      if (!t.value.length) return "";
      const i = t.value[t.value.length - 1], c = t.value[0];
      return `${a.value} L${i[0].toFixed(2)},${n.alto} L${c[0].toFixed(2)},${n.alto} Z`;
    });
    return (i, c) => (b(), _("svg", {
      width: e.ancho,
      height: e.alto,
      viewBox: `0 0 ${e.ancho} ${e.alto}`,
      role: "img",
      "aria-label": e.etiqueta,
      class: "gdc-sparkline"
    }, [
      y("title", null, T(e.etiqueta), 1),
      e.relleno && r.value ? (b(), _("path", {
        key: 0,
        d: r.value,
        class: "gdc-sparkline__area",
        fill: e.color
      }, null, 8, $n)) : D("", !0),
      y("path", {
        d: a.value,
        class: "gdc-sparkline__line",
        stroke: e.color,
        fill: "none"
      }, null, 8, xn),
      (b(!0), _(B, null, H(o.value, (m, v) => (b(), _("circle", {
        key: v,
        cx: m[0],
        cy: m[1],
        r: e.radioMarcador,
        fill: e.colorMarcador,
        class: "gdc-sparkline__marcador"
      }, null, 8, kn))), 128))
    ], 8, Cn));
  }
}, Dn = /* @__PURE__ */ _n(wn, [["__scopeId", "data-v-9a60a4be"]]);
function zn(e = []) {
  const n = ee([...e]);
  function t(o) {
    n.push(o);
  }
  function a() {
    return n;
  }
  return { cards: n, registrar: t, listar: a };
}
const An = "dashboard_cards";
function Ln(e, n = An) {
  const t = ee({});
  let a = !1;
  async function o() {
    if (!e || typeof e.cargar != "function") {
      a = !0;
      return;
    }
    try {
      const m = await e.cargar(n);
      m && typeof m == "object" && Object.assign(t, m);
    } catch (m) {
      console.warn("[vue-greenborn-dashboard-cards] Error cargando preferencias de cards:", m);
    } finally {
      a = !0;
    }
  }
  function r() {
    !e || typeof e.guardar != "function" || e.guardar(n, { ...t }).catch((m) => {
      console.warn("[vue-greenborn-dashboard-cards] Error guardando preferencias de cards:", m);
    });
  }
  function i(m, v) {
    t[m] = { ...t[m] || {}, ...v }, r();
  }
  function c(m) {
    return t[m] || {};
  }
  return { overrides: t, cargar: o, setOverride: i, getOverride: c, estaCargado: () => a };
}
export {
  Je as CLAVE_COINCIDENCIAS,
  Ze as CLAVE_CONFIG_CARD,
  aa as CLAVE_ELEMENTO_CARD,
  Pe as CLAVE_FILTRO,
  ea as CLAVE_REFRESCO,
  We as CLAVE_TEXTOS_CARD,
  be as COLORES_CARDS,
  gt as CardOcultas,
  Qe as ContextMenu,
  ua as DASHBOARD_CARDS_CONTEXT_KEY,
  it as DashboardCard,
  On as DashboardCardsGrid,
  I as ID_GENERAL,
  Be as INICIALES,
  dn as InternalDialog,
  ie as MAX_NOMBRE,
  ce as NOMBRE_GENERAL,
  rn as SelectorCardsOcultas,
  Dn as Sparkline,
  Ue as TabFormModal,
  xt as TabsBar,
  Wa as TextoResaltado,
  ta as VERSION,
  ge as activa,
  Dt as activar,
  Pt as addNewCards,
  Bt as agregarPestana,
  zt as cambiarAncho,
  Lt as cambiarColor,
  Rt as cambiarConfig,
  Ha as coincide,
  Ja as colorDe,
  It as conIniciales,
  Pt as conNuevas,
  Ge as copiarCard,
  vn as crearAdaptadorLocalStorage,
  zn as createCardRegistry,
  On as default,
  Mt as destinos,
  qt as eliminarPestana,
  Ie as encolar,
  Nn as enqueue,
  It as ensureInitialTabs,
  ue as errorDeNombre,
  Ve as leer,
  jt as mostrar,
  Mt as moveTargets,
  qe as moverCard,
  Ft as moverPestana,
  pe as normalizar,
  Ot as nuevoId,
  Tt as ocultar,
  Ya as partes,
  V as pestana,
  sa as pestanasCon,
  Se as pestanasInicialesDe,
  mn as provideDashboardCardsContext,
  Gt as quitarCard,
  En as registerRefresh,
  Vt as renombrar,
  Fe as reordenarCards,
  ia as reordenarPestanas,
  sa as tabsWithCard,
  tt as usarCola,
  Za as usarRefresco,
  Sn as useCardConfig,
  Ln as useCardPreferences,
  In as useDashboardCardsContext,
  Pn as useQueryQueue
};
//# sourceMappingURL=vue-greenborn-dashboard-cards.js.map
