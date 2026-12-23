import { ref as $, computed as k, openBlock as p, createElementBlock as v, createElementVNode as s, toDisplayString as g, normalizeClass as z, createCommentVNode as h, normalizeStyle as be, Fragment as F, renderList as G, unref as x, createVNode as re, createBlock as I, reactive as P, markRaw as oe, shallowRef as ve, onBeforeUnmount as se, withModifiers as L, createTextVNode as te, withDirectives as N, vModelText as D, vModelCheckbox as ge, withCtx as je, vModelSelect as _e, onMounted as ye } from "vue";
import { TableEditor as ie } from "@greenborn/vue-table-editor";
import { useModal as le } from "@greenborn/vue-greenborn-modal-manager";
import { GrafoLienzo as he, ControlesLienzo as Ee } from "@greenborn/vue-greenborn-node-editor/vue";
import { crearGrafo as xe, crearHistorial as ke } from "@greenborn/vue-greenborn-node-editor";
const $e = [
  "flujos:ejecucion:inicio",
  "flujos:ejecucion:paso",
  "flujos:ejecucion:salida",
  "flujos:ejecucion:fin"
];
async function we(n, a, o, i = {}) {
  const r = await n.request(a, o, i);
  if (r && r.status === !1) {
    const b = Array.isArray(r.errors) ? r.errors : [], f = r.message ?? "La operación no se pudo completar", d = new Error(b.length > 0 ? `${f}: ${b.join("; ")}` : f);
    throw d.errores = b, d;
  }
  return r;
}
function Ce(n) {
  if (!n || typeof n.request != "function")
    throw new Error("api.request(metodo, ruta, { params, body }) es requerido");
  const a = (o, i, r) => we(n, o, i, r);
  return {
    listar: (o) => a("get", "/", { params: o }),
    ver: (o) => a("get", `/${o}`),
    crear: (o) => a("post", "/", { body: o }),
    editar: (o, i) => a("put", `/${o}`, { body: i }),
    eliminar: (o) => a("delete", `/${o}`),
    activar: (o, i) => a("patch", `/${o}/activo`, { body: { activo: i } }),
    ejecutar: (o) => a("post", `/${o}/ejecuciones`),
    dispararNodo: (o, i) => a("post", `/${o}/nodos/${encodeURIComponent(i)}/disparar`),
    modelosAgente: (o) => a("get", `/agentes/${encodeURIComponent(o)}/modelos`),
    cancelar: (o) => a("post", `/ejecuciones/${o}/cancelar`),
    enCurso: () => a("get", "/ejecuciones/en-curso"),
    historialGlobal: (o) => a("get", "/ejecuciones", { params: o }),
    historialFlujo: (o, i) => a("get", `/${o}/ejecuciones`, { params: i }),
    ejecucion: (o) => a("get", `/ejecuciones/${o}`)
  };
}
const Se = ["ok", "error", "omitido", "cancelado"];
function ae(n, a, o) {
  return n.some((r) => r.orden === a) ? n.map((r) => r.orden === a ? { ...r, ...o } : r) : [...n, { orden: a, nodo_id: o.nodo_id ?? null, estado: "pendiente", salida: "", ...o }].sort((r, b) => r.orden - b.orden);
}
function ne(n, a, o) {
  return n.map((i) => i.ejecucion_id === a ? o(i) : i);
}
function ce(n) {
  return {
    ejecucion_id: n.ejecucion_id,
    flujo_id: n.flujo_id,
    flujo_nombre: n.flujo_nombre,
    total_pasos: n.total_pasos,
    paso_actual: n.paso_actual ?? null,
    estado: "en_curso",
    error: null,
    pasos: (n.pasos ?? []).map((a) => ({ ...a, salida: a.salida ?? "" }))
  };
}
function Ne(n, a) {
  const o = a.map(ce), i = new Set(o.map((r) => r.ejecucion_id));
  return [...o, ...n.filter((r) => !i.has(r.ejecucion_id))];
}
function Ae(n, a, o) {
  switch (a) {
    case "flujos:ejecucion:inicio":
      return n.some((i) => i.ejecucion_id === o.ejecucion_id) ? n : [...n, ce({ ...o, paso_actual: null, pasos: [] })];
    case "flujos:ejecucion:paso":
      return ne(n, o.ejecucion_id, (i) => ({
        ...i,
        paso_actual: o.estado === "en_curso" ? o.orden : i.paso_actual,
        pasos: ae(i.pasos, o.orden, { nodo_id: o.nodo_id, estado: o.estado })
      }));
    case "flujos:ejecucion:salida":
      return ne(n, o.ejecucion_id, (i) => {
        const r = i.pasos.find((f) => f.orden === o.orden), b = r ? r.salida : "";
        return {
          ...i,
          pasos: ae(i.pasos, o.orden, { nodo_id: o.nodo_id, salida: b + o.fragmento })
        };
      });
    case "flujos:ejecucion:fin":
      return n.filter((i) => i.ejecucion_id !== o.ejecucion_id);
    default:
      return n;
  }
}
function De(n) {
  const a = n.total_pasos ?? 0, o = (n.pasos ?? []).filter((r) => Se.includes(r.estado)).length, i = a > 0 ? Math.round(o / a * 100) : 0;
  return { terminados: o, total: a, porcentaje: i };
}
function Pe({ cliente: n, socket: a }) {
  const o = $([]), i = $(""), r = /* @__PURE__ */ new Map();
  async function b() {
    try {
      const u = await n.enCurso();
      o.value = Ne(o.value, u.data ?? []), i.value = "";
    } catch (u) {
      i.value = u.message;
    }
  }
  function f() {
    if (!(!a || r.size > 0))
      for (const u of $e) {
        const c = (j) => {
          o.value = Ae(o.value, u, j);
        };
        r.set(u, c), a.on(u, c);
      }
  }
  function d() {
    if (a) {
      for (const [u, c] of r) a.off(u, c);
      r.clear();
    }
  }
  return { ejecuciones: o, error: i, cargar: b, escuchar: f, dejar: d };
}
const de = {
  en_curso: "En curso",
  completado: "Completado",
  error: "Error",
  cancelado: "Cancelado"
}, Oe = {
  pendiente: "Pendiente",
  en_curso: "En curso",
  ok: "OK",
  error: "Error",
  omitido: "Omitido",
  cancelado: "Cancelado"
}, Te = {
  en_curso: "text-bg-primary",
  completado: "text-bg-success",
  error: "text-bg-danger",
  cancelado: "text-bg-secondary"
}, Me = {
  pendiente: "text-bg-light",
  en_curso: "text-bg-primary",
  ok: "text-bg-success",
  error: "text-bg-danger",
  omitido: "text-bg-light",
  cancelado: "text-bg-secondary"
};
function O(n) {
  return String(n ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const ue = (n, a) => {
  const o = n.__vccOpts || n;
  for (const [i, r] of a)
    o[i] = r;
  return o;
}, ze = { class: "ejecucion-progreso border rounded p-2 mb-2 bg-body" }, Fe = { class: "d-flex justify-content-between align-items-center gap-2 mb-1" }, Ie = { class: "text-truncate" }, Re = { class: "d-flex align-items-center gap-2" }, qe = ["aria-valuenow"], Ve = { class: "list-unstyled mb-0 small" }, Ue = { class: "d-flex align-items-center gap-2" }, Le = { class: "text-truncate" }, Be = {
  key: 0,
  class: "text-secondary"
}, Ge = {
  key: 0,
  class: "salida-paso bg-body-tertiary rounded p-2 mt-1 mb-0"
}, He = {
  key: 0,
  class: "text-danger small mt-1"
}, Je = {
  __name: "EjecucionProgreso",
  props: {
    ejecucion: { type: Object, required: !0 },
    mostrarSalida: { type: Boolean, default: !0 },
    puedeCancelar: { type: Boolean, default: !1 }
  },
  emits: ["cancelar"],
  setup(n) {
    const a = n, o = k(() => De(a.ejecucion)), i = k(() => [...a.ejecucion.pasos ?? []].sort((u, c) => u.orden - c.orden)), r = k(() => de[a.ejecucion.estado] ?? a.ejecucion.estado), b = k(() => Te[a.ejecucion.estado] ?? "text-bg-light");
    function f(u) {
      return Oe[u] ?? u;
    }
    function d(u) {
      return Me[u] ?? "text-bg-light";
    }
    return (u, c) => (p(), v("div", ze, [
      s("div", Fe, [
        s("strong", Ie, g(n.ejecucion.flujo_nombre), 1),
        s("div", Re, [
          s("span", {
            class: z(["badge", b.value])
          }, g(r.value), 3),
          n.puedeCancelar && n.ejecucion.estado === "en_curso" ? (p(), v("button", {
            key: 0,
            type: "button",
            class: "btn btn-sm btn-danger",
            onClick: c[0] || (c[0] = (j) => u.$emit("cancelar", n.ejecucion.ejecucion_id))
          }, " Cancelar ")) : h("", !0)
        ])
      ]),
      s("div", {
        class: "progress mb-2",
        role: "progressbar",
        "aria-label": "Progreso de la ejecución",
        "aria-valuenow": o.value.porcentaje,
        "aria-valuemin": "0",
        "aria-valuemax": "100",
        style: { height: "14px" }
      }, [
        s("div", {
          class: "progress-bar",
          style: be({ width: `${o.value.porcentaje}%` })
        }, g(o.value.terminados) + "/" + g(o.value.total), 5)
      ], 8, qe),
      s("ol", Ve, [
        (p(!0), v(F, null, G(i.value, (j) => (p(), v("li", {
          key: j.orden,
          class: "mb-1"
        }, [
          s("div", Ue, [
            s("span", {
              class: z(["badge", d(j.estado)])
            }, g(f(j.estado)), 3),
            s("span", Le, g(j.nodo_id), 1),
            j.codigo_salida !== null && j.codigo_salida !== void 0 ? (p(), v("span", Be, " (código " + g(j.codigo_salida) + ") ", 1)) : h("", !0)
          ]),
          n.mostrarSalida && j.salida ? (p(), v("pre", Ge, g(j.salida), 1)) : h("", !0)
        ]))), 128))
      ]),
      n.ejecucion.error ? (p(), v("div", He, g(n.ejecucion.error), 1)) : h("", !0)
    ]));
  }
}, me = /* @__PURE__ */ ue(Je, [["__scopeId", "data-v-adaa9394"]]), Xe = { class: "small text-secondary mb-2" }, Ke = {
  __name: "EjecucionDetalle",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(n) {
    const o = n.parametros.ejecucion;
    function i(r) {
      return r ? new Date(r).toLocaleString("es-AR") : "-";
    }
    return (r, b) => (p(), v("div", null, [
      s("p", Xe, " Iniciada: " + g(i(x(o).iniciado_en)) + " · Terminada: " + g(i(x(o).terminado_en)) + " · Disparo: " + g(x(o).disparo), 1),
      re(me, { ejecucion: x(o) }, null, 8, ["ejecucion"])
    ]));
  }
}, Ye = {
  __name: "HistorialEjecuciones",
  props: {
    cliente: { type: Object, required: !0 }
  },
  setup(n) {
    const a = n, { mostrar_modal: o } = le(), i = [
      { field: "id", headerName: "N°", type: "number", sortable: !1 },
      { field: "flujo_nombre", headerName: "Flujo", sortable: !1 },
      { field: "estado", headerName: "Estado", sortable: !1 },
      { field: "disparo", headerName: "Disparo", sortable: !1 },
      { field: "total_pasos", headerName: "Pasos", type: "number", sortable: !1 },
      { field: "iniciado_en", headerName: "Iniciado", sortable: !1 },
      { field: "terminado_en", headerName: "Terminado", sortable: !1 }
    ], r = {
      list: async (d) => {
        const u = await a.cliente.historialGlobal({
          page: d.page,
          pageSize: d.pageSize,
          search: d.search
        });
        return {
          status: !0,
          data: { rows: u.data, totalRecords: u.total, fields_def: i }
        };
      }
    }, b = {
      lazy: !0,
      infiniteScroll: !1,
      selectionMode: "single",
      elementName: { singular: "Ejecución", gender: "F" },
      buttons: { toolbar: [], rowActions: [] },
      valueFormatters: {
        flujo_nombre: (d) => O(d.flujo_nombre),
        estado: (d) => O(de[d.estado] ?? d.estado),
        iniciado_en: (d) => O(d.iniciado_en ? new Date(d.iniciado_en).toLocaleString("es-AR") : "-"),
        terminado_en: (d) => O(d.terminado_en ? new Date(d.terminado_en).toLocaleString("es-AR") : "-")
      }
    };
    async function f(d) {
      const u = await a.cliente.ejecucion(d.id);
      o(Ke, `Ejecución ${d.id}`, { ejecucion: u.data }, { size: "lg" });
    }
    return (d, u) => (p(), I(x(ie), {
      id: "flujos-historial",
      api: r,
      config: b,
      permisos: { ver: !0, crear: !1, editar: !1, eliminar: !1 },
      onRowDoubleClick: f
    }));
  }
}, pe = [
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
  },
  {
    tipo: "disparo",
    titulo: "Disparo",
    entradas: [],
    salidas: [{ id: "salida", nombre: "Salida" }],
    datosIniciales: () => ({ titulo: "Disparo" })
  },
  {
    tipo: "agente-claude",
    titulo: "Agente Claude",
    entradas: [{ id: "entrada", nombre: "Entrada" }],
    salidas: [{ id: "salida", nombre: "Salida" }],
    datosIniciales: () => ({ titulo: "Agente Claude", prompt: "", modelo: "" })
  },
  {
    tipo: "agente-opencode",
    titulo: "Agente opencode",
    entradas: [{ id: "entrada", nombre: "Entrada" }],
    salidas: [{ id: "salida", nombre: "Salida" }],
    datosIniciales: () => ({ titulo: "Agente opencode", prompt: "", modelo: "" })
  }
], ee = { "agente-claude": "claude", "agente-opencode": "opencode" };
function Qe(n) {
  return pe.find((a) => a.tipo === n) ?? null;
}
const We = { class: "d-flex flex-column gap-2 h-100" }, Ze = {
  key: 0,
  class: "alert alert-danger py-2 mb-0 small",
  role: "alert"
}, eo = { class: "col-md-4" }, oo = { class: "col-md-5" }, to = { class: "col-md-3 pb-1" }, ao = { class: "form-check" }, no = { class: "d-flex flex-wrap align-items-center gap-2" }, ro = ["onClick"], so = ["disabled"], io = ["disabled"], lo = ["disabled"], co = { class: "flujo-lienzo position-relative flex-grow-1 border rounded overflow-hidden" }, uo = {
  key: 0,
  class: "d-flex h-100 align-items-center justify-content-center"
}, mo = ["disabled", "title", "onClick"], po = { class: "position-absolute top-0 end-0 m-2" }, fo = {
  key: 1,
  class: "border rounded p-2 small"
}, bo = { class: "d-block mb-1" }, vo = {
  key: 0,
  class: "row g-2"
}, go = { class: "col-md-4" }, jo = { class: "col-md-8" }, _o = {
  key: 1,
  class: "row g-2"
}, yo = { class: "col-md-3" }, ho = {
  key: 2,
  class: "row g-2"
}, Eo = { class: "col-md-4" }, xo = {
  value: "",
  disabled: ""
}, ko = ["value"], $o = {
  key: 0,
  class: "text-danger mt-1"
}, wo = { class: "col-md-8" }, Co = {
  class: "form-label mb-1",
  for: "nodo-prompt"
}, So = {
  key: 3,
  class: "text-secondary"
}, No = {
  key: 4,
  class: "mt-2"
}, B = 65536, Ao = {
  __name: "FlujoEditor",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(n) {
    const a = n, o = a.parametros.flujo ?? null, i = a.parametros._modalState ?? P({});
    i.guardando = !1;
    const r = P({
      nombre: o ? o.nombre : "",
      descripcion: o ? o.descripcion ?? "" : "",
      activo: o ? o.activo === !0 : !1
    }), b = $(""), f = $(null), d = $([]), u = $(null), c = P({ ejecutable: "", argumentosTexto: "", segundos: 1, prompt: "", modelo: "" }), j = k(() => new TextEncoder().encode(c.prompt).length), _ = P({}), T = $(!1), A = $(""), M = (l) => l in ee, H = k(() => {
      const l = y.value ? ee[y.value.tipo] : null, e = [..._[l] ?? []];
      return c.modelo && !e.some((t) => t.valor === c.modelo) && e.unshift({ valor: c.modelo, etiqueta: `${c.modelo} (no está en la lista)` }), e;
    }), R = k(() => !!o && a.parametros.puedeDisparar === !0 && typeof a.parametros.dispararNodo == "function");
    async function J(l) {
      const e = ee[l];
      if (!(!e || _[e] || typeof a.parametros.listarModelos != "function")) {
        T.value = !0, A.value = "";
        try {
          _[e] = await a.parametros.listarModelos(e);
        } catch (t) {
          A.value = t.message;
        } finally {
          T.value = !1;
        }
      }
    }
    function X(l) {
      var e, t;
      (t = (e = a.parametros).dispararNodo) == null || t.call(e, l);
    }
    const C = oe(xe()), E = ve(null);
    if (o && o.grafo)
      try {
        C.cargar(o.grafo);
      } catch (l) {
        b.value = `El grafo guardado no se pudo cargar: ${l.message}`;
      }
    E.value = oe(ke(C));
    const y = k(() => u.value === null ? null : C.listarNodos().find((l) => l.id === u.value) ?? null);
    function q(l) {
      var U;
      const e = C.listarNodos().length, t = 60 + e % 4 * 260, m = 60 + Math.floor(e / 4) * 160, w = `nodo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      E.value.ejecutar((S) => {
        S.agregarNodo({
          id: w,
          tipo: l.tipo,
          x: t,
          y: m,
          entradas: structuredClone(l.entradas),
          salidas: structuredClone(l.salidas),
          datos: l.datosIniciales()
        });
      }), (U = f.value) == null || U.refrescar();
    }
    function K(l) {
      const e = (m) => (m ?? []).map((w) => typeof w == "string" ? w : w.id);
      d.value = [
        ...e(l == null ? void 0 : l.nodos).map((m) => ({ tipo: "nodo", id: m })),
        ...e(l == null ? void 0 : l.conexiones).map((m) => ({ tipo: "conexion", id: m }))
      ];
      const t = e(l == null ? void 0 : l.nodos);
      u.value = t.length === 1 ? t[0] : null, u.value !== null && V(u.value);
    }
    function V(l) {
      const e = C.listarNodos().find((m) => m.id === l);
      if (!e) return;
      const t = e.datos ?? {};
      c.ejecutable = t.ejecutable ?? "", c.argumentosTexto = Array.isArray(t.argumentos) ? t.argumentos.join(`
`) : "", c.segundos = typeof t.segundos == "number" ? t.segundos : 1, c.prompt = typeof t.prompt == "string" ? t.prompt : "", c.modelo = typeof t.modelo == "string" ? t.modelo : "", J(e.tipo);
    }
    function Y() {
      const l = y.value;
      if (!l) return;
      const e = Qe(l.tipo);
      if (M(l.tipo)) {
        if (!c.modelo) {
          b.value = "Elegí un modelo para el agente";
          return;
        }
        if (!c.prompt.trim()) {
          b.value = "El agente necesita el texto del prompt";
          return;
        }
        if (j.value > B) {
          b.value = `El prompt supera los ${B} bytes`;
          return;
        }
      }
      b.value = "";
      const t = l.tipo === "comando" ? { titulo: e.titulo, ejecutable: c.ejecutable.trim(), argumentos: c.argumentosTexto.split(`
`).filter((m) => m.length > 0) } : M(l.tipo) ? { titulo: e.titulo, prompt: c.prompt, modelo: c.modelo } : { titulo: e.titulo, segundos: Number(c.segundos) };
      E.value.ejecutar((m) => m.actualizarDatos(l.id, t));
    }
    function Q() {
      var e;
      const l = d.value;
      l.length && (E.value.ejecutar((t) => {
        for (const m of l)
          m.tipo === "conexion" ? t.desconectar(m.id) : t.eliminarNodo(m.id);
      }), d.value = [], u.value = null, (e = f.value) == null || e.refrescar());
    }
    async function W() {
      if (b.value = "", !r.nombre.trim()) {
        b.value = "El nombre es obligatorio";
        return;
      }
      i.guardando = !0;
      try {
        await a.parametros.guardarFlujo({
          nombre: r.nombre.trim(),
          descripcion: r.descripcion,
          activo: r.activo,
          grafo: C.serializar()
        });
      } catch (l) {
        b.value = l.message;
      } finally {
        i.guardando = !1;
      }
    }
    return i.guardar = W, se(() => {
      i.guardar = void 0;
    }), (l, e) => (p(), v("div", We, [
      b.value ? (p(), v("div", Ze, g(b.value), 1)) : h("", !0),
      s("form", {
        class: "row g-2 align-items-end",
        onSubmit: e[3] || (e[3] = L((t) => {
          var m, w;
          return (w = (m = x(i)).guardar) == null ? void 0 : w.call(m);
        }, ["prevent"]))
      }, [
        s("div", eo, [
          e[13] || (e[13] = s("label", {
            class: "form-label mb-1",
            for: "flujo-nombre"
          }, [
            te("Nombre "),
            s("span", { class: "text-danger" }, "*")
          ], -1)),
          N(s("input", {
            id: "flujo-nombre",
            "onUpdate:modelValue": e[0] || (e[0] = (t) => r.nombre = t),
            type: "text",
            class: "form-control form-control-sm",
            required: "",
            maxlength: "150"
          }, null, 512), [
            [D, r.nombre]
          ])
        ]),
        s("div", oo, [
          e[14] || (e[14] = s("label", {
            class: "form-label mb-1",
            for: "flujo-descripcion"
          }, "Descripción", -1)),
          N(s("input", {
            id: "flujo-descripcion",
            "onUpdate:modelValue": e[1] || (e[1] = (t) => r.descripcion = t),
            type: "text",
            class: "form-control form-control-sm",
            maxlength: "2000"
          }, null, 512), [
            [D, r.descripcion]
          ])
        ]),
        s("div", to, [
          s("div", ao, [
            N(s("input", {
              id: "flujo-activo",
              "onUpdate:modelValue": e[2] || (e[2] = (t) => r.activo = t),
              type: "checkbox",
              class: "form-check-input"
            }, null, 512), [
              [ge, r.activo]
            ]),
            e[15] || (e[15] = s("label", {
              class: "form-check-label",
              for: "flujo-activo"
            }, "Activo", -1))
          ])
        ])
      ], 32),
      s("div", no, [
        e[16] || (e[16] = s("span", { class: "small text-secondary" }, "Agregar nodo:", -1)),
        (p(!0), v(F, null, G(x(pe), (t) => (p(), v("button", {
          key: t.tipo,
          type: "button",
          class: "btn btn-sm btn-outline-success",
          onClick: (m) => q(t)
        }, g(t.titulo), 9, ro))), 128)),
        e[17] || (e[17] = s("span", { class: "vr mx-1" }, null, -1)),
        s("button", {
          type: "button",
          class: "btn btn-sm btn-secondary",
          disabled: !E.value,
          onClick: e[4] || (e[4] = (t) => E.value.deshacer())
        }, "Deshacer", 8, so),
        s("button", {
          type: "button",
          class: "btn btn-sm btn-secondary",
          disabled: !E.value,
          onClick: e[5] || (e[5] = (t) => E.value.rehacer())
        }, "Rehacer", 8, io),
        s("button", {
          type: "button",
          class: "btn btn-sm btn-danger",
          disabled: !d.value.length,
          onClick: Q
        }, " Eliminar selección ", 8, lo)
      ]),
      s("div", co, [
        E.value ? (p(), I(x(he), {
          key: 0,
          ref_key: "lienzo",
          ref: f,
          grafo: x(C),
          historial: E.value,
          etiquetas: { lienzo: "Editor de flujo" },
          class: "w-100 h-100",
          onSeleccion: K
        }, {
          nodo: je(({ nodo: t }) => [
            t.tipo === "disparo" ? (p(), v("div", uo, [
              s("button", {
                type: "button",
                class: "btn btn-sm btn-success w-100",
                disabled: !R.value,
                title: R.value ? "Ejecuta desde este nodo (versión guardada)" : "Guardá el flujo y activalo para disparar",
                onPointerdown: e[6] || (e[6] = L(() => {
                }, ["stop"])),
                onMousedown: e[7] || (e[7] = L(() => {
                }, ["stop"])),
                onClick: L((m) => X(t.id), ["stop"])
              }, " ▶ Disparar ", 40, mo)
            ])) : h("", !0)
          ]),
          _: 1
        }, 8, ["grafo", "historial"])) : h("", !0),
        s("div", po, [
          f.value ? (p(), I(x(Ee), {
            key: 0,
            "controles-de": f.value
          }, null, 8, ["controles-de"])) : h("", !0)
        ])
      ]),
      y.value ? (p(), v("div", fo, [
        s("strong", bo, "Datos del nodo (" + g(y.value.tipo) + ")", 1),
        y.value.tipo === "comando" ? (p(), v("div", vo, [
          s("div", go, [
            e[18] || (e[18] = s("label", {
              class: "form-label mb-1",
              for: "nodo-ejecutable"
            }, "Ejecutable", -1)),
            N(s("input", {
              id: "nodo-ejecutable",
              "onUpdate:modelValue": e[8] || (e[8] = (t) => c.ejecutable = t),
              type: "text",
              class: "form-control form-control-sm",
              maxlength: "255"
            }, null, 512), [
              [D, c.ejecutable]
            ])
          ]),
          s("div", jo, [
            e[19] || (e[19] = s("label", {
              class: "form-label mb-1",
              for: "nodo-argumentos"
            }, "Argumentos (uno por línea)", -1)),
            N(s("textarea", {
              id: "nodo-argumentos",
              "onUpdate:modelValue": e[9] || (e[9] = (t) => c.argumentosTexto = t),
              class: "form-control form-control-sm",
              rows: "2"
            }, null, 512), [
              [D, c.argumentosTexto]
            ])
          ])
        ])) : y.value.tipo === "espera" ? (p(), v("div", _o, [
          s("div", yo, [
            e[20] || (e[20] = s("label", {
              class: "form-label mb-1",
              for: "nodo-segundos"
            }, "Segundos (0 a 3600)", -1)),
            N(s("input", {
              id: "nodo-segundos",
              "onUpdate:modelValue": e[10] || (e[10] = (t) => c.segundos = t),
              type: "number",
              min: "0",
              max: "3600",
              class: "form-control form-control-sm"
            }, null, 512), [
              [
                D,
                c.segundos,
                void 0,
                { number: !0 }
              ]
            ])
          ])
        ])) : M(y.value.tipo) ? (p(), v("div", ho, [
          s("div", Eo, [
            e[21] || (e[21] = s("label", {
              class: "form-label mb-1",
              for: "nodo-modelo"
            }, "Modelo", -1)),
            N(s("select", {
              id: "nodo-modelo",
              "onUpdate:modelValue": e[11] || (e[11] = (t) => c.modelo = t),
              class: "form-select form-select-sm"
            }, [
              s("option", xo, g(T.value ? "Cargando modelos…" : "Seleccioná un modelo"), 1),
              (p(!0), v(F, null, G(H.value, (t) => (p(), v("option", {
                key: t.valor,
                value: t.valor
              }, g(t.etiqueta), 9, ko))), 128))
            ], 512), [
              [_e, c.modelo]
            ]),
            A.value ? (p(), v("div", $o, g(A.value), 1)) : h("", !0)
          ]),
          s("div", wo, [
            s("label", Co, [
              e[22] || (e[22] = te(" Prompt ", -1)),
              s("span", {
                class: z({ "text-danger": j.value > B })
              }, "(" + g(j.value) + " / " + g(B) + " bytes)", 3)
            ]),
            N(s("textarea", {
              id: "nodo-prompt",
              "onUpdate:modelValue": e[12] || (e[12] = (t) => c.prompt = t),
              class: "form-control form-control-sm",
              rows: "3"
            }, null, 512), [
              [D, c.prompt]
            ])
          ])
        ])) : y.value.tipo === "disparo" ? (p(), v("div", So, ' Este nodo inicia la ejecución desde su botón "Disparar". Se ejecuta el nodo y lo que sigue por sus conexiones, usando la versión guardada del flujo. ')) : h("", !0),
        y.value.tipo !== "disparo" ? (p(), v("div", No, [
          s("button", {
            type: "button",
            class: "btn btn-sm btn-warning",
            onClick: Y
          }, "Aplicar datos del nodo")
        ])) : h("", !0)
      ])) : h("", !0)
    ]));
  }
}, Do = /* @__PURE__ */ ue(Ao, [["__scopeId", "data-v-9930a503"]]), Po = { class: "d-flex justify-content-end gap-2" }, Oo = ["disabled"], To = {
  __name: "FlujoEditorFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(n) {
    const a = n, o = k(() => a.parametros._modalState);
    return (i, r) => (p(), v("div", Po, [
      s("button", {
        type: "button",
        class: "btn btn-secondary",
        onClick: r[0] || (r[0] = (b) => n.parametros.cerrar())
      }, "Cancelar"),
      s("button", {
        type: "button",
        class: "btn btn-success",
        disabled: o.value.guardando,
        onClick: r[1] || (r[1] = (b) => {
          var f, d;
          return (d = (f = o.value).guardar) == null ? void 0 : d.call(f);
        })
      }, g(o.value.guardando ? "Guardando..." : "Guardar"), 9, Oo)
    ]));
  }
};
function Mo(n) {
  return n("flujos.crear");
}
function zo(n) {
  return n("flujos.editar");
}
function Fo(n) {
  return n("flujos.eliminar");
}
function Io(n) {
  return n("flujos.activar");
}
function fe(n, a) {
  return !!n && n.activo === !0 && a("flujos.ejecutar");
}
function Ro(n, a) {
  return fe(n, a);
}
function qo(n) {
  return n("flujos.historial");
}
function Vo(n) {
  return n("flujos.ejecutar");
}
const Uo = { class: "flujos-admin" }, Lo = { class: "nav nav-tabs mb-2" }, Bo = { class: "nav-item" }, Go = {
  key: 0,
  class: "nav-item"
}, Ho = {
  key: 0,
  class: "mb-3"
}, Jo = {
  key: 1,
  class: "alert alert-danger py-2 small",
  role: "alert"
}, Zo = {
  __name: "FlujosAdmin",
  props: {
    api: { type: Object, required: !0 },
    socket: { type: Object, default: null },
    tienePermiso: { type: Function, required: !0 }
  },
  setup(n) {
    const a = n, { mostrar_modal: o, ocultar_modal: i, mostrar_confirm: r, mostrar_alerta: b } = le(), f = Ce(a.api), d = Pe({ cliente: f, socket: a.socket }), u = $("flujos"), c = $(""), j = $(null), _ = $(null), T = k(() => qo(a.tienePermiso)), A = k(() => a.tienePermiso("flujos.ver")), M = k(() => Vo(a.tienePermiso)), H = { ver: !1, crear: !1, editar: !1, eliminar: !1 }, R = [
      { field: "id", headerName: "N°", type: "number", sortable: !1 },
      { field: "nombre", headerName: "Nombre", sortable: !1 },
      { field: "descripcion", headerName: "Descripción", sortable: !1 },
      { field: "cantidad_nodos", headerName: "Nodos", type: "number", sortable: !1 },
      { field: "activo", headerName: "Activo", type: "boolean", sortable: !1 }
    ], J = {
      list: async (e) => {
        const t = await f.listar({ page: e.page, pageSize: e.pageSize, search: e.search });
        return {
          status: !0,
          data: { rows: t.data, totalRecords: t.total, fields_def: R }
        };
      }
    }, X = k(() => {
      var e, t;
      return {
        lazy: !0,
        infiniteScroll: !1,
        selectionMode: "single",
        elementName: { singular: "Flujo", gender: "M" },
        valueFormatters: {
          nombre: (m) => O(m.nombre),
          descripcion: (m) => O(m.descripcion ?? ""),
          activo: (m) => m.activo ? "Sí" : "No"
        },
        buttons: {
          toolbar: [
            { key: "nuevo", icon: "plus", severity: "success", label: "Nuevo", isDisabled: () => !Mo(a.tienePermiso), onClick: K },
            { key: "editar", icon: "pencil", severity: "warning", label: "Editar", isDisabled: () => !_.value || !zo(a.tienePermiso), onClick: V },
            {
              key: "activar",
              icon: "refresh",
              severity: (e = _.value) != null && e.activo ? "danger" : "success",
              label: (t = _.value) != null && t.activo ? "Desactivar" : "Activar",
              isDisabled: () => !_.value || !Io(a.tienePermiso),
              onClick: Y
            },
            { key: "ejecutar", icon: "plus", severity: "success", label: "Ejecutar", isDisabled: () => !fe(_.value, a.tienePermiso), onClick: Q },
            { key: "eliminar", icon: "trash", severity: "danger", label: "Eliminar", isDisabled: () => !_.value || !Fo(a.tienePermiso), onClick: W }
          ],
          rowActions: []
        }
      };
    });
    function C(e) {
      _.value = Array.isArray(e) ? e[0] ?? null : e;
    }
    function E() {
      var e;
      (e = j.value) == null || e.refresh();
    }
    function y(e) {
      b(e.message, { tipo: "error", texto_plano: !0 });
    }
    function q(e, t) {
      const m = { code: null }, w = P({
        _modalState: P({}),
        flujo: t,
        guardarFlujo: async (S) => {
          t ? await f.editar(t.id, S) : await f.crear(S), i(m.code), E();
        },
        cerrar: () => i(m.code),
        // Disparo desde un nodo: usa la versión guardada del flujo (el editor lo indica).
        puedeDisparar: Ro(t, a.tienePermiso),
        dispararNodo: async (S) => {
          try {
            await f.dispararNodo(t.id, S), b('Ejecución iniciada. La seguís en "En ejecución" o en el historial.', { tipo: "info", texto_plano: !0 });
          } catch (Z) {
            y(Z);
          }
        },
        listarModelos: (S) => f.modelosAgente(S).then((Z) => Z.data)
      }), { code: U } = o({ body: Do, footer: To }, e, w, { size: "full" });
      m.code = U;
    }
    function K() {
      q("Nuevo flujo", null);
    }
    async function V() {
      if (_.value)
        try {
          const e = await f.ver(_.value.id);
          q(`Editar flujo: ${_.value.nombre}`, e.data);
        } catch (e) {
          y(e);
        }
    }
    async function Y() {
      const e = _.value;
      if (e)
        try {
          await f.activar(e.id, !e.activo), E();
        } catch (t) {
          y(t);
        }
    }
    function Q() {
      const e = _.value;
      e && r({
        title: "Ejecutar flujo",
        text: `¿Ejecutar el flujo "${e.nombre}" ahora?`,
        texto_plano: !0,
        severity_confirmar: "success",
        confirmar_accion: async () => {
          try {
            await f.ejecutar(e.id);
          } catch (t) {
            y(t);
          }
        }
      });
    }
    function W() {
      const e = _.value;
      e && r({
        title: "Eliminar flujo",
        text: `¿Eliminar el flujo "${e.nombre}"? El historial de ejecuciones se conserva.`,
        texto_plano: !0,
        severity_confirmar: "danger",
        confirmar_accion: async () => {
          try {
            await f.eliminar(e.id), _.value = null, E();
          } catch (t) {
            y(t);
          }
        }
      });
    }
    async function l(e) {
      try {
        await f.cancelar(e);
      } catch (t) {
        c.value = t.message;
      }
    }
    return ye(() => {
      A.value && (d.escuchar(), d.cargar());
    }), se(() => {
      d.dejar();
    }), (e, t) => (p(), v("div", Uo, [
      s("ul", Lo, [
        s("li", Bo, [
          s("button", {
            type: "button",
            class: z(["nav-link", { active: u.value === "flujos" }]),
            onClick: t[0] || (t[0] = (m) => u.value = "flujos")
          }, " Flujos ", 2)
        ]),
        T.value ? (p(), v("li", Go, [
          s("button", {
            type: "button",
            class: z(["nav-link", { active: u.value === "historial" }]),
            onClick: t[1] || (t[1] = (m) => u.value = "historial")
          }, " Historial ", 2)
        ])) : h("", !0)
      ]),
      u.value === "flujos" ? (p(), v(F, { key: 0 }, [
        A.value && x(d).ejecuciones.value.length > 0 ? (p(), v("div", Ho, [
          t[2] || (t[2] = s("h6", { class: "mb-2" }, "En ejecución", -1)),
          (p(!0), v(F, null, G(x(d).ejecuciones.value, (m) => (p(), I(me, {
            key: m.ejecucion_id,
            ejecucion: m,
            "puede-cancelar": M.value,
            onCancelar: l
          }, null, 8, ["ejecucion", "puede-cancelar"]))), 128))
        ])) : h("", !0),
        c.value ? (p(), v("div", Jo, g(c.value), 1)) : h("", !0),
        re(x(ie), {
          id: "flujos",
          ref_key: "tabla",
          ref: j,
          api: J,
          config: X.value,
          permisos: H,
          onRowSelected: C,
          onRowDoubleClick: V
        }, null, 8, ["config"])
      ], 64)) : (p(), I(Ye, {
        key: 1,
        cliente: x(f)
      }, null, 8, ["cliente"]))
    ]));
  }
};
export {
  $e as EVENTOS_PROGRESO,
  me as EjecucionProgreso,
  Do as FlujoEditor,
  To as FlujoEditorFooter,
  Zo as FlujosAdmin,
  Ye as HistorialEjecuciones,
  ee as PROVEEDOR_AGENTE,
  pe as TIPOS_NODO,
  Ae as aplicarEvento,
  De as calcularProgreso,
  Ce as crearClienteFlujos,
  Pe as crearProgreso,
  Ne as mezclarEnCurso,
  ce as normalizarEnCurso,
  Io as puedeActivar,
  Vo as puedeCancelar,
  Mo as puedeCrear,
  Ro as puedeDispararNodo,
  zo as puedeEditar,
  fe as puedeEjecutar,
  Fo as puedeEliminar,
  qo as puedeVerHistorial
};
//# sourceMappingURL=vue-greenborn-flujos.js.map
