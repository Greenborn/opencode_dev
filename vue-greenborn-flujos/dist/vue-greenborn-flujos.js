import { ref as C, computed as w, openBlock as f, createElementBlock as y, createElementVNode as s, toDisplayString as h, normalizeClass as F, createCommentVNode as k, normalizeStyle as ce, Fragment as M, renderList as B, unref as x, createVNode as K, createBlock as T, reactive as P, markRaw as H, shallowRef as ue, onBeforeUnmount as Q, withModifiers as de, createTextVNode as me, withDirectives as N, vModelText as O, vModelCheckbox as fe, onMounted as pe } from "vue";
import { TableEditor as W } from "@greenborn/vue-table-editor";
import { useModal as Y } from "@greenborn/vue-greenborn-modal-manager";
import { GrafoLienzo as be, ControlesLienzo as ve } from "@greenborn/vue-greenborn-node-editor/vue";
import { crearGrafo as ge, crearHistorial as je } from "@greenborn/vue-greenborn-node-editor";
const _e = [
  "flujos:ejecucion:inicio",
  "flujos:ejecucion:paso",
  "flujos:ejecucion:salida",
  "flujos:ejecucion:fin"
];
async function ye(o, t, e, n = {}) {
  const a = await o.request(t, e, n);
  if (a && a.status === !1) {
    const b = Array.isArray(a.errors) ? a.errors : [], m = a.message ?? "La operación no se pudo completar", i = new Error(b.length > 0 ? `${m}: ${b.join("; ")}` : m);
    throw i.errores = b, i;
  }
  return a;
}
function he(o) {
  if (!o || typeof o.request != "function")
    throw new Error("api.request(metodo, ruta, { params, body }) es requerido");
  const t = (e, n, a) => ye(o, e, n, a);
  return {
    listar: (e) => t("get", "/", { params: e }),
    ver: (e) => t("get", `/${e}`),
    crear: (e) => t("post", "/", { body: e }),
    editar: (e, n) => t("put", `/${e}`, { body: n }),
    eliminar: (e) => t("delete", `/${e}`),
    activar: (e, n) => t("patch", `/${e}/activo`, { body: { activo: n } }),
    ejecutar: (e) => t("post", `/${e}/ejecuciones`),
    cancelar: (e) => t("post", `/ejecuciones/${e}/cancelar`),
    enCurso: () => t("get", "/ejecuciones/en-curso"),
    historialGlobal: (e) => t("get", "/ejecuciones", { params: e }),
    historialFlujo: (e, n) => t("get", `/${e}/ejecuciones`, { params: n }),
    ejecucion: (e) => t("get", `/ejecuciones/${e}`)
  };
}
const Ee = ["ok", "error", "omitido", "cancelado"];
function J(o, t, e) {
  return o.some((a) => a.orden === t) ? o.map((a) => a.orden === t ? { ...a, ...e } : a) : [...o, { orden: t, nodo_id: e.nodo_id ?? null, estado: "pendiente", salida: "", ...e }].sort((a, b) => a.orden - b.orden);
}
function X(o, t, e) {
  return o.map((n) => n.ejecucion_id === t ? e(n) : n);
}
function Z(o) {
  return {
    ejecucion_id: o.ejecucion_id,
    flujo_id: o.flujo_id,
    flujo_nombre: o.flujo_nombre,
    total_pasos: o.total_pasos,
    paso_actual: o.paso_actual ?? null,
    estado: "en_curso",
    error: null,
    pasos: (o.pasos ?? []).map((t) => ({ ...t, salida: t.salida ?? "" }))
  };
}
function xe(o, t) {
  const e = t.map(Z), n = new Set(e.map((a) => a.ejecucion_id));
  return [...e, ...o.filter((a) => !n.has(a.ejecucion_id))];
}
function ke(o, t, e) {
  switch (t) {
    case "flujos:ejecucion:inicio":
      return o.some((n) => n.ejecucion_id === e.ejecucion_id) ? o : [...o, Z({ ...e, paso_actual: null, pasos: [] })];
    case "flujos:ejecucion:paso":
      return X(o, e.ejecucion_id, (n) => ({
        ...n,
        paso_actual: e.estado === "en_curso" ? e.orden : n.paso_actual,
        pasos: J(n.pasos, e.orden, { nodo_id: e.nodo_id, estado: e.estado })
      }));
    case "flujos:ejecucion:salida":
      return X(o, e.ejecucion_id, (n) => {
        const a = n.pasos.find((m) => m.orden === e.orden), b = a ? a.salida : "";
        return {
          ...n,
          pasos: J(n.pasos, e.orden, { nodo_id: e.nodo_id, salida: b + e.fragmento })
        };
      });
    case "flujos:ejecucion:fin":
      return o.filter((n) => n.ejecucion_id !== e.ejecucion_id);
    default:
      return o;
  }
}
function $e(o) {
  const t = o.total_pasos ?? 0, e = (o.pasos ?? []).filter((a) => Ee.includes(a.estado)).length, n = t > 0 ? Math.round(e / t * 100) : 0;
  return { terminados: e, total: t, porcentaje: n };
}
function Ce({ cliente: o, socket: t }) {
  const e = C([]), n = C(""), a = /* @__PURE__ */ new Map();
  async function b() {
    try {
      const c = await o.enCurso();
      e.value = xe(e.value, c.data ?? []), n.value = "";
    } catch (c) {
      n.value = c.message;
    }
  }
  function m() {
    if (!(!t || a.size > 0))
      for (const c of _e) {
        const p = (_) => {
          e.value = ke(e.value, c, _);
        };
        a.set(c, p), t.on(c, p);
      }
  }
  function i() {
    if (t) {
      for (const [c, p] of a) t.off(c, p);
      a.clear();
    }
  }
  return { ejecuciones: e, error: n, cargar: b, escuchar: m, dejar: i };
}
const ee = {
  en_curso: "En curso",
  completado: "Completado",
  error: "Error",
  cancelado: "Cancelado"
}, we = {
  pendiente: "Pendiente",
  en_curso: "En curso",
  ok: "OK",
  error: "Error",
  omitido: "Omitido",
  cancelado: "Cancelado"
}, Se = {
  en_curso: "text-bg-primary",
  completado: "text-bg-success",
  error: "text-bg-danger",
  cancelado: "text-bg-secondary"
}, Ne = {
  pendiente: "text-bg-light",
  en_curso: "text-bg-primary",
  ok: "text-bg-success",
  error: "text-bg-danger",
  omitido: "text-bg-light",
  cancelado: "text-bg-secondary"
};
function A(o) {
  return String(o ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const oe = (o, t) => {
  const e = o.__vccOpts || o;
  for (const [n, a] of t)
    e[n] = a;
  return e;
}, Ae = { class: "ejecucion-progreso border rounded p-2 mb-2 bg-body" }, De = { class: "d-flex justify-content-between align-items-center gap-2 mb-1" }, Oe = { class: "text-truncate" }, Pe = { class: "d-flex align-items-center gap-2" }, Te = ["aria-valuenow"], ze = { class: "list-unstyled mb-0 small" }, Fe = { class: "d-flex align-items-center gap-2" }, Me = { class: "text-truncate" }, qe = {
  key: 0,
  class: "text-secondary"
}, Re = {
  key: 0,
  class: "salida-paso bg-body-tertiary rounded p-2 mt-1 mb-0"
}, Ve = {
  key: 0,
  class: "text-danger small mt-1"
}, Ie = {
  __name: "EjecucionProgreso",
  props: {
    ejecucion: { type: Object, required: !0 },
    mostrarSalida: { type: Boolean, default: !0 },
    puedeCancelar: { type: Boolean, default: !1 }
  },
  emits: ["cancelar"],
  setup(o) {
    const t = o, e = w(() => $e(t.ejecucion)), n = w(() => [...t.ejecucion.pasos ?? []].sort((c, p) => c.orden - p.orden)), a = w(() => ee[t.ejecucion.estado] ?? t.ejecucion.estado), b = w(() => Se[t.ejecucion.estado] ?? "text-bg-light");
    function m(c) {
      return we[c] ?? c;
    }
    function i(c) {
      return Ne[c] ?? "text-bg-light";
    }
    return (c, p) => (f(), y("div", Ae, [
      s("div", De, [
        s("strong", Oe, h(o.ejecucion.flujo_nombre), 1),
        s("div", Pe, [
          s("span", {
            class: F(["badge", b.value])
          }, h(a.value), 3),
          o.puedeCancelar && o.ejecucion.estado === "en_curso" ? (f(), y("button", {
            key: 0,
            type: "button",
            class: "btn btn-sm btn-danger",
            onClick: p[0] || (p[0] = (_) => c.$emit("cancelar", o.ejecucion.ejecucion_id))
          }, " Cancelar ")) : k("", !0)
        ])
      ]),
      s("div", {
        class: "progress mb-2",
        role: "progressbar",
        "aria-label": "Progreso de la ejecución",
        "aria-valuenow": e.value.porcentaje,
        "aria-valuemin": "0",
        "aria-valuemax": "100",
        style: { height: "14px" }
      }, [
        s("div", {
          class: "progress-bar",
          style: ce({ width: `${e.value.porcentaje}%` })
        }, h(e.value.terminados) + "/" + h(e.value.total), 5)
      ], 8, Te),
      s("ol", ze, [
        (f(!0), y(M, null, B(n.value, (_) => (f(), y("li", {
          key: _.orden,
          class: "mb-1"
        }, [
          s("div", Fe, [
            s("span", {
              class: F(["badge", i(_.estado)])
            }, h(m(_.estado)), 3),
            s("span", Me, h(_.nodo_id), 1),
            _.codigo_salida !== null && _.codigo_salida !== void 0 ? (f(), y("span", qe, " (código " + h(_.codigo_salida) + ") ", 1)) : k("", !0)
          ]),
          o.mostrarSalida && _.salida ? (f(), y("pre", Re, h(_.salida), 1)) : k("", !0)
        ]))), 128))
      ]),
      o.ejecucion.error ? (f(), y("div", Ve, h(o.ejecucion.error), 1)) : k("", !0)
    ]));
  }
}, te = /* @__PURE__ */ oe(Ie, [["__scopeId", "data-v-adaa9394"]]), Le = { class: "small text-secondary mb-2" }, Ue = {
  __name: "EjecucionDetalle",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(o) {
    const e = o.parametros.ejecucion;
    function n(a) {
      return a ? new Date(a).toLocaleString("es-AR") : "-";
    }
    return (a, b) => (f(), y("div", null, [
      s("p", Le, " Iniciada: " + h(n(x(e).iniciado_en)) + " · Terminada: " + h(n(x(e).terminado_en)) + " · Disparo: " + h(x(e).disparo), 1),
      K(te, { ejecucion: x(e) }, null, 8, ["ejecucion"])
    ]));
  }
}, Be = {
  __name: "HistorialEjecuciones",
  props: {
    cliente: { type: Object, required: !0 }
  },
  setup(o) {
    const t = o, { mostrar_modal: e } = Y(), n = [
      { field: "id", headerName: "N°", type: "number", sortable: !1 },
      { field: "flujo_nombre", headerName: "Flujo", sortable: !1 },
      { field: "estado", headerName: "Estado", sortable: !1 },
      { field: "disparo", headerName: "Disparo", sortable: !1 },
      { field: "total_pasos", headerName: "Pasos", type: "number", sortable: !1 },
      { field: "iniciado_en", headerName: "Iniciado", sortable: !1 },
      { field: "terminado_en", headerName: "Terminado", sortable: !1 }
    ], a = {
      list: async (i) => {
        const c = await t.cliente.historialGlobal({
          page: i.page,
          pageSize: i.pageSize,
          search: i.search
        });
        return {
          status: !0,
          data: { rows: c.data, totalRecords: c.total, fields_def: n }
        };
      }
    }, b = {
      lazy: !0,
      infiniteScroll: !1,
      selectionMode: "single",
      elementName: { singular: "Ejecución", gender: "F" },
      buttons: { toolbar: [], rowActions: [] },
      valueFormatters: {
        flujo_nombre: (i) => A(i.flujo_nombre),
        estado: (i) => A(ee[i.estado] ?? i.estado),
        iniciado_en: (i) => A(i.iniciado_en ? new Date(i.iniciado_en).toLocaleString("es-AR") : "-"),
        terminado_en: (i) => A(i.terminado_en ? new Date(i.terminado_en).toLocaleString("es-AR") : "-")
      }
    };
    async function m(i) {
      const c = await t.cliente.ejecucion(i.id);
      e(Ue, `Ejecución ${i.id}`, { ejecucion: c.data }, { size: "lg" });
    }
    return (i, c) => (f(), T(x(W), {
      id: "flujos-historial",
      api: a,
      config: b,
      permisos: { ver: !0, crear: !1, editar: !1, eliminar: !1 },
      onRowDoubleClick: m
    }));
  }
}, ae = [
  {
    tipo: "comando",
    titulo: "Comando",
    entradas: [{ id: "entrada", nombre: "Entrada" }],
    salidas: [{ id: "salida", nombre: "Salida" }],
    datosIniciales: () => ({ titulo: "Comando", ejecutable: "", argumentos: [] })
  },
  {
    tipo: "espera",
    titulo: "Espera",
    entradas: [{ id: "entrada", nombre: "Entrada" }],
    salidas: [{ id: "salida", nombre: "Salida" }],
    datosIniciales: () => ({ titulo: "Espera", segundos: 1 })
  }
];
function Ge(o) {
  return ae.find((t) => t.tipo === o) ?? null;
}
const He = { class: "d-flex flex-column gap-2 h-100" }, Je = {
  key: 0,
  class: "alert alert-danger py-2 mb-0 small",
  role: "alert"
}, Xe = { class: "col-md-4" }, Ke = { class: "col-md-5" }, Qe = { class: "col-md-3 pb-1" }, We = { class: "form-check" }, Ye = { class: "d-flex flex-wrap align-items-center gap-2" }, Ze = ["onClick"], eo = ["disabled"], oo = ["disabled"], to = ["disabled"], ao = { class: "flujo-lienzo position-relative flex-grow-1 border rounded overflow-hidden" }, no = { class: "position-absolute top-0 end-0 m-2" }, ro = {
  key: 1,
  class: "border rounded p-2 small"
}, so = { class: "d-block mb-1" }, io = {
  key: 0,
  class: "row g-2"
}, lo = { class: "col-md-4" }, co = { class: "col-md-8" }, uo = {
  key: 1,
  class: "row g-2"
}, mo = { class: "col-md-3" }, fo = {
  __name: "FlujoEditor",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(o) {
    const t = o, e = t.parametros.flujo ?? null, n = t.parametros._modalState ?? P({});
    n.guardando = !1;
    const a = P({
      nombre: e ? e.nombre : "",
      descripcion: e ? e.descripcion ?? "" : "",
      activo: e ? e.activo === !0 : !1
    }), b = C(""), m = C(null), i = C([]), c = C(null), p = P({ ejecutable: "", argumentosTexto: "", segundos: 1 }), _ = H(ge()), v = ue(null);
    if (e && e.grafo)
      try {
        _.cargar(e.grafo);
      } catch (d) {
        b.value = `El grafo guardado no se pudo cargar: ${d.message}`;
      }
    v.value = H(je(_));
    const S = w(() => c.value === null ? null : _.listarNodos().find((d) => d.id === c.value) ?? null);
    function z(d) {
      var D;
      const r = _.listarNodos().length, l = 60 + r % 4 * 260, g = 60 + Math.floor(r / 4) * 160, $ = `nodo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      v.value.ejecutar((U) => {
        U.agregarNodo({
          id: $,
          tipo: d.tipo,
          x: l,
          y: g,
          entradas: structuredClone(d.entradas),
          salidas: structuredClone(d.salidas),
          datos: d.datosIniciales()
        });
      }), (D = m.value) == null || D.refrescar();
    }
    function q(d) {
      const r = (g) => (g ?? []).map(($) => typeof $ == "string" ? $ : $.id);
      i.value = [
        ...r(d == null ? void 0 : d.nodos).map((g) => ({ tipo: "nodo", id: g })),
        ...r(d == null ? void 0 : d.conexiones).map((g) => ({ tipo: "conexion", id: g }))
      ];
      const l = r(d == null ? void 0 : d.nodos);
      c.value = l.length === 1 ? l[0] : null, c.value !== null && R(c.value);
    }
    function R(d) {
      const r = _.listarNodos().find((g) => g.id === d);
      if (!r) return;
      const l = r.datos ?? {};
      p.ejecutable = l.ejecutable ?? "", p.argumentosTexto = Array.isArray(l.argumentos) ? l.argumentos.join(`
`) : "", p.segundos = typeof l.segundos == "number" ? l.segundos : 1;
    }
    function V() {
      const d = S.value;
      if (!d) return;
      const r = Ge(d.tipo), l = d.tipo === "comando" ? { titulo: r.titulo, ejecutable: p.ejecutable.trim(), argumentos: p.argumentosTexto.split(`
`).filter((g) => g.length > 0) } : { titulo: r.titulo, segundos: Number(p.segundos) };
      v.value.ejecutar((g) => g.actualizarDatos(d.id, l));
    }
    function I() {
      var r;
      const d = i.value;
      d.length && (v.value.ejecutar((l) => {
        for (const g of d)
          g.tipo === "conexion" ? l.desconectar(g.id) : l.eliminarNodo(g.id);
      }), i.value = [], c.value = null, (r = m.value) == null || r.refrescar());
    }
    async function L() {
      if (b.value = "", !a.nombre.trim()) {
        b.value = "El nombre es obligatorio";
        return;
      }
      n.guardando = !0;
      try {
        await t.parametros.guardarFlujo({
          nombre: a.nombre.trim(),
          descripcion: a.descripcion,
          activo: a.activo,
          grafo: _.serializar()
        });
      } catch (d) {
        b.value = d.message;
      } finally {
        n.guardando = !1;
      }
    }
    return n.guardar = L, Q(() => {
      n.guardar = void 0;
    }), (d, r) => (f(), y("div", He, [
      b.value ? (f(), y("div", Je, h(b.value), 1)) : k("", !0),
      s("form", {
        class: "row g-2 align-items-end",
        onSubmit: r[3] || (r[3] = de((l) => {
          var g, $;
          return ($ = (g = x(n)).guardar) == null ? void 0 : $.call(g);
        }, ["prevent"]))
      }, [
        s("div", Xe, [
          r[9] || (r[9] = s("label", {
            class: "form-label mb-1",
            for: "flujo-nombre"
          }, [
            me("Nombre "),
            s("span", { class: "text-danger" }, "*")
          ], -1)),
          N(s("input", {
            id: "flujo-nombre",
            "onUpdate:modelValue": r[0] || (r[0] = (l) => a.nombre = l),
            type: "text",
            class: "form-control form-control-sm",
            required: "",
            maxlength: "150"
          }, null, 512), [
            [O, a.nombre]
          ])
        ]),
        s("div", Ke, [
          r[10] || (r[10] = s("label", {
            class: "form-label mb-1",
            for: "flujo-descripcion"
          }, "Descripción", -1)),
          N(s("input", {
            id: "flujo-descripcion",
            "onUpdate:modelValue": r[1] || (r[1] = (l) => a.descripcion = l),
            type: "text",
            class: "form-control form-control-sm",
            maxlength: "2000"
          }, null, 512), [
            [O, a.descripcion]
          ])
        ]),
        s("div", Qe, [
          s("div", We, [
            N(s("input", {
              id: "flujo-activo",
              "onUpdate:modelValue": r[2] || (r[2] = (l) => a.activo = l),
              type: "checkbox",
              class: "form-check-input"
            }, null, 512), [
              [fe, a.activo]
            ]),
            r[11] || (r[11] = s("label", {
              class: "form-check-label",
              for: "flujo-activo"
            }, "Activo", -1))
          ])
        ])
      ], 32),
      s("div", Ye, [
        r[12] || (r[12] = s("span", { class: "small text-secondary" }, "Agregar nodo:", -1)),
        (f(!0), y(M, null, B(x(ae), (l) => (f(), y("button", {
          key: l.tipo,
          type: "button",
          class: "btn btn-sm btn-outline-success",
          onClick: (g) => z(l)
        }, h(l.titulo), 9, Ze))), 128)),
        r[13] || (r[13] = s("span", { class: "vr mx-1" }, null, -1)),
        s("button", {
          type: "button",
          class: "btn btn-sm btn-secondary",
          disabled: !v.value,
          onClick: r[4] || (r[4] = (l) => v.value.deshacer())
        }, "Deshacer", 8, eo),
        s("button", {
          type: "button",
          class: "btn btn-sm btn-secondary",
          disabled: !v.value,
          onClick: r[5] || (r[5] = (l) => v.value.rehacer())
        }, "Rehacer", 8, oo),
        s("button", {
          type: "button",
          class: "btn btn-sm btn-danger",
          disabled: !i.value.length,
          onClick: I
        }, " Eliminar selección ", 8, to)
      ]),
      s("div", ao, [
        v.value ? (f(), T(x(be), {
          key: 0,
          ref_key: "lienzo",
          ref: m,
          grafo: x(_),
          historial: v.value,
          etiquetas: { lienzo: "Editor de flujo" },
          class: "w-100 h-100",
          onSeleccion: q
        }, null, 8, ["grafo", "historial"])) : k("", !0),
        s("div", no, [
          m.value ? (f(), T(x(ve), {
            key: 0,
            "controles-de": m.value
          }, null, 8, ["controles-de"])) : k("", !0)
        ])
      ]),
      S.value ? (f(), y("div", ro, [
        s("strong", so, "Datos del nodo (" + h(S.value.tipo) + ")", 1),
        S.value.tipo === "comando" ? (f(), y("div", io, [
          s("div", lo, [
            r[14] || (r[14] = s("label", {
              class: "form-label mb-1",
              for: "nodo-ejecutable"
            }, "Ejecutable", -1)),
            N(s("input", {
              id: "nodo-ejecutable",
              "onUpdate:modelValue": r[6] || (r[6] = (l) => p.ejecutable = l),
              type: "text",
              class: "form-control form-control-sm",
              maxlength: "255"
            }, null, 512), [
              [O, p.ejecutable]
            ])
          ]),
          s("div", co, [
            r[15] || (r[15] = s("label", {
              class: "form-label mb-1",
              for: "nodo-argumentos"
            }, "Argumentos (uno por línea)", -1)),
            N(s("textarea", {
              id: "nodo-argumentos",
              "onUpdate:modelValue": r[7] || (r[7] = (l) => p.argumentosTexto = l),
              class: "form-control form-control-sm",
              rows: "2"
            }, null, 512), [
              [O, p.argumentosTexto]
            ])
          ])
        ])) : S.value.tipo === "espera" ? (f(), y("div", uo, [
          s("div", mo, [
            r[16] || (r[16] = s("label", {
              class: "form-label mb-1",
              for: "nodo-segundos"
            }, "Segundos (0 a 3600)", -1)),
            N(s("input", {
              id: "nodo-segundos",
              "onUpdate:modelValue": r[8] || (r[8] = (l) => p.segundos = l),
              type: "number",
              min: "0",
              max: "3600",
              class: "form-control form-control-sm"
            }, null, 512), [
              [
                O,
                p.segundos,
                void 0,
                { number: !0 }
              ]
            ])
          ])
        ])) : k("", !0),
        s("div", { class: "mt-2" }, [
          s("button", {
            type: "button",
            class: "btn btn-sm btn-warning",
            onClick: V
          }, "Aplicar datos del nodo")
        ])
      ])) : k("", !0)
    ]));
  }
}, po = /* @__PURE__ */ oe(fo, [["__scopeId", "data-v-b94bb87e"]]), bo = { class: "d-flex justify-content-end gap-2" }, vo = ["disabled"], go = {
  __name: "FlujoEditorFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(o) {
    const t = o, e = w(() => t.parametros._modalState);
    return (n, a) => (f(), y("div", bo, [
      s("button", {
        type: "button",
        class: "btn btn-secondary",
        onClick: a[0] || (a[0] = (b) => o.parametros.cerrar())
      }, "Cancelar"),
      s("button", {
        type: "button",
        class: "btn btn-success",
        disabled: e.value.guardando,
        onClick: a[1] || (a[1] = (b) => {
          var m, i;
          return (i = (m = e.value).guardar) == null ? void 0 : i.call(m);
        })
      }, h(e.value.guardando ? "Guardando..." : "Guardar"), 9, vo)
    ]));
  }
};
function jo(o) {
  return o("flujos.crear");
}
function _o(o) {
  return o("flujos.editar");
}
function yo(o) {
  return o("flujos.eliminar");
}
function ho(o) {
  return o("flujos.activar");
}
function Eo(o, t) {
  return !!o && o.activo === !0 && t("flujos.ejecutar");
}
function xo(o) {
  return o("flujos.historial");
}
function ko(o) {
  return o("flujos.ejecutar");
}
const $o = { class: "flujos-admin" }, Co = { class: "nav nav-tabs mb-2" }, wo = { class: "nav-item" }, So = {
  key: 0,
  class: "nav-item"
}, No = {
  key: 0,
  class: "mb-3"
}, Ao = {
  key: 1,
  class: "alert alert-danger py-2 small",
  role: "alert"
}, Fo = {
  __name: "FlujosAdmin",
  props: {
    api: { type: Object, required: !0 },
    socket: { type: Object, default: null },
    tienePermiso: { type: Function, required: !0 }
  },
  setup(o) {
    const t = o, { mostrar_modal: e, ocultar_modal: n, mostrar_confirm: a, mostrar_alerta: b } = Y(), m = he(t.api), i = Ce({ cliente: m, socket: t.socket }), c = C("flujos"), p = C(""), _ = C(null), v = C(null), S = w(() => xo(t.tienePermiso)), z = w(() => t.tienePermiso("flujos.ver")), q = w(() => ko(t.tienePermiso)), R = { ver: !1, crear: !1, editar: !1, eliminar: !1 }, V = [
      { field: "id", headerName: "N°", type: "number", sortable: !1 },
      { field: "nombre", headerName: "Nombre", sortable: !1 },
      { field: "descripcion", headerName: "Descripción", sortable: !1 },
      { field: "cantidad_nodos", headerName: "Nodos", type: "number", sortable: !1 },
      { field: "activo", headerName: "Activo", type: "boolean", sortable: !1 }
    ], I = {
      list: async (u) => {
        const j = await m.listar({ page: u.page, pageSize: u.pageSize, search: u.search });
        return {
          status: !0,
          data: { rows: j.data, totalRecords: j.total, fields_def: V }
        };
      }
    }, L = w(() => {
      var u, j;
      return {
        lazy: !0,
        infiniteScroll: !1,
        selectionMode: "single",
        elementName: { singular: "Flujo", gender: "M" },
        valueFormatters: {
          nombre: (E) => A(E.nombre),
          descripcion: (E) => A(E.descripcion ?? ""),
          activo: (E) => E.activo ? "Sí" : "No"
        },
        buttons: {
          toolbar: [
            { key: "nuevo", icon: "plus", severity: "success", label: "Nuevo", isDisabled: () => !jo(t.tienePermiso), onClick: $ },
            { key: "editar", icon: "pencil", severity: "warning", label: "Editar", isDisabled: () => !v.value || !_o(t.tienePermiso), onClick: D },
            {
              key: "activar",
              icon: "refresh",
              severity: (u = v.value) != null && u.activo ? "danger" : "success",
              label: (j = v.value) != null && j.activo ? "Desactivar" : "Activar",
              isDisabled: () => !v.value || !ho(t.tienePermiso),
              onClick: U
            },
            { key: "ejecutar", icon: "plus", severity: "success", label: "Ejecutar", isDisabled: () => !Eo(v.value, t.tienePermiso), onClick: ne },
            { key: "eliminar", icon: "trash", severity: "danger", label: "Eliminar", isDisabled: () => !v.value || !yo(t.tienePermiso), onClick: re }
          ],
          rowActions: []
        }
      };
    });
    function d(u) {
      v.value = Array.isArray(u) ? u[0] ?? null : u;
    }
    function r() {
      var u;
      (u = _.value) == null || u.refresh();
    }
    function l(u) {
      b(u.message, { tipo: "error", texto_plano: !0 });
    }
    function g(u, j) {
      const E = { code: null }, ie = P({
        _modalState: P({}),
        flujo: j,
        guardarFlujo: async (G) => {
          j ? await m.editar(j.id, G) : await m.crear(G), n(E.code), r();
        },
        cerrar: () => n(E.code)
      }), { code: le } = e({ body: po, footer: go }, u, ie, { size: "full" });
      E.code = le;
    }
    function $() {
      g("Nuevo flujo", null);
    }
    async function D() {
      if (v.value)
        try {
          const u = await m.ver(v.value.id);
          g(`Editar flujo: ${v.value.nombre}`, u.data);
        } catch (u) {
          l(u);
        }
    }
    async function U() {
      const u = v.value;
      if (u)
        try {
          await m.activar(u.id, !u.activo), r();
        } catch (j) {
          l(j);
        }
    }
    function ne() {
      const u = v.value;
      u && a({
        title: "Ejecutar flujo",
        text: `¿Ejecutar el flujo "${u.nombre}" ahora?`,
        texto_plano: !0,
        severity_confirmar: "success",
        confirmar_accion: async () => {
          try {
            await m.ejecutar(u.id);
          } catch (j) {
            l(j);
          }
        }
      });
    }
    function re() {
      const u = v.value;
      u && a({
        title: "Eliminar flujo",
        text: `¿Eliminar el flujo "${u.nombre}"? El historial de ejecuciones se conserva.`,
        texto_plano: !0,
        severity_confirmar: "danger",
        confirmar_accion: async () => {
          try {
            await m.eliminar(u.id), v.value = null, r();
          } catch (j) {
            l(j);
          }
        }
      });
    }
    async function se(u) {
      try {
        await m.cancelar(u);
      } catch (j) {
        p.value = j.message;
      }
    }
    return pe(() => {
      z.value && (i.escuchar(), i.cargar());
    }), Q(() => {
      i.dejar();
    }), (u, j) => (f(), y("div", $o, [
      s("ul", Co, [
        s("li", wo, [
          s("button", {
            type: "button",
            class: F(["nav-link", { active: c.value === "flujos" }]),
            onClick: j[0] || (j[0] = (E) => c.value = "flujos")
          }, " Flujos ", 2)
        ]),
        S.value ? (f(), y("li", So, [
          s("button", {
            type: "button",
            class: F(["nav-link", { active: c.value === "historial" }]),
            onClick: j[1] || (j[1] = (E) => c.value = "historial")
          }, " Historial ", 2)
        ])) : k("", !0)
      ]),
      c.value === "flujos" ? (f(), y(M, { key: 0 }, [
        z.value && x(i).ejecuciones.value.length > 0 ? (f(), y("div", No, [
          j[2] || (j[2] = s("h6", { class: "mb-2" }, "En ejecución", -1)),
          (f(!0), y(M, null, B(x(i).ejecuciones.value, (E) => (f(), T(te, {
            key: E.ejecucion_id,
            ejecucion: E,
            "puede-cancelar": q.value,
            onCancelar: se
          }, null, 8, ["ejecucion", "puede-cancelar"]))), 128))
        ])) : k("", !0),
        p.value ? (f(), y("div", Ao, h(p.value), 1)) : k("", !0),
        K(x(W), {
          id: "flujos",
          ref_key: "tabla",
          ref: _,
          api: I,
          config: L.value,
          permisos: R,
          onRowSelected: d,
          onRowDoubleClick: D
        }, null, 8, ["config"])
      ], 64)) : (f(), T(Be, {
        key: 1,
        cliente: x(m)
      }, null, 8, ["cliente"]))
    ]));
  }
};
export {
  _e as EVENTOS_PROGRESO,
  te as EjecucionProgreso,
  po as FlujoEditor,
  go as FlujoEditorFooter,
  Fo as FlujosAdmin,
  Be as HistorialEjecuciones,
  ae as TIPOS_NODO,
  ke as aplicarEvento,
  $e as calcularProgreso,
  he as crearClienteFlujos,
  Ce as crearProgreso,
  xe as mezclarEnCurso,
  Z as normalizarEnCurso,
  ho as puedeActivar,
  ko as puedeCancelar,
  jo as puedeCrear,
  _o as puedeEditar,
  Eo as puedeEjecutar,
  yo as puedeEliminar,
  xo as puedeVerHistorial
};
//# sourceMappingURL=vue-greenborn-flujos.js.map
