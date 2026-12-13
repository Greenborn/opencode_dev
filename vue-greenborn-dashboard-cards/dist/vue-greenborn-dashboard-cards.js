import { ref as D, onMounted as Se, onBeforeUnmount as te, openBlock as b, createBlock as Y, Teleport as qe, createElementBlock as _, withModifiers as G, normalizeStyle as me, Fragment as B, renderList as X, createElementVNode as y, normalizeClass as K, toDisplayString as T, createCommentVNode as I, nextTick as xa, inject as Q, computed as R, watchEffect as Ee, createTextVNode as Ge, reactive as ee, provide as J, withDirectives as se, createVNode as ke, renderSlot as ka, vShow as Ue, watch as we, withKeys as $e, unref as L, vModelText as wa, vModelRadio as Aa, vModelCheckbox as Ma, resolveDynamicComponent as Xe, withCtx as Sa, mergeProps as Ea, markRaw as Te, defineAsyncComponent as Na } from "vue";
const Pa = {
  key: 0,
  class: "gdc-menu__sep",
  role: "separator"
}, Ia = {
  key: 1,
  class: "gdc-menu__item-wrap"
}, Oa = ["disabled", "onClick", "onMouseenter"], Da = {
  key: 1,
  class: "gdc-menu__icon",
  "aria-hidden": "true"
}, za = { class: "gdc-menu__label" }, La = {
  key: 2,
  class: "gdc-menu__arrow",
  "aria-hidden": "true"
}, Ra = ["onMouseenter"], Ta = {
  key: 0,
  class: "gdc-menu__sep",
  role: "separator"
}, ja = ["disabled", "onClick"], Ba = {
  key: 1,
  class: "gdc-menu__icon",
  "aria-hidden": "true"
}, Va = { class: "gdc-menu__label" }, He = {
  __name: "ContextMenu",
  props: {
    items: { type: Array, default: () => [] }
  },
  emits: ["select"],
  setup(e, { expose: n, emit: t }) {
    const a = t, o = D(!1), r = D(null), c = D({ left: 0, top: 0 }), s = D(null);
    function d(u) {
      var N;
      const g = (u == null ? void 0 : u.currentTarget) ?? (u == null ? void 0 : u.target) ?? u, w = ((N = g == null ? void 0 : g.getBoundingClientRect) == null ? void 0 : N.call(g)) ?? { left: 0, bottom: 0 };
      c.value = { left: w.left, top: w.bottom + 4 }, s.value = null, o.value = !0, xa(() => v());
    }
    function v() {
      const u = r.value;
      if (!u) return;
      const g = u.getBoundingClientRect(), w = 8;
      let { left: N, top: E } = c.value;
      g.right > window.innerWidth - w && (N = Math.max(w, window.innerWidth - g.width - w)), g.bottom > window.innerHeight - w && (E = Math.max(w, c.value.top - g.height - 8)), c.value = { left: N, top: E };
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
    function C(u) {
      var g;
      o.value && ((g = r.value) != null && g.contains(u == null ? void 0 : u.target) || f());
    }
    return Se(() => {
      document.addEventListener("pointerdown", $, !0), document.addEventListener("keydown", S), window.addEventListener("resize", C), window.addEventListener("scroll", C, !0);
    }), te(() => {
      document.removeEventListener("pointerdown", $, !0), document.removeEventListener("keydown", S), window.removeEventListener("resize", C), window.removeEventListener("scroll", C, !0);
    }), n({ open: d, close: f, toggle: h }), (u, g) => (b(), Y(qe, { to: "body" }, [
      o.value ? (b(), _("div", {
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
        (b(!0), _(B, null, X(e.items, (w, N) => (b(), _(B, { key: N }, [
          w != null && w.separator ? (b(), _("div", Pa)) : w ? (b(), _("div", Ia, [
            y("button", {
              type: "button",
              role: "menuitem",
              class: K(["gdc-menu__item", { "is-disabled": w.disabled, "is-active": s.value === N }]),
              disabled: w.disabled || !w.command && !w.items,
              onClick: (E) => p(w, N),
              onMouseenter: (E) => w.items && k(N)
            }, [
              w.colorHex || w.colorVar ? (b(), _("span", {
                key: 0,
                class: K(["gdc-menu__swatch", { "is-elegido": w.elegido }]),
                style: me({ background: w.colorHex || `var(${w.colorVar})` }),
                "aria-hidden": "true"
              }, null, 6)) : w.icon ? (b(), _("span", Da, T(w.icon), 1)) : I("", !0),
              y("span", za, T(w.label), 1),
              w.items ? (b(), _("span", La, "›")) : I("", !0)
            ], 42, Oa),
            w.items && s.value === N ? (b(), _("div", {
              key: 0,
              class: "gdc-menu gdc-menu--sub",
              role: "menu",
              onMouseenter: (E) => s.value = N
            }, [
              (b(!0), _(B, null, X(w.items, (E, Z) => (b(), _(B, { key: Z }, [
                E != null && E.separator ? (b(), _("div", Ta)) : E ? (b(), _("button", {
                  key: 1,
                  type: "button",
                  role: "menuitem",
                  class: K(["gdc-menu__item", { "is-disabled": E.disabled }]),
                  disabled: E.disabled,
                  onClick: (z) => p(E, N)
                }, [
                  E.colorHex || E.colorVar ? (b(), _("span", {
                    key: 0,
                    class: K(["gdc-menu__swatch", { "is-elegido": E.elegido }]),
                    style: me({ background: E.colorHex || `var(${E.colorVar})` }),
                    "aria-hidden": "true"
                  }, null, 6)) : E.icon ? (b(), _("span", Ba, T(E.icon), 1)) : I("", !0),
                  y("span", Va, T(E.label), 1)
                ], 10, ja)) : I("", !0)
              ], 64))), 128))
            ], 40, Ra)) : I("", !0)
          ])) : I("", !0)
        ], 64))), 128))
      ], 36)) : I("", !0)
    ]));
  }
}, Ne = Symbol("gdc_filtro_cards"), Ye = Symbol("gdc_textos_card"), Ke = Symbol("gdc_coincidencias_cards");
function ge(e) {
  return Array.from(String(e ?? ""), (n) => {
    const t = n.normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").toLowerCase();
    return t.length === n.length ? t : n.toLowerCase().slice(0, n.length).padEnd(n.length, " ");
  }).join("");
}
function Fa(e, n) {
  const t = ge(n).trim();
  return t ? ge(e).includes(t) : !0;
}
function qa(e, n) {
  const t = String(e ?? ""), a = ge(n).trim();
  if (!a) return [{ texto: t, marca: !1 }];
  const o = ge(t), r = [];
  let c = 0;
  for (let s = o.indexOf(a); s !== -1; s = o.indexOf(a, s + a.length))
    s > c && r.push({ texto: t.slice(c, s), marca: !1 }), r.push({ texto: t.slice(s, s + a.length), marca: !0 }), c = s + a.length;
  return c < t.length && r.push({ texto: t.slice(c), marca: !1 }), r;
}
const Ga = { class: "gdc-texto-resaltado" }, Ua = {
  key: 0,
  class: "gdc-coincidencia"
}, Xa = {
  __name: "TextoResaltado",
  props: { texto: { type: String, default: "" } },
  setup(e) {
    const n = e, t = Q(Ne, D("")), a = Q(Ye, null), o = Symbol("texto"), r = R(() => qa(n.texto, t.value));
    return a && (Ee(() => a.set(o, n.texto)), te(() => a.delete(o))), (c, s) => (b(), _("span", Ga, [
      (b(!0), _(B, null, X(r.value, (d, v) => (b(), _(B, { key: v }, [
        d.marca ? (b(), _("mark", Ua, T(d.texto), 1)) : (b(), _(B, { key: 1 }, [
          Ge(T(d.texto), 1)
        ], 64))
      ], 64))), 128))
    ]));
  }
}, pe = [
  { clave: "azul", nombre: "Azul", var: "--gdc-color-azul", hex: "#3b82f6" },
  { clave: "verde", nombre: "Verde", var: "--gdc-color-verde", hex: "#22c55e" },
  { clave: "amarillo", nombre: "Amarillo", var: "--gdc-color-amarillo", hex: "#eab308" },
  { clave: "naranja", nombre: "Naranja", var: "--gdc-color-naranja", hex: "#f97316" },
  { clave: "rojo", nombre: "Rojo", var: "--gdc-color-rojo", hex: "#ef4444" },
  { clave: "violeta", nombre: "Violeta", var: "--gdc-color-violeta", hex: "#8b5cf6" },
  { clave: "rosa", nombre: "Rosa", var: "--gdc-color-rosa", hex: "#ec4899" },
  { clave: "gris", nombre: "Gris", var: "--gdc-color-gris", hex: "#64748b" }
];
function Ha(e, n = pe) {
  return (n || pe).find((t) => t.clave === e) ?? null;
}
const Qe = Symbol("dashboard-cards-config");
function wn() {
  return Q(Qe, { obtener: () => {
  }, guardar: () => {
  } });
}
const We = Symbol("gdc_refresco_card");
function Ya(e) {
  const n = Q(We, null);
  n && (n(e), te(() => n(null)));
}
const An = Ya, Je = Symbol("gdc_elemento_card"), ve = [];
let xe = !1;
function Ka(e, n) {
  var o, r;
  const t = (o = e.elemento) == null ? void 0 : o.call(e), a = (r = n.elemento) == null ? void 0 : r.call(n);
  return !t || !a || t === a ? 0 : t.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}
async function Qa() {
  if (!xe) {
    for (xe = !0; ve.length; ) {
      ve.sort(Ka);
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
function Pe(e, { vigente: n = () => !0, elemento: t = null } = {}) {
  return new Promise((a) => {
    ve.push({ consulta: e, vigente: n, elemento: t, listo: a }), Qa();
  });
}
function Wa() {
  const e = Q(Je, null);
  let n = !0;
  return te(() => {
    n = !1;
  }), (t) => Pe(t, { vigente: () => n, elemento: e });
}
const Mn = Pe, Sn = Wa, Ja = ["data-card"], Za = { class: "gdc-card" }, et = ["data-help"], at = { class: "gdc-card__titulo" }, tt = {
  key: 0,
  class: "gdc-card__spinner",
  role: "status",
  "aria-label": "Actualizando"
}, nt = { class: "gdc-card__body" }, ot = {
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
    colores: { type: Array, default: () => pe },
    config: { type: Object, default: null },
    menuItems: { type: [Array, Function], default: () => [] }
  },
  emits: ["cambiarAncho", "cambiarColor", "mover", "ocultar", "moverA", "copiarA", "quitar", "cambiarConfig"],
  setup(e, { expose: n, emit: t }) {
    const a = e, o = t, r = Q(Ne, D("")), c = ee(/* @__PURE__ */ new Map());
    J(Ye, c);
    const s = R(() => [...c.values()].some((u) => Fa(u, r.value))), d = Q(Ke, null);
    d && (Ee(() => d.set(a.clave, s.value)), te(() => d.delete(a.clave)));
    const v = R(() => Ha(a.color, a.colores)), f = (u) => a.destinos.length ? a.destinos.map((g) => ({ label: g.nombre, command: () => o(u, g.id) })) : void 0;
    J(Qe, {
      obtener: (u) => {
        var g;
        return (g = a.config) == null ? void 0 : g[u];
      },
      guardar: (u, g) => o("cambiarConfig", u, g)
    });
    let h = null;
    J(We, (u) => {
      h = u;
    }), n({
      refrescar: () => h ? Promise.resolve(h()) : null
    });
    const k = D(null);
    J(Je, () => k.value);
    const p = D(), $ = R(() => {
      const u = typeof a.menuItems == "function" ? a.menuItems({ clave: a.clave, titulo: a.titulo }) : a.menuItems;
      return Array.isArray(u) ? u.filter(Boolean) : [];
    }), S = R(() => [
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
      ...a.sinPestanas ? [] : [{ label: "Copiar a pestaña…", icon: "⧉", disabled: !a.destinos.length, items: f("copiarA") }],
      ...a.enOtras ? [{ label: "Quitar de esta pestaña", icon: "⊖", command: () => o("quitar") }] : [],
      { separator: !0 },
      { label: "Ocultar card", icon: "◌", command: () => o("ocultar") }
    ]);
    function C(u) {
      p.value.open(u);
    }
    return (u, g) => se((b(), _("div", {
      ref_key: "raiz",
      ref: k,
      class: K(["gdc-card-celda", [`gdc-card-celda--ancho-${e.ancho}`, { "gdc-card-celda--con-color": v.value, "gdc-card-celda--actualizando": e.actualizando }]]),
      style: me(v.value ? { "--gdc-dash-color": v.value.var ? `var(${v.value.var}, ${v.value.hex})` : v.value.hex } : null),
      "data-card": e.clave
    }, [
      y("div", Za, [
        y("div", {
          class: "gdc-card__header gdc-card__handle",
          "data-help": e.primera ? "gdc-dashboard-arrastre" : void 0
        }, [
          g[1] || (g[1] = y("span", {
            class: "gdc-card__drag",
            "aria-hidden": "true"
          }, "⠿", -1)),
          y("span", at, [
            ke(Xa, { texto: e.titulo }, null, 8, ["texto"])
          ]),
          e.actualizando ? (b(), _("span", tt, "⟳")) : I("", !0),
          y("button", {
            type: "button",
            class: "gdc-card__gear",
            "aria-label": "Configurar card",
            title: "Configurar",
            onPointerdown: g[0] || (g[0] = G(() => {
            }, ["stop"])),
            onClick: G(C, ["stop"])
          }, "⚙", 32)
        ], 8, et),
        y("div", nt, [
          ka(u.$slots, "default")
        ])
      ]),
      ke(He, {
        ref_key: "menu",
        ref: p,
        items: S.value
      }, null, 8, ["items"])
    ], 14, Ja)), [
      [Ue, s.value]
    ]);
  }
}, rt = {
  class: "gdc-card-celda gdc-card-celda--ancho-1 gdc-card-celda--ocultas",
  "data-gdc-card-ocultas": ""
}, st = { class: "gdc-card" }, lt = { class: "gdc-card__body gdc-card__body--center" }, ct = { class: "gdc-ocultas__num" }, it = { class: "gdc-ocultas__texto" }, ut = {
  __name: "CardOcultas",
  props: {
    ocultas: { type: Array, required: !0 }
  },
  emits: ["abrir"],
  setup(e, { emit: n }) {
    const t = n;
    return (a, o) => (b(), _("div", rt, [
      y("div", st, [
        o[1] || (o[1] = y("div", { class: "gdc-card__header" }, [
          y("span", { class: "gdc-card__titulo" }, "Cards ocultas")
        ], -1)),
        y("div", lt, [
          y("b", ct, T(e.ocultas.length), 1),
          y("button", {
            type: "button",
            class: "gdc-btn gdc-btn--info",
            onClick: o[0] || (o[0] = (r) => t("abrir"))
          }, "Mostrar cards"),
          y("small", it, T(e.ocultas.length === 1 ? "1 card que no se muestra" : `${e.ocultas.length} cards que no se muestran`), 1)
        ])
      ])
    ]));
  }
}, dt = { class: "gdc-tabs-bar" }, mt = ["data-tab", "aria-selected", "onClick", "onKeydown"], vt = { class: "gdc-tab__name" }, ft = ["aria-label", "onClick"], gt = {
  key: 2,
  class: "gdc-tabs__filter"
}, pt = ["value"], bt = 5, ht = {
  __name: "TabsBar",
  props: {
    pestanas: { type: Array, required: !0 },
    activa: { type: String, required: !0 },
    actualizando: { type: Boolean, default: !1 },
    filtro: { type: String, default: "" },
    permitirNuevasPestanas: { type: Boolean, default: !0 },
    mostrarFiltro: { type: Boolean, default: !0 }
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
    we(() => a.pestanas, (C) => {
      r.value = [...C];
    }, { immediate: !0 });
    const c = D(), s = D([]);
    function d(C, u, g) {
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
      ], c.value.open(C);
    }
    const v = D(null);
    let f = null, h = null, k = null;
    function p(C) {
      if (C.button > 0 || C.target.closest("button")) return;
      const u = C.target.closest("[data-tab]");
      u && (C.pointerType === "touch" && !C.target.closest(".gdc-tab__handle") || (f = u.dataset.tab, h = { x: C.clientX, y: C.clientY }));
    }
    function $(C) {
      var E, Z, z, U;
      if (!f) return;
      if (!v.value) {
        if (Math.hypot(C.clientX - h.x, C.clientY - h.y) < bt) return;
        v.value = f, k = r.value.map((q) => q.id).join("|"), (Z = (E = C.currentTarget).setPointerCapture) == null || Z.call(E, C.pointerId);
      }
      const u = (U = (z = document.elementFromPoint(C.clientX, C.clientY)) == null ? void 0 : z.closest("[data-tab]")) == null ? void 0 : U.dataset.tab;
      if (!u || u === v.value) return;
      const g = r.value.findIndex((q) => q.id === v.value), w = r.value.findIndex((q) => q.id === u), [N] = r.value.splice(g, 1);
      r.value.splice(w, 0, N);
    }
    function S(C) {
      var g, w;
      if (f = null, !v.value) return;
      v.value = null, (w = (g = C.currentTarget).hasPointerCapture) != null && w.call(g, C.pointerId) && C.currentTarget.releasePointerCapture(C.pointerId);
      const u = r.value.map((N) => N.id);
      u.join("|") !== k && o("reordenar", u);
    }
    return n({ abrirMenu: d }), (C, u) => (b(), _("div", dt, [
      e.permitirNuevasPestanas ? (b(), _("div", {
        key: 0,
        class: "gdc-tabs-scroll",
        role: "tablist",
        "aria-label": "Pestañas del dashboard",
        onPointerdown: p,
        onPointermove: $,
        onPointerup: S,
        onPointercancel: S
      }, [
        (b(!0), _(B, null, X(r.value, (g, w) => (b(), _("div", {
          key: g.id,
          role: "tab",
          tabindex: "0",
          class: K(["gdc-tab", { "is-activa": g.id === e.activa, "is-arrastrada": g.id === v.value }]),
          "data-tab": g.id,
          "aria-selected": g.id === e.activa,
          onClick: (N) => o("activar", g.id),
          onKeydown: [
            $e(G((N) => o("activar", g.id), ["prevent"]), ["enter"]),
            $e(G((N) => o("activar", g.id), ["prevent"]), ["space"])
          ]
        }, [
          u[5] || (u[5] = y("span", {
            class: "gdc-tab__handle",
            "aria-hidden": "true"
          }, "⠿", -1)),
          y("span", vt, T(g.nombre), 1),
          y("button", {
            type: "button",
            class: "gdc-tab__menu",
            "aria-label": `Opciones de la pestaña ${g.nombre}`,
            title: "Opciones",
            onPointerdown: u[0] || (u[0] = G(() => {
            }, ["stop"])),
            onClick: G((N) => d(N, g, w), ["stop"])
          }, "⋯", 40, ft)
        ], 42, mt))), 128))
      ], 32)) : I("", !0),
      e.permitirNuevasPestanas ? (b(), _("button", {
        key: 1,
        type: "button",
        class: "gdc-tabs__add",
        "aria-label": "Agregar pestaña",
        title: "Agregar pestaña",
        onClick: u[1] || (u[1] = (g) => o("agregar"))
      }, "+")) : I("", !0),
      e.mostrarFiltro ? (b(), _("div", gt, [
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
          onInput: u[2] || (u[2] = (g) => o("update:filtro", g.target.value)),
          onKeydown: u[3] || (u[3] = $e((g) => o("update:filtro", ""), ["esc"]))
        }, null, 40, pt),
        e.filtro ? (b(), _("button", {
          key: 0,
          type: "button",
          class: "gdc-tabs__filter-clear",
          "aria-label": "Limpiar filtro",
          title: "Limpiar filtro",
          onClick: u[4] || (u[4] = (g) => o("update:filtro", ""))
        }, "×")) : I("", !0)
      ])) : I("", !0),
      ke(He, {
        ref_key: "menu",
        ref: c,
        items: s.value
      }, null, 8, ["items"])
    ]));
  }
}, Ze = 2, O = "general", le = "Todas", je = 2, ce = 40, ea = [1, 2, 3, 4];
function aa(e) {
  const n = typeof e == "string" ? e : e == null ? void 0 : e.clave;
  if (typeof n != "string" || !n) return null;
  const t = { clave: n };
  ea.includes(e == null ? void 0 : e.ancho) && (t.ancho = e.ancho), typeof (e == null ? void 0 : e.color) == "string" && e.color && (t.color = e.color);
  const a = yt(e == null ? void 0 : e.config);
  return a && (t.config = a), t;
}
const ta = (e) => typeof e == "string" || typeof e == "boolean" || Number.isFinite(e);
function yt(e) {
  if (!e || typeof e != "object" || Array.isArray(e)) return null;
  const n = Object.entries(e).filter(([, t]) => ta(t));
  return n.length ? Object.fromEntries(n) : null;
}
function Ae(e = [], n = []) {
  return { id: O, nombre: le, general: !0, cards: e, ocultas: n };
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
function Me(e) {
  const n = [], t = (a) => {
    if (typeof a != "string") return;
    const o = a.trim();
    o && !n.some((r) => j(r) === j(o)) && n.push(o);
  };
  t(e == null ? void 0 : e.pestanaDefault), t(e == null ? void 0 : e.pestanaInicial);
  for (const a of (e == null ? void 0 : e.categorias) ?? []) t(a);
  return n;
}
function Ct(e, n = null) {
  var c;
  const t = [], a = [], o = Object.entries(e ?? {}).filter(([, s]) => s && typeof s == "object").map(([s, d]) => ({ clave: s, ...aa(d) })), r = new Map((n ?? []).map((s, d) => [s.clave, d]));
  o.sort((s, d) => (r.get(s.clave) ?? Number.MAX_SAFE_INTEGER) - (r.get(d.clave) ?? Number.MAX_SAFE_INTEGER));
  for (const s of o)
    (c = e[s.clave]) != null && c.oculta ? a.push(s) : t.push(s);
  return {
    version: Ze,
    activa: O,
    pestanas: [Ae(t, a)]
  };
}
function Be(e, n = null) {
  const t = e && typeof e == "object" ? e : {}, a = Array.isArray(t.pestanas) ? t : Ct(t, n), o = /* @__PURE__ */ new Set(), r = [];
  for (const f of a.pestanas) {
    if (!f || typeof f != "object" || typeof f.id != "string" || !f.id || o.has(f.id)) continue;
    const h = f.id === O, k = h ? le : typeof f.nombre == "string" ? f.nombre.trim().slice(0, ce).trim() : "";
    if (!k) continue;
    const p = /* @__PURE__ */ new Set(), $ = (u) => (Array.isArray(u) ? u : []).map(aa).filter((g) => !g || p.has(g.clave) ? !1 : (p.add(g.clave), !0)), S = $(f.cards), C = $(f.ocultas);
    o.add(f.id), r.push(h ? Ae(S, C) : { id: f.id, nombre: k, cards: S, ocultas: C });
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
  s.some((f) => f.id === O) || s.unshift(Ae());
  const d = s.some((f) => f.id === a.activa) ? a.activa : O, v = oa(t);
  return { version: Ze, activa: d, ...v ? { iniciales: v } : {}, pestanas: s };
}
function V(e, n) {
  return e.pestanas.find((t) => t.id === n) ?? null;
}
function fe(e) {
  return V(e, e.activa) ?? V(e, O);
}
function W(e, n) {
  return e.cards.some((t) => t.clave === n) || e.ocultas.some((t) => t.clave === n);
}
function na(e, n) {
  return e.pestanas.filter((t) => W(t, n));
}
function $t(e, n) {
  return e.pestanas.filter((t) => !W(t, n)).map((t) => ({ id: t.id, nombre: t.nombre }));
}
function xt(e, n, t) {
  const a = n.filter((c) => re(t, c.clave)), o = n.filter((c) => !re(t, c.clave));
  let r = 0;
  return e.cards.forEach((c, s) => {
    re(t, c.clave) && (r = s + 1);
  }), { ...e, cards: [...a, ...e.cards.slice(0, r), ...o, ...e.cards.slice(r)] };
}
function kt(e, n) {
  const t = "i_" + j(n).normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").replace(/[^a-z0-9]+/g, "_");
  let a = t;
  for (let o = 2; e.pestanas.some((r) => r.id === a); o++) a = `${t}_${o}`;
  return a;
}
function wt(e, n) {
  const t = j(n);
  return e.pestanas.find((a) => j(a.nombre) === t) ?? null;
}
function oa(e) {
  return (e == null ? void 0 : e.iniciales) === !0 ? 1 : Number.isInteger(e == null ? void 0 : e.iniciales) && e.iniciales > 0 ? e.iniciales : 0;
}
function ra(e) {
  return (e ?? []).map((n) => typeof n == "string" ? { clave: n, tipo: "NUMERO" } : n);
}
function At(e, n) {
  const t = ra(n), a = t.filter((s) => !e.pestanas.some((d) => W(d, s.clave)));
  if (!a.length) return e;
  const o = /* @__PURE__ */ new Map(), r = (s, d) => o.set(s, [...o.get(s) ?? [], { clave: d }]);
  for (const s of a) {
    r(O, s.clave);
    for (const d of Me(s)) {
      const v = wt(e, d);
      v && v.id !== O && r(v.id, s.clave);
    }
  }
  let c = e;
  for (const [s, d] of o) c = F(c, s, (v) => xt(v, d, t));
  return c;
}
function Mt(e, n) {
  const t = oa(e);
  if (t >= je) return e;
  const a = ra(n), o = (v) => [...v.filter((f) => re(a, f.clave)), ...v.filter((f) => !re(a, f.clave))], r = (v, f) => {
    for (const h of [V(v, O), ...v.pestanas]) {
      if (h.cards.some((k) => k.clave === f)) return { e: h.cards.find((k) => k.clave === f), oculta: !1 };
      if (h.ocultas.some((k) => k.clave === f)) return { e: h.ocultas.find((k) => k.clave === f), oculta: !0 };
    }
    return { e: null, oculta: !1 };
  };
  let c = { ...e, iniciales: je };
  if (t < 1) {
    const v = [];
    for (const f of a)
      for (const h of Me(f))
        v.some((k) => j(k) === j(h)) || v.push(h);
    for (const f of v) {
      if (ie(c, f)) continue;
      const h = [], k = [];
      for (const p of a.filter(($) => Me($).some((S) => j(S) === j(f)))) {
        const { e: $, oculta: S } = r(c, p.clave);
        (S ? k : h).push(ae($, p.clave));
      }
      !h.length && !k.length || (c = { ...c, pestanas: [...c.pestanas, { id: kt(c, f), nombre: f, cards: o(h), ocultas: k }] });
    }
  }
  const s = V(c, O), d = a.filter((v) => !W(s, v.clave)).map((v) => ae(r(c, v.clave).e, v.clave));
  return F(c, O, (v) => ({ ...v, cards: o([...v.cards, ...d]) }));
}
function ie(e, n, t = null) {
  const a = String(n ?? "").trim();
  return a ? a.length > ce ? `El nombre no puede pasar de ${ce} caracteres.` : j(a) === j(le) ? `"${le}" es el nombre de la pestaña fija.` : e.pestanas.some((o) => o.id !== t && j(o.nombre) === j(a)) ? "Ya hay una pestaña con ese nombre." : null : "El nombre es obligatorio.";
}
function F(e, n, t) {
  return { ...e, pestanas: e.pestanas.map((a) => a.id === n ? t(a) : a) };
}
function Ie(e, n) {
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
function St(e, n = Math.random) {
  let t;
  do
    t = "p" + Math.floor(n() * 36 ** 6).toString(36).padStart(6, "0");
  while (e.pestanas.some((a) => a.id === t));
  return t;
}
function Et(e, n) {
  return V(e, n) ? { ...e, activa: n } : e;
}
function Ve(e, n, t) {
  return F(e, n, (a) => {
    const o = new Set(t), r = new Map(a.cards.map((d) => [d.clave, d]));
    let c = 0;
    const s = a.cards.map((d) => o.has(d.clave) ? r.get(t[c++]) ?? d : d);
    return { ...a, cards: s };
  });
}
function Nt(e, n, t, a) {
  return F(e, n, (o) => ({
    ...o,
    cards: o.cards.map((r) => {
      if (r.clave !== t) return r;
      const c = Ie(r, "ancho");
      return ea.includes(a) ? { ...c, ancho: a } : c;
    })
  }));
}
function Pt(e, n, t, a) {
  return F(e, n, (o) => ({
    ...o,
    cards: o.cards.map((r) => {
      if (r.clave !== t) return r;
      const c = Ie(r, "color");
      return typeof a == "string" && a ? { ...c, color: a } : c;
    })
  }));
}
function It(e, n, t, a, o) {
  var v, f;
  const r = V(e, n), c = r && ue(r, t);
  if (!c) return e;
  const s = o == null;
  if (!s && !ta(o) || (s ? ((v = c.config) == null ? void 0 : v[a]) === void 0 : ((f = c.config) == null ? void 0 : f[a]) === o)) return e;
  const d = (h) => {
    if (h.clave !== t) return h;
    const k = { ...h.config, [a]: o };
    return s && delete k[a], Object.keys(k).length ? { ...h, config: k } : Ie(h, "config");
  };
  return F(e, n, (h) => ({ ...h, cards: h.cards.map(d), ocultas: h.ocultas.map(d) }));
}
function Ot(e, n, t) {
  return F(e, n, (a) => {
    const o = a.cards.find((r) => r.clave === t);
    return o ? { ...a, cards: a.cards.filter((r) => r !== o), ocultas: [...a.ocultas, o] } : a;
  });
}
function Dt(e, n, t) {
  return F(e, n, (a) => {
    const o = t.map((r) => a.ocultas.find((c) => c.clave === r)).filter(Boolean);
    return { ...a, cards: [...a.cards, ...o], ocultas: a.ocultas.filter((r) => !o.includes(r)) };
  });
}
function zt(e, n, t = [], a = St(e)) {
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
  let s = o.id === O ? e : F(e, o.id, (d) => [...c].reduce(Oe, d));
  return s = { ...s, pestanas: [...s.pestanas, { id: a, nombre: String(n).trim(), cards: r, ocultas: [] }] }, Et(s, a);
}
function Lt(e, n, t) {
  return n === O || ie(e, t, n) ? e : F(e, n, (a) => ({ ...a, nombre: String(t).trim() }));
}
function sa(e, n) {
  const t = new Map(e.pestanas.map((r) => [r.id, r])), a = n.map((r) => t.get(r)).filter(Boolean), o = e.pestanas.filter((r) => !a.includes(r));
  return { ...e, pestanas: [...a, ...o] };
}
function Rt(e, n, t) {
  const a = e.pestanas.map((c) => c.id), o = a.indexOf(n), r = o + t;
  return o === -1 || r < 0 || r >= a.length ? e : (a.splice(o, 1), a.splice(r, 0, n), sa(e, a));
}
function Tt(e, n) {
  const t = V(e, n);
  if (!t || n === O) return e;
  const a = V(e, O), o = t.cards.filter((s) => !W(a, s.clave)), r = t.ocultas.filter((s) => !W(a, s.clave)), c = F(e, O, (s) => ({
    ...s,
    cards: [...s.cards, ...o],
    ocultas: [...s.ocultas, ...r]
  }));
  return {
    ...c,
    activa: c.activa === n ? O : c.activa,
    pestanas: c.pestanas.filter((s) => s.id !== n)
  };
}
function jt(e, n, t, a) {
  if (n === O) return e;
  const o = V(e, n), r = V(e, t), c = o && ue(o, a);
  if (!c || !r || W(r, a)) return e;
  const s = F(e, n, (d) => Oe(d, a));
  return F(s, t, (d) => ({ ...d, cards: [...d.cards, ae(c, a)] }));
}
function Bt(e, n, t, a) {
  const o = V(e, n), r = V(e, t);
  if (!o || !r || W(r, a)) return e;
  const c = ue(o, a);
  return c ? F(e, t, (s) => ({ ...s, cards: [...s.cards, ae(c, a)] })) : e;
}
function Vt(e, n, t) {
  return n === O || na(e, t).filter((a) => a.id !== n).length === 0 ? e : F(e, n, (a) => Oe(a, t));
}
const Ft = {
  class: "gdc-form__label",
  for: "gdc-tab-nombre"
}, qt = ["maxlength"], Gt = {
  key: 0,
  class: "gdc-form__error"
}, Ut = { class: "gdc-form__row-label" }, Xt = { class: "gdc-form__choices" }, Ht = ["onUpdate:modelValue", "name", "value"], Yt = { class: "gdc-form__footer" }, Kt = ["disabled"], Fe = {
  __name: "TabFormModal",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(e) {
    const n = e, t = n.parametros.modelo, a = n.parametros.cards ?? [], o = n.parametros.modo ?? "alta", r = D(!1), c = R(() => n.parametros.validar(t.nombre)), s = { label: "No incluir", value: "no" }, d = { label: "Mover", value: "mover" }, v = { label: "Copiar", value: "copiar" };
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
      const p = a.map((C) => ({ clave: C.clave, accion: t.elecciones[C.clave] })).filter((C) => C.accion === "mover" || C.accion === "copiar");
      (S = ($ = n.parametros).onGuardar) == null || S.call($, { nombre: t.nombre, elecciones: p }), h();
    }
    return Ee(() => {
      t.nombre && (r.value = !0);
    }), (p, $) => (b(), _("form", {
      class: "gdc-form",
      onSubmit: G(k, ["prevent"])
    }, [
      y("label", Ft, [
        $[2] || ($[2] = y("b", null, "Nombre", -1)),
        se(y("input", {
          id: "gdc-tab-nombre",
          "onUpdate:modelValue": $[0] || ($[0] = (S) => L(t).nombre = S),
          class: K(["gdc-form__input", { "is-invalid": r.value && !!c.value }]),
          maxlength: L(ce),
          autocomplete: "off",
          autofocus: "",
          onBlur: $[1] || ($[1] = (S) => r.value = !0)
        }, null, 42, qt), [
          [wa, L(t).nombre]
        ]),
        r.value && c.value ? (b(), _("small", Gt, T(c.value), 1)) : I("", !0)
      ]),
      L(a).length ? (b(), _(B, { key: 0 }, [
        $[3] || ($[3] = y("div", { class: "gdc-form__hint" }, [
          y("b", null, "Cards"),
          y("small", null, ' "Mover" la saca de la pestaña en la que estás; "Copiar" la deja donde está. Las cards que no están en esta pestaña sólo se pueden copiar, y desde "Todas" también: esa pestaña tiene todas. ')
        ], -1)),
        (b(!0), _(B, null, X(L(a), (S) => (b(), _("div", {
          key: S.clave,
          class: "gdc-form__row"
        }, [
          y("span", Ut, T(S.titulo), 1),
          y("span", Xt, [
            (b(!0), _(B, null, X(f(S), (C) => (b(), _("label", {
              key: C.value,
              class: "gdc-form__choice"
            }, [
              se(y("input", {
                "onUpdate:modelValue": (u) => L(t).elecciones[S.clave] = u,
                type: "radio",
                name: `gdc-eleccion-${S.clave}`,
                value: C.value
              }, null, 8, Ht), [
                [Aa, L(t).elecciones[S.clave]]
              ]),
              Ge(" " + T(C.label), 1)
            ]))), 128))
          ])
        ]))), 128))
      ], 64)) : I("", !0),
      y("div", Yt, [
        y("button", {
          type: "button",
          class: "gdc-btn gdc-btn--secondary",
          onClick: h
        }, "Cancelar"),
        y("button", {
          type: "submit",
          class: "gdc-btn gdc-btn--success",
          disabled: !!c.value
        }, T(L(o) === "renombrar" ? "Guardar" : "Crear"), 9, Kt)
      ])
    ], 32));
  }
}, Qt = { class: "gdc-form" }, Wt = { class: "gdc-form__check gdc-form__check--all" }, Jt = ["checked"], Zt = ["value"], en = { class: "gdc-form__footer" }, an = ["disabled"], tn = {
  __name: "SelectorCardsOcultas",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(e) {
    const n = e, t = n.parametros.ocultas ?? [], a = D([]), o = R(() => t.length > 0 && a.value.length === t.length);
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
    return (d, v) => (b(), _("div", Qt, [
      y("label", Wt, [
        y("input", {
          type: "checkbox",
          checked: o.value,
          onChange: v[0] || (v[0] = (f) => r(f.target.checked))
        }, null, 40, Jt),
        v[2] || (v[2] = y("b", null, "Seleccionar todas", -1))
      ]),
      (b(!0), _(B, null, X(L(t), (f) => (b(), _("div", {
        key: f.clave,
        class: "gdc-form__check"
      }, [
        se(y("input", {
          "onUpdate:modelValue": v[1] || (v[1] = (h) => a.value = h),
          type: "checkbox",
          value: f.clave
        }, null, 8, Zt), [
          [Ma, a.value]
        ]),
        y("span", null, T(f.titulo), 1)
      ]))), 128)),
      y("div", en, [
        y("button", {
          type: "button",
          class: "gdc-btn gdc-btn--secondary",
          onClick: c
        }, "Cancelar"),
        y("button", {
          type: "button",
          class: "gdc-btn gdc-btn--info",
          disabled: !a.value.length,
          onClick: s
        }, " Mostrar ", 8, an)
      ])
    ]));
  }
}, nn = ["aria-label"], on = { class: "gdc-dialog__header" }, rn = { class: "gdc-dialog__title" }, sn = { class: "gdc-dialog__body" }, ln = {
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
    return Se(() => document.addEventListener("keydown", a)), te(() => document.removeEventListener("keydown", a)), (o, r) => (b(), Y(qe, { to: "body" }, [
      y("div", {
        class: "gdc-dialog-overlay",
        role: "presentation",
        onPointerdown: r[1] || (r[1] = G((c) => t("cerrar"), ["self"]))
      }, [
        y("div", {
          class: "gdc-dialog",
          role: "dialog",
          "aria-modal": "true",
          "aria-label": e.dialogo.titulo
        }, [
          y("div", on, [
            y("h3", rn, T(e.dialogo.titulo), 1),
            y("button", {
              type: "button",
              class: "gdc-dialog__close",
              "aria-label": "Cerrar",
              onClick: r[0] || (r[0] = (c) => t("cerrar"))
            }, "×")
          ]),
          y("div", sn, [
            (b(), Y(Xe(e.dialogo.componente), {
              parametros: e.dialogo.props
            }, null, 8, ["parametros"]))
          ])
        ], 8, nn)
      ], 32)
    ]));
  }
}, la = Symbol("dashboard-cards-context");
function cn(e) {
  J(la, e || {});
}
function En() {
  const e = Q(la, null);
  return e || console.warn(
    '[vue-greenborn-dashboard-cards] No se encontró contexto. Usar provideDashboardCardsContext() o la prop "contexto" de DashboardCardsGrid.'
  ), e || {};
}
function un({ prefijo: e = "gdc:", almacen: n } = {}) {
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
const dn = {
  key: 0,
  class: "gdc-grid-wrapper"
}, mn = ["data-grupo"], vn = { class: "gdc-grupo__nombre" }, fn = ["onClick"], gn = {
  key: 1,
  class: "gdc-pestana-vacia"
}, pn = {
  key: 2,
  class: "gdc-pestana-vacia"
}, Nn = {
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
    cn(a.contexto);
    const r = R(() => a.contexto || {}), c = R(() => a.colores || r.value.colores || pe), s = /* @__PURE__ */ new Map();
    function d(l) {
      const m = l.componente;
      return m == null ? null : typeof m == "function" ? (s.has(l.clave) || s.set(l.clave, Te(Na(m))), s.get(l.clave)) : (s.has(l.clave) || s.set(l.clave, Te(m)), s.get(l.clave));
    }
    function v(l) {
      return l.permiso ? typeof r.value.tienePermiso != "function" || r.value.tienePermiso(l.permiso) : !0;
    }
    const f = R(() => {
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
    const k = D(!1), p = D(Be(null)), $ = D([]);
    function S() {
      const l = f.value;
      p.value = Mt(At(Be(h, l), l), l);
    }
    function C(l, m) {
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
    const u = () => a.permitirNuevasPestanas ? fe(p.value) : V(p.value, O) ?? fe(p.value);
    function g() {
      const l = new Map(f.value.map((i) => [i.clave, i])), m = u();
      $.value = m.cards.filter((i) => l.has(i.clave)).map((i) => ({ ...C(l.get(i.clave), i), pestana: m.id }));
    }
    we(f, S, { immediate: !0 }), we(p, g, { immediate: !0 });
    const w = R(() => p.value.pestanas.map((l) => ({ id: l.id, nombre: l.nombre, general: !!l.general }))), N = a.almacenamiento === "localStorage" ? un() : null, E = () => r.value.preferencias ?? N;
    Se(async () => {
      const l = E();
      try {
        h = typeof (l == null ? void 0 : l.cargar) == "function" ? await l.cargar(a.preferenciasClave) : null;
      } catch (m) {
        console.warn("[vue-greenborn-dashboard-cards] Error cargando preferencias de cards:", m), h = null;
      } finally {
        S(), k.value = !0;
      }
    });
    function Z() {
      if (!k.value) return;
      const l = p.value;
      o("preferencia-cambiada", l);
      const m = E();
      typeof (m == null ? void 0 : m.guardar) == "function" && Promise.resolve(m.guardar(a.preferenciasClave, l)).catch((i) => {
        console.warn("[vue-greenborn-dashboard-cards] Error guardando preferencias de cards:", i);
      });
    }
    function z(l) {
      !l || l === p.value || (p.value = l, Z());
    }
    const U = D("");
    J(Ne, U);
    const q = R(() => a.mostrarFiltro && U.value.trim() !== ""), be = ee(/* @__PURE__ */ new Map());
    J(Ke, be);
    const ca = R(() => ![...be.values()].some(Boolean)), he = R(() => {
      if (!q.value) return $.value;
      const l = new Map(f.value.map((x) => [x.clave, x])), m = /* @__PURE__ */ new Set(), i = [], M = [...p.value.pestanas.filter((x) => !x.general), ...p.value.pestanas.filter((x) => x.general)];
      for (const x of M) {
        const P = x.cards.filter((A) => l.has(A.clave) && !m.has(A.clave));
        if (P.length) {
          i.push({ grupo: x.id, nombre: x.nombre, claves: P.map((A) => A.clave) });
          for (const A of P)
            m.add(A.clave), i.push({ ...C(l.get(A.clave), A), pestana: x.id });
        }
      }
      return i;
    }), De = R(() => {
      const l = /* @__PURE__ */ new Map(), m = he.value.filter((i) => !i.grupo);
      return m.forEach((i, M) => l.set(i.clave, { primera: M === 0, ultima: M === m.length - 1 })), l;
    });
    function ia(l) {
      const m = he.value.find((i) => i.grupo === l);
      return !!(m != null && m.claves.some((i) => be.get(i)));
    }
    function ua(l) {
      U.value = "", ye(l);
    }
    function ye(l) {
      U.value = "", l !== p.value.activa && z({ ...p.value, activa: l });
    }
    function da(l, m) {
      z(Rt(p.value, l, m));
    }
    function ma(l) {
      z(sa(p.value, l));
    }
    const ne = D(null);
    function _e(l, m, i, M) {
      let x = () => {
      };
      const P = { ...i, cerrar: () => x() };
      if (typeof r.value.abrirModal == "function") {
        const A = r.value.abrirModal(l, m, P, M);
        x = () => {
          typeof (A == null ? void 0 : A.cerrar) == "function" ? A.cerrar() : typeof r.value.cerrarModal == "function" && (A == null ? void 0 : A.code) != null && r.value.cerrarModal(A.code);
        };
      } else
        ne.value = { componente: l, titulo: m, props: P, opciones: M }, x = () => {
          ne.value = null;
        };
    }
    function va() {
      const l = fe(p.value), m = (x) => !l.general && (l.cards.some((P) => P.clave === x) || l.ocultas.some((P) => P.clave === x)), i = f.value.map((x) => ({ clave: x.clave, titulo: x.titulo, enActiva: m(x.clave) })), M = ee({ nombre: "", elecciones: Object.fromEntries(i.map((x) => [x.clave, "no"])) });
      _e(Fe, "Nueva pestaña", {
        modelo: M,
        cards: i,
        modo: "alta",
        validar: (x) => ie(p.value, x),
        onGuardar: ({ nombre: x, elecciones: P }) => z(zt(p.value, x, P))
      }, { size: "md" });
    }
    function fa(l) {
      const m = V(p.value, l);
      if (!m || m.general) return;
      const i = ee({ nombre: m.nombre });
      _e(Fe, "Renombrar pestaña", {
        modelo: i,
        modo: "renombrar",
        validar: (M) => ie(p.value, M, l),
        onGuardar: ({ nombre: M }) => z(Lt(p.value, l, M))
      }, { size: "sm" });
    }
    function ga(l) {
      const m = V(p.value, l);
      if (!m || m.general) return;
      const i = () => z(Tt(p.value, l)), M = `Se eliminará la pestaña "${m.nombre}". Sus cards siguen en "Todas". ¿Desea continuar?`;
      typeof r.value.confirmar == "function" ? r.value.confirmar({
        title: "Eliminar pestaña",
        text: M,
        confirmLabel: "Eliminar",
        onConfirm: i
      }) : typeof window < "u" && window.confirm(M) && i();
    }
    const de = R(() => {
      const l = new Set(u().ocultas.map((m) => m.clave));
      return f.value.filter((m) => l.has(m.clave)).map((m) => ({ clave: m.clave, titulo: m.titulo }));
    });
    function pa() {
      const l = de.value;
      _e(tn, "Cards ocultas", {
        ocultas: l,
        onMostrar: (m) => z(Dt(p.value, p.value.activa, m))
      }, { size: "sm" });
    }
    const Ce = /* @__PURE__ */ new Map();
    function ba(l, m) {
      m ? Ce.set(l, m) : Ce.delete(l);
    }
    const oe = D(null);
    async function ze() {
      if (oe.value !== null) return;
      const l = p.value.activa;
      try {
        for (const m of $.value.map((i) => i.clave)) {
          if (p.value.activa !== l) break;
          await Pe(async () => {
            const i = Ce.get(m);
            i && (oe.value = m, await i.refrescar());
          }, { vigente: () => p.value.activa === l });
        }
      } finally {
        oe.value = null;
      }
    }
    const H = D(null);
    let Le = null;
    function ha(l, m) {
      var i, M;
      return ((M = (i = document.elementFromPoint(l, m)) == null ? void 0 : i.closest("[data-card]")) == null ? void 0 : M.dataset.card) ?? null;
    }
    function ya(l) {
      var i, M, x;
      const m = l.target.closest(".gdc-card__handle");
      q.value || !m || l.target.closest("button") || l.button > 0 || (H.value = ((i = m.closest("[data-card]")) == null ? void 0 : i.dataset.card) ?? null, H.value && (Le = $.value.map((P) => P.clave).join("|"), (x = (M = l.currentTarget).setPointerCapture) == null || x.call(M, l.pointerId), l.preventDefault()));
    }
    function _a(l) {
      if (!H.value) return;
      const m = ha(l.clientX, l.clientY);
      if (!m || m === H.value) return;
      const i = $.value.findIndex((P) => P.clave === H.value), M = $.value.findIndex((P) => P.clave === m);
      if (i === -1 || M === -1) return;
      const [x] = $.value.splice(i, 1);
      $.value.splice(M, 0, x);
    }
    function Re(l) {
      var i, M;
      if (!H.value) return;
      H.value = null, (M = (i = l.currentTarget).hasPointerCapture) != null && M.call(i, l.pointerId) && l.currentTarget.releasePointerCapture(l.pointerId);
      const m = $.value.map((x) => x.clave);
      m.join("|") !== Le && z(Ve(p.value, p.value.activa, m));
    }
    function Ca(l, m) {
      const i = $.value.map((P) => P.clave), M = i.indexOf(l.clave), x = M + m;
      x < 0 || x >= i.length || (i.splice(M, 1), i.splice(x, 0, l.clave), z(Ve(p.value, p.value.activa, i)));
    }
    return n({ actualizarTodas: ze, activar: ye }), (l, m) => f.value.length ? (b(), _("div", dn, [
      e.permitirNuevasPestanas || e.mostrarFiltro ? (b(), Y(ht, {
        key: 0,
        filtro: U.value,
        "onUpdate:filtro": m[0] || (m[0] = (i) => U.value = i),
        "permitir-nuevas-pestanas": e.permitirNuevasPestanas,
        "mostrar-filtro": e.mostrarFiltro,
        pestanas: w.value,
        activa: p.value.activa,
        actualizando: oe.value !== null,
        onActualizar: ze,
        onActivar: ye,
        onAgregar: va,
        onRenombrar: fa,
        onMover: da,
        onReordenar: ma,
        onEliminar: ga
      }, null, 8, ["filtro", "permitir-nuevas-pestanas", "mostrar-filtro", "pestanas", "activa", "actualizando"])) : I("", !0),
      y("div", {
        class: "gdc-grid",
        onPointerdown: ya,
        onPointermove: _a,
        onPointerup: Re,
        onPointercancel: Re
      }, [
        (b(!0), _(B, null, X(he.value, (i, M) => {
          var x, P;
          return b(), _(B, {
            key: i.grupo ? "grupo_" + i.grupo : i.pestana + "/" + i.clave
          }, [
            i.grupo ? se((b(), _("div", {
              key: 0,
              class: "gdc-grupo",
              "data-grupo": i.grupo
            }, [
              m[2] || (m[2] = y("span", {
                class: "gdc-grupo__icono",
                "aria-hidden": "true"
              }, "▸", -1)),
              y("span", vn, T(i.nombre), 1),
              y("button", {
                type: "button",
                class: "gdc-btn gdc-btn--secondary gdc-btn--sm",
                onClick: (A) => ua(i.grupo)
              }, " Ir a la pestaña ", 8, fn)
            ], 8, mn)), [
              [Ue, ia(i.grupo)]
            ]) : (b(), Y(ot, {
              key: 1,
              ref_for: !0,
              ref: (A) => ba(i.clave, A),
              clave: i.clave,
              titulo: i.titulo,
              ancho: i.ancho,
              "ancho-elegido": i.anchoElegido,
              color: i.color,
              primera: q.value || ((x = De.value.get(i.clave)) == null ? void 0 : x.primera),
              ultima: q.value || ((P = De.value.get(i.clave)) == null ? void 0 : P.ultima),
              destinos: e.permitirNuevasPestanas ? L($t)(p.value, i.clave) : [],
              "sin-pestanas": !e.permitirNuevasPestanas,
              "en-otras": e.permitirNuevasPestanas && i.pestana !== L(O) && L(na)(p.value, i.clave).length > 1,
              "puede-mover": e.permitirNuevasPestanas && i.pestana !== L(O),
              actualizando: i.clave === oe.value,
              colores: c.value,
              "menu-items": i.menuItems,
              config: i.config,
              onCambiarConfig: (A, $a) => z(L(It)(p.value, i.pestana, i.clave, A, $a)),
              class: K({ "gdc-card-celda--arrastrada": i.clave === H.value }),
              onCambiarAncho: (A) => z(L(Nt)(p.value, i.pestana, i.clave, A)),
              onCambiarColor: (A) => z(L(Pt)(p.value, i.pestana, i.clave, A)),
              onMover: (A) => Ca(i, A),
              onMoverA: (A) => z(L(jt)(p.value, i.pestana, A, i.clave)),
              onCopiarA: (A) => z(L(Bt)(p.value, i.pestana, A, i.clave)),
              onQuitar: (A) => z(L(Vt)(p.value, i.pestana, i.clave)),
              onOcultar: (A) => z(L(Ot)(p.value, i.pestana, i.clave))
            }, {
              default: Sa(() => [
                k.value ? (b(), Y(Xe(i.componenteVue), Ea({
                  key: 0,
                  ref_for: !0
                }, i.props || {}), null, 16)) : I("", !0)
              ]),
              _: 2
            }, 1032, ["clave", "titulo", "ancho", "ancho-elegido", "color", "primera", "ultima", "destinos", "sin-pestanas", "en-otras", "puede-mover", "actualizando", "colores", "menu-items", "config", "onCambiarConfig", "class", "onCambiarAncho", "onCambiarColor", "onMover", "onMoverA", "onCopiarA", "onQuitar", "onOcultar"]))
          ], 64);
        }), 128)),
        de.value.length && !q.value ? (b(), Y(ut, {
          key: 0,
          ocultas: de.value,
          onAbrir: pa
        }, null, 8, ["ocultas"])) : I("", !0),
        q.value && ca.value ? (b(), _("div", gn, " Ninguna card de ninguna pestaña tiene «" + T(U.value.trim()) + "» en el título o el subtítulo. ", 1)) : I("", !0),
        !q.value && !$.value.length && !de.value.length ? (b(), _("div", pn, ' Esta pestaña no tiene cards. Se suman desde el engranaje de una card, con "Copiar a pestaña…" o "Mover a pestaña…". ')) : I("", !0)
      ], 32),
      ne.value ? (b(), Y(ln, {
        key: 1,
        dialogo: ne.value,
        onCerrar: m[1] || (m[1] = (i) => ne.value = null)
      }, null, 8, ["dialogo"])) : I("", !0)
    ])) : I("", !0);
  }
}, bn = (e, n) => {
  const t = e.__vccOpts || e;
  for (const [a, o] of n)
    t[a] = o;
  return t;
}, hn = ["width", "height", "viewBox", "aria-label"], yn = ["d", "fill"], _n = ["d", "stroke"], Cn = ["cx", "cy", "r", "fill"], $n = {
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
      const c = n.valores;
      if (!c.length) return [];
      const s = n.max !== null ? n.max : Math.max(...c, n.min), d = Math.max(s - n.min, 1e-6), v = c.length > 1 ? n.ancho / (c.length - 1) : n.ancho;
      return c.map((f, h) => {
        const k = c.length > 1 ? h * v : 0, p = Math.min(Math.max((f - n.min) / d, 0), 1), $ = n.alto - p * n.alto;
        return [k, $];
      });
    }), a = R(() => t.value.length ? t.value.map(([c, s], d) => `${d === 0 ? "M" : "L"}${c.toFixed(2)},${s.toFixed(2)}`).join(" ") : ""), o = R(() => n.marcadores.length ? t.value.filter((c, s) => n.marcadores[s]) : []), r = R(() => {
      if (!t.value.length) return "";
      const c = t.value[t.value.length - 1], s = t.value[0];
      return `${a.value} L${c[0].toFixed(2)},${n.alto} L${s[0].toFixed(2)},${n.alto} Z`;
    });
    return (c, s) => (b(), _("svg", {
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
      }, null, 8, yn)) : I("", !0),
      y("path", {
        d: a.value,
        class: "gdc-sparkline__line",
        stroke: e.color,
        fill: "none"
      }, null, 8, _n),
      (b(!0), _(B, null, X(o.value, (d, v) => (b(), _("circle", {
        key: v,
        cx: d[0],
        cy: d[1],
        r: e.radioMarcador,
        fill: e.colorMarcador,
        class: "gdc-sparkline__marcador"
      }, null, 8, Cn))), 128))
    ], 8, hn));
  }
}, Pn = /* @__PURE__ */ bn($n, [["__scopeId", "data-v-9a60a4be"]]);
function In(e = []) {
  const n = ee([...e]);
  function t(o) {
    n.push(o);
  }
  function a() {
    return n;
  }
  return { cards: n, registrar: t, listar: a };
}
const xn = "dashboard_cards";
function On(e, n = xn) {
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
  Ke as CLAVE_COINCIDENCIAS,
  Qe as CLAVE_CONFIG_CARD,
  Je as CLAVE_ELEMENTO_CARD,
  Ne as CLAVE_FILTRO,
  We as CLAVE_REFRESCO,
  Ye as CLAVE_TEXTOS_CARD,
  pe as COLORES_CARDS,
  ut as CardOcultas,
  He as ContextMenu,
  la as DASHBOARD_CARDS_CONTEXT_KEY,
  ot as DashboardCard,
  Nn as DashboardCardsGrid,
  O as ID_GENERAL,
  je as INICIALES,
  ln as InternalDialog,
  ce as MAX_NOMBRE,
  le as NOMBRE_GENERAL,
  tn as SelectorCardsOcultas,
  Pn as Sparkline,
  Fe as TabFormModal,
  ht as TabsBar,
  Xa as TextoResaltado,
  Ze as VERSION,
  fe as activa,
  Et as activar,
  At as addNewCards,
  zt as agregarPestana,
  Nt as cambiarAncho,
  Pt as cambiarColor,
  It as cambiarConfig,
  Fa as coincide,
  Ha as colorDe,
  Mt as conIniciales,
  At as conNuevas,
  Bt as copiarCard,
  un as crearAdaptadorLocalStorage,
  In as createCardRegistry,
  Nn as default,
  $t as destinos,
  Tt as eliminarPestana,
  Pe as encolar,
  Mn as enqueue,
  Mt as ensureInitialTabs,
  ie as errorDeNombre,
  Be as leer,
  Dt as mostrar,
  $t as moveTargets,
  jt as moverCard,
  Rt as moverPestana,
  ge as normalizar,
  St as nuevoId,
  Ot as ocultar,
  qa as partes,
  V as pestana,
  na as pestanasCon,
  Me as pestanasInicialesDe,
  cn as provideDashboardCardsContext,
  Vt as quitarCard,
  An as registerRefresh,
  Lt as renombrar,
  Ve as reordenarCards,
  sa as reordenarPestanas,
  na as tabsWithCard,
  Wa as usarCola,
  Ya as usarRefresco,
  wn as useCardConfig,
  On as useCardPreferences,
  En as useDashboardCardsContext,
  Sn as useQueryQueue
};
//# sourceMappingURL=vue-greenborn-dashboard-cards.js.map
