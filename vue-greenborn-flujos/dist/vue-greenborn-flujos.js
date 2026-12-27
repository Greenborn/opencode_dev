import { ref as D, computed as M, openBlock as c, createElementBlock as p, createElementVNode as l, toDisplayString as j, normalizeClass as J, createCommentVNode as S, normalizeStyle as $e, Fragment as O, renderList as L, unref as k, createVNode as oe, createBlock as ie, reactive as q, onBeforeUnmount as ae, withModifiers as ee, createTextVNode as be, withDirectives as A, vModelText as P, vModelCheckbox as ke, onMounted as ce, vModelSelect as de, vModelDynamic as Se, markRaw as G, watchEffect as Ce, nextTick as Me, withCtx as we } from "vue";
import { TableEditor as ge } from "@greenborn/vue-table-editor";
import { useModal as ue } from "@greenborn/vue-greenborn-modal-manager";
import { GrafoLienzo as Ne } from "@greenborn/vue-greenborn-node-editor/vue";
import { crearGrafo as Ae, crearHistorial as De } from "@greenborn/vue-greenborn-node-editor";
const Oe = [
  "flujos:ejecucion:inicio",
  "flujos:ejecucion:paso",
  "flujos:ejecucion:salida",
  "flujos:ejecucion:fin"
];
async function qe(a, o, e, n = {}) {
  const r = await a.request(o, e, n);
  if (r && r.status === !1) {
    const m = Array.isArray(r.errors) ? r.errors : [], f = r.message ?? "La operación no se pudo completar", s = new Error(m.length > 0 ? `${f}: ${m.join("; ")}` : f);
    throw s.errores = m, s;
  }
  return r;
}
function Pe(a) {
  if (!a || typeof a.request != "function")
    throw new Error("api.request(metodo, ruta, { params, body }) es requerido");
  const o = (e, n, r) => qe(a, e, n, r);
  return {
    listar: (e) => o("get", "/", { params: e }),
    ver: (e) => o("get", `/${e}`),
    crear: (e) => o("post", "/", { body: e }),
    editar: (e, n) => o("put", `/${e}`, { body: n }),
    eliminar: (e) => o("delete", `/${e}`),
    activar: (e, n) => o("patch", `/${e}/activo`, { body: { activo: n } }),
    ejecutar: (e) => o("post", `/${e}/ejecuciones`),
    dispararNodo: (e, n) => o("post", `/${e}/nodos/${encodeURIComponent(n)}/disparar`),
    modelosAgente: (e) => o("get", `/agentes/${encodeURIComponent(e)}/modelos`),
    cancelar: (e) => o("post", `/ejecuciones/${e}/cancelar`),
    enCurso: () => o("get", "/ejecuciones/en-curso"),
    historialGlobal: (e) => o("get", "/ejecuciones", { params: e }),
    historialFlujo: (e, n) => o("get", `/${e}/ejecuciones`, { params: n }),
    ejecucion: (e) => o("get", `/ejecuciones/${e}`)
  };
}
const ze = ["ok", "error", "omitido", "cancelado"];
function pe(a, o, e) {
  return a.some((r) => r.orden === o) ? a.map((r) => r.orden === o ? { ...r, ...e } : r) : [...a, { orden: o, nodo_id: e.nodo_id ?? null, estado: "pendiente", salida: "", ...e }].sort((r, m) => r.orden - m.orden);
}
function me(a, o, e) {
  return a.map((n) => n.ejecucion_id === o ? e(n) : n);
}
function _e(a) {
  return {
    ejecucion_id: a.ejecucion_id,
    flujo_id: a.flujo_id,
    flujo_nombre: a.flujo_nombre,
    total_pasos: a.total_pasos,
    paso_actual: a.paso_actual ?? null,
    estado: "en_curso",
    error: null,
    pasos: (a.pasos ?? []).map((o) => ({ ...o, salida: o.salida ?? "" }))
  };
}
function Te(a, o) {
  const e = o.map(_e), n = new Set(e.map((r) => r.ejecucion_id));
  return [...e, ...a.filter((r) => !n.has(r.ejecucion_id))];
}
function Ve(a, o, e) {
  switch (o) {
    case "flujos:ejecucion:inicio":
      return a.some((n) => n.ejecucion_id === e.ejecucion_id) ? a : [...a, _e({ ...e, paso_actual: null, pasos: [] })];
    case "flujos:ejecucion:paso":
      return me(a, e.ejecucion_id, (n) => ({
        ...n,
        paso_actual: e.estado === "en_curso" ? e.orden : n.paso_actual,
        pasos: pe(n.pasos, e.orden, { nodo_id: e.nodo_id, estado: e.estado })
      }));
    case "flujos:ejecucion:salida":
      return me(a, e.ejecucion_id, (n) => {
        const r = n.pasos.find((f) => f.orden === e.orden), m = r ? r.salida : "";
        return {
          ...n,
          pasos: pe(n.pasos, e.orden, { nodo_id: e.nodo_id, salida: m + e.fragmento })
        };
      });
    case "flujos:ejecucion:fin":
      return a.filter((n) => n.ejecucion_id !== e.ejecucion_id);
    default:
      return a;
  }
}
function Re(a) {
  const o = a.total_pasos ?? 0, e = (a.pasos ?? []).filter((r) => ze.includes(r.estado)).length, n = o > 0 ? Math.round(e / o * 100) : 0;
  return { terminados: e, total: o, porcentaje: n };
}
function Ie({ cliente: a, socket: o }) {
  const e = D([]), n = D(""), r = /* @__PURE__ */ new Map();
  async function m() {
    try {
      const i = await a.enCurso();
      e.value = Te(e.value, i.data ?? []), n.value = "";
    } catch (i) {
      n.value = i.message;
    }
  }
  function f() {
    if (!(!o || r.size > 0))
      for (const i of Oe) {
        const t = (x) => {
          e.value = Ve(e.value, i, x);
        };
        r.set(i, t), o.on(i, t);
      }
  }
  function s() {
    if (o) {
      for (const [i, t] of r) o.off(i, t);
      r.clear();
    }
  }
  return { ejecuciones: e, error: n, cargar: m, escuchar: f, dejar: s };
}
const je = {
  en_curso: "En curso",
  completado: "Completado",
  error: "Error",
  cancelado: "Cancelado"
}, Fe = {
  pendiente: "Pendiente",
  en_curso: "En curso",
  ok: "OK",
  error: "Error",
  omitido: "Omitido",
  cancelado: "Cancelado"
}, Ue = {
  en_curso: "text-bg-primary",
  completado: "text-bg-success",
  error: "text-bg-danger",
  cancelado: "text-bg-secondary"
}, Le = {
  pendiente: "text-bg-light",
  en_curso: "text-bg-primary",
  ok: "text-bg-success",
  error: "text-bg-danger",
  omitido: "text-bg-light",
  cancelado: "text-bg-secondary"
};
function H(a) {
  return String(a ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const ye = (a, o) => {
  const e = a.__vccOpts || a;
  for (const [n, r] of o)
    e[n] = r;
  return e;
}, Be = { class: "ejecucion-progreso border rounded p-2 mb-2 bg-body" }, Ge = { class: "d-flex justify-content-between align-items-center gap-2 mb-1" }, He = { class: "text-truncate" }, Je = { class: "d-flex align-items-center gap-2" }, Xe = ["aria-valuenow"], Ke = { class: "list-unstyled mb-0 small" }, We = { class: "d-flex align-items-center gap-2" }, Ye = { class: "text-truncate" }, Ze = {
  key: 0,
  class: "text-secondary"
}, Qe = {
  key: 0,
  class: "salida-paso bg-body-tertiary rounded p-2 mt-1 mb-0"
}, eo = {
  key: 0,
  class: "text-danger small mt-1"
}, oo = {
  __name: "EjecucionProgreso",
  props: {
    ejecucion: { type: Object, required: !0 },
    mostrarSalida: { type: Boolean, default: !0 },
    puedeCancelar: { type: Boolean, default: !1 }
  },
  emits: ["cancelar"],
  setup(a) {
    const o = a, e = M(() => Re(o.ejecucion)), n = M(() => [...o.ejecucion.pasos ?? []].sort((i, t) => i.orden - t.orden)), r = M(() => je[o.ejecucion.estado] ?? o.ejecucion.estado), m = M(() => Ue[o.ejecucion.estado] ?? "text-bg-light");
    function f(i) {
      return Fe[i] ?? i;
    }
    function s(i) {
      return Le[i] ?? "text-bg-light";
    }
    return (i, t) => (c(), p("div", Be, [
      l("div", Ge, [
        l("strong", He, j(a.ejecucion.flujo_nombre), 1),
        l("div", Je, [
          l("span", {
            class: J(["badge", m.value])
          }, j(r.value), 3),
          a.puedeCancelar && a.ejecucion.estado === "en_curso" ? (c(), p("button", {
            key: 0,
            type: "button",
            class: "btn btn-sm btn-danger",
            onClick: t[0] || (t[0] = (x) => i.$emit("cancelar", a.ejecucion.ejecucion_id))
          }, " Cancelar ")) : S("", !0)
        ])
      ]),
      l("div", {
        class: "progress mb-2",
        role: "progressbar",
        "aria-label": "Progreso de la ejecución",
        "aria-valuenow": e.value.porcentaje,
        "aria-valuemin": "0",
        "aria-valuemax": "100",
        style: { height: "14px" }
      }, [
        l("div", {
          class: "progress-bar",
          style: $e({ width: `${e.value.porcentaje}%` })
        }, j(e.value.terminados) + "/" + j(e.value.total), 5)
      ], 8, Xe),
      l("ol", Ke, [
        (c(!0), p(O, null, L(n.value, (x) => (c(), p("li", {
          key: x.orden,
          class: "mb-1"
        }, [
          l("div", We, [
            l("span", {
              class: J(["badge", s(x.estado)])
            }, j(f(x.estado)), 3),
            l("span", Ye, j(x.nodo_id), 1),
            x.codigo_salida !== null && x.codigo_salida !== void 0 ? (c(), p("span", Ze, " (código " + j(x.codigo_salida) + ") ", 1)) : S("", !0)
          ]),
          a.mostrarSalida && x.salida ? (c(), p("pre", Qe, j(x.salida), 1)) : S("", !0)
        ]))), 128))
      ]),
      a.ejecucion.error ? (c(), p("div", eo, j(a.ejecucion.error), 1)) : S("", !0)
    ]));
  }
}, he = /* @__PURE__ */ ye(oo, [["__scopeId", "data-v-adaa9394"]]), ao = { class: "small text-secondary mb-2" }, to = {
  __name: "EjecucionDetalle",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const e = a.parametros.ejecucion;
    function n(r) {
      return r ? new Date(r).toLocaleString("es-AR") : "-";
    }
    return (r, m) => (c(), p("div", null, [
      l("p", ao, " Iniciada: " + j(n(k(e).iniciado_en)) + " · Terminada: " + j(n(k(e).terminado_en)) + " · Disparo: " + j(k(e).disparo), 1),
      oe(he, { ejecucion: k(e) }, null, 8, ["ejecucion"])
    ]));
  }
}, ro = {
  __name: "HistorialEjecuciones",
  props: {
    cliente: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a, { mostrar_modal: e } = ue(), n = [
      { field: "id", headerName: "N°", type: "number", sortable: !1 },
      { field: "flujo_nombre", headerName: "Flujo", sortable: !1 },
      { field: "estado", headerName: "Estado", sortable: !1 },
      { field: "disparo", headerName: "Disparo", sortable: !1 },
      { field: "total_pasos", headerName: "Pasos", type: "number", sortable: !1 },
      { field: "iniciado_en", headerName: "Iniciado", sortable: !1 },
      { field: "terminado_en", headerName: "Terminado", sortable: !1 }
    ], r = {
      list: async (s) => {
        const i = await o.cliente.historialGlobal({
          page: s.page,
          pageSize: s.pageSize,
          search: s.search
        });
        return {
          status: !0,
          data: { rows: i.data, totalRecords: i.total, fields_def: n }
        };
      }
    }, m = {
      lazy: !0,
      infiniteScroll: !1,
      selectionMode: "single",
      elementName: { singular: "Ejecución", gender: "F" },
      buttons: { toolbar: [], rowActions: [] },
      valueFormatters: {
        flujo_nombre: (s) => H(s.flujo_nombre),
        estado: (s) => H(je[s.estado] ?? s.estado),
        iniciado_en: (s) => H(s.iniciado_en ? new Date(s.iniciado_en).toLocaleString("es-AR") : "-"),
        terminado_en: (s) => H(s.terminado_en ? new Date(s.terminado_en).toLocaleString("es-AR") : "-")
      }
    };
    async function f(s) {
      const i = await o.cliente.ejecucion(s.id);
      e(to, `Ejecución ${s.id}`, { ejecucion: i.data }, { size: "lg" });
    }
    return (s, i) => (c(), ie(k(ge), {
      id: "flujos-historial",
      api: r,
      config: m,
      permisos: { ver: !0, crear: !1, editar: !1, eliminar: !1 },
      onRowDoubleClick: f
    }));
  }
}, te = [
  {
    tipo: "comando",
    titulo: "Comando",
    descripcion: "Ejecuta un programa en el servidor.",
    entradas: [{ id: "entrada", nombre: "Entrada" }],
    salidas: [{ id: "salida", nombre: "Salida" }],
    datosIniciales: () => ({ titulo: "Comando", ejecutable: "", argumentos: [] })
  },
  {
    tipo: "espera",
    titulo: "Espera",
    descripcion: "Pausa el flujo los segundos indicados.",
    entradas: [{ id: "entrada", nombre: "Entrada" }],
    salidas: [{ id: "salida", nombre: "Salida" }],
    datosIniciales: () => ({ titulo: "Espera", segundos: 1 })
  },
  {
    tipo: "disparo",
    titulo: "Disparo",
    descripcion: "Botón para iniciar la ejecución desde este punto.",
    entradas: [],
    salidas: [{ id: "salida", nombre: "Salida" }],
    datosIniciales: () => ({ titulo: "Disparo" })
  },
  {
    tipo: "agente-claude",
    titulo: "Agente Claude",
    descripcion: "Envía un prompt a Claude Code.",
    entradas: [{ id: "entrada", nombre: "Entrada" }],
    salidas: [{ id: "salida", nombre: "Salida" }],
    datosIniciales: () => ({ titulo: "Agente Claude", prompt: "", modelo: "" })
  },
  {
    tipo: "agente-opencode",
    titulo: "Agente opencode",
    descripcion: "Envía un prompt a opencode.",
    entradas: [{ id: "entrada", nombre: "Entrada" }],
    salidas: [{ id: "salida", nombre: "Salida" }],
    datosIniciales: () => ({ titulo: "Agente opencode", prompt: "", modelo: "" })
  }
], fe = [{ id: "entrada", nombre: "Entrada" }], ve = [{ id: "cuerpo", nombre: "Cuerpo" }, { id: "salida", nombre: "Salida" }], no = [
  ["igual", "es igual a"],
  ["distinto", "es distinto de"],
  ["mayor", "es mayor que"],
  ["menor", "es menor que"],
  ["mayor_igual", "es mayor o igual que"],
  ["menor_igual", "es menor o igual que"],
  ["contiene", "contiene"],
  ["vacio", "está vacío"],
  ["no_vacio", "no está vacío"]
].map(([a, o]) => ({ valor: a, etiqueta: o }));
te.push(
  {
    tipo: "para",
    titulo: "Para (for)",
    descripcion: 'Repite la salida "Cuerpo" por cada elemento de una lista o una cantidad de veces.',
    entradas: fe,
    salidas: ve,
    datosIniciales: () => ({ titulo: "Para (for)", modo: "lista", lista: "", veces: 1, variable: "item" }),
    campos: [
      { clave: "modo", etiqueta: "Recorrer", tipo: "select", opciones: [{ valor: "lista", etiqueta: "Una lista" }, { valor: "veces", etiqueta: "Una cantidad de veces" }] },
      { clave: "lista", etiqueta: "Nombre de la variable con la lista", tipo: "texto", visible: (a) => a.modo === "lista" },
      { clave: "veces", etiqueta: "Repeticiones (0 a 1000)", tipo: "numero", visible: (a) => a.modo === "veces" },
      { clave: "variable", etiqueta: "Variable del elemento actual", tipo: "texto", ayuda: "En el cuerpo usala como {{item}} o {{item.campo}}." }
    ]
  },
  {
    tipo: "mientras",
    titulo: "Mientras (while)",
    descripcion: 'Repite la salida "Cuerpo" mientras se cumpla la condición.',
    entradas: fe,
    salidas: ve,
    datosIniciales: () => ({ titulo: "Mientras (while)", izquierda: "", operador: "no_vacio", derecha: "", maxIteraciones: 100, variable: "" }),
    campos: [
      { clave: "izquierda", etiqueta: "Valor a evaluar", tipo: "texto", ayuda: "Admite variables, ej. {{notas.length}}." },
      { clave: "operador", etiqueta: "Condición", tipo: "select", opciones: no },
      { clave: "derecha", etiqueta: "Comparar con", tipo: "texto", visible: (a) => !["vacio", "no_vacio"].includes(a.operador) },
      { clave: "maxIteraciones", etiqueta: "Máximo de iteraciones (1 a 1000)", tipo: "numero" },
      { clave: "variable", etiqueta: "Variable con el número de iteración (opcional)", tipo: "texto" }
    ]
  }
);
const so = { "agente-claude": "claude", "agente-opencode": "opencode" };
function le(a, o = te) {
  return o.find((e) => e.tipo === a) ?? null;
}
const io = {
  key: 0,
  class: "alert alert-danger py-2 mb-0 small",
  role: "alert"
}, lo = { "data-help": "flujos-config-nombre" }, co = { "data-help": "flujos-config-descripcion" }, uo = {
  class: "form-check form-switch",
  "data-help": "flujos-config-activo"
}, po = {
  __name: "FlujoConfigModal",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a, e = q({ ...o.parametros.valores }), n = D(o.parametros.aviso ?? ""), r = o.parametros._modalState;
    function m() {
      if (!e.nombre.trim()) {
        n.value = "El nombre es obligatorio";
        return;
      }
      o.parametros.aplicar({ ...e }), o.parametros.cerrar();
    }
    return r.aplicar = m, ae(() => {
      r.aplicar = void 0;
    }), (f, s) => (c(), p("form", {
      class: "d-flex flex-column gap-3 overflow-auto",
      onSubmit: ee(m, ["prevent"])
    }, [
      n.value ? (c(), p("div", io, j(n.value), 1)) : S("", !0),
      l("div", lo, [
        s[3] || (s[3] = l("label", {
          class: "form-label mb-1",
          for: "flujo-nombre"
        }, [
          be("Nombre "),
          l("span", { class: "text-danger" }, "*")
        ], -1)),
        A(l("input", {
          id: "flujo-nombre",
          "onUpdate:modelValue": s[0] || (s[0] = (i) => e.nombre = i),
          type: "text",
          class: "form-control",
          maxlength: "150"
        }, null, 512), [
          [P, e.nombre]
        ])
      ]),
      l("div", co, [
        s[4] || (s[4] = l("label", {
          class: "form-label mb-1",
          for: "flujo-descripcion"
        }, "Descripción", -1)),
        A(l("textarea", {
          id: "flujo-descripcion",
          "onUpdate:modelValue": s[1] || (s[1] = (i) => e.descripcion = i),
          class: "form-control",
          rows: "3",
          maxlength: "2000"
        }, null, 512), [
          [P, e.descripcion]
        ])
      ]),
      l("div", uo, [
        A(l("input", {
          id: "flujo-activo",
          "onUpdate:modelValue": s[2] || (s[2] = (i) => e.activo = i),
          type: "checkbox",
          class: "form-check-input"
        }, null, 512), [
          [ke, e.activo]
        ]),
        s[5] || (s[5] = l("label", {
          class: "form-check-label",
          for: "flujo-activo"
        }, "Activo", -1))
      ])
    ], 32));
  }
}, mo = { class: "d-flex justify-content-end gap-2 p-2" }, fo = {
  __name: "FlujoConfigModalFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    return (o, e) => (c(), p("div", mo, [
      l("button", {
        type: "button",
        class: "btn btn-secondary",
        onClick: e[0] || (e[0] = (n) => a.parametros.cerrar())
      }, "Cancelar"),
      l("button", {
        type: "button",
        class: "btn btn-success",
        "data-help": "flujos-config-aceptar",
        onClick: e[1] || (e[1] = (n) => {
          var r, m;
          return (m = (r = a.parametros._modalState).aplicar) == null ? void 0 : m.call(r);
        })
      }, " Aceptar ")
    ]));
  }
}, vo = {
  class: "list-group overflow-auto",
  "data-help": "flujos-agregar-opciones"
}, bo = ["data-tipo", "onClick"], go = { class: "d-block" }, _o = { class: "small text-secondary" }, jo = {
  __name: "AgregarNodoModal",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a;
    function e(n) {
      o.parametros.cerrar(), o.parametros.elegir(n);
    }
    return (n, r) => (c(), p("div", vo, [
      (c(!0), p(O, null, L(a.parametros.tipos ?? k(te), (m) => (c(), p("button", {
        key: m.tipo,
        type: "button",
        class: "list-group-item list-group-item-action py-3",
        "data-tipo": m.tipo,
        onClick: (f) => e(m)
      }, [
        l("strong", go, j(m.titulo), 1),
        l("span", _o, j(m.descripcion), 1)
      ], 8, bo))), 128))
    ]));
  }
}, yo = {
  class: "d-flex flex-column gap-3 overflow-auto",
  "data-help": "flujos-nodo-datos"
}, ho = {
  key: 0,
  class: "alert alert-danger py-2 mb-0 small",
  role: "alert"
}, xo = ["for"], Eo = ["id", "onUpdate:modelValue"], $o = ["value"], ko = ["id", "onUpdate:modelValue"], So = ["id", "onUpdate:modelValue"], Co = ["id", "onUpdate:modelValue", "type"], Mo = {
  key: 4,
  class: "form-text"
}, wo = {
  key: 0,
  class: "text-secondary mb-0"
}, No = { key: 3 }, Ao = {
  value: "",
  disabled: ""
}, Do = ["value"], Oo = {
  key: 0,
  class: "text-danger small mt-1"
}, qo = {
  class: "form-label mb-1",
  for: "nodo-prompt"
}, Po = {
  key: 5,
  class: "text-secondary mb-0"
}, zo = { key: 6 }, Q = 65536, To = {
  __name: "NodoDatosModal",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a, { nodo: e, proveedor: n } = o.parametros, r = o.parametros.definicion ?? le(e.tipo), m = (r == null ? void 0 : r.campos) ?? null, f = !m && (e.tipo === "comando" || !!n), s = o.parametros._modalState, i = e.datos ?? {}, t = q({
      ejecutable: i.ejecutable ?? "",
      argumentosTexto: Array.isArray(i.argumentos) ? i.argumentos.join(`
`) : "",
      segundos: typeof i.segundos == "number" ? i.segundos : 1,
      prompt: typeof i.prompt == "string" ? i.prompt : "",
      modelo: typeof i.modelo == "string" ? i.modelo : "",
      variable: typeof i.variable == "string" ? i.variable : ""
    }), x = (g) => {
      if (!g) return "";
      const v = new Date(g);
      return new Date(v.getTime() - v.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    }, $ = q({});
    for (const g of m ?? []) {
      const v = i[g.clave] ?? "";
      t[g.clave] = g.tipo === "fecha" ? x(v) : v;
    }
    const X = M(() => (m ?? []).filter((g) => !g.visible || g.visible(t)));
    s.editable = e.tipo !== "disparo" && (m == null ? void 0 : m.length) !== 0;
    const w = D(""), I = M(() => new TextEncoder().encode(t.prompt).length), B = D([]), z = D(!1), F = D(""), K = M(() => {
      const g = [...B.value];
      return t.modelo && !g.some((v) => v.valor === t.modelo) && g.unshift({ valor: t.modelo, etiqueta: `${t.modelo} (no está en la lista)` }), g;
    });
    ce(async () => {
      for (const g of m ?? [])
        if (g.tipo === "select")
          try {
            const v = typeof g.opciones == "function" ? await g.opciones() : g.opciones, u = t[g.clave];
            $[g.clave] = u === "" || v.some((E) => E.valor === u) ? v : [...v, { valor: u, etiqueta: `${u} (no está en la lista)` }];
          } catch (v) {
            w.value = v.message;
          }
      if (n) {
        z.value = !0;
        try {
          B.value = await o.parametros.listarModelos(n);
        } catch (g) {
          F.value = g.message;
        } finally {
          z.value = !1;
        }
      }
    });
    function T() {
      return t.modelo ? t.prompt.trim() ? I.value > Q ? `El prompt supera los ${Q} bytes` : "" : "El agente necesita el texto del prompt" : "Elegí un modelo para el agente";
    }
    function V() {
      if (w.value = n ? T() : "", w.value) return;
      const g = r.titulo;
      if (m) {
        const u = { titulo: g };
        for (const E of m) {
          const R = t[E.clave];
          u[E.clave] = E.tipo === "fecha" ? R ? new Date(R).toISOString() : "" : R;
        }
        o.parametros.aplicar(u), o.parametros.cerrar();
        return;
      }
      const v = e.tipo === "comando" ? { titulo: g, ejecutable: t.ejecutable.trim(), argumentos: t.argumentosTexto.split(`
`).filter((u) => u.length > 0) } : n ? { titulo: g, prompt: t.prompt, modelo: t.modelo } : { titulo: g, segundos: Number(t.segundos) };
      o.parametros.aplicar(t.variable.trim() ? { ...v, variable: t.variable.trim() } : v), o.parametros.cerrar();
    }
    return s.aplicar = V, ae(() => {
      s.aplicar = void 0;
    }), (g, v) => (c(), p("div", yo, [
      w.value ? (c(), p("div", ho, j(w.value), 1)) : S("", !0),
      k(m) ? (c(), p(O, { key: 1 }, [
        (c(!0), p(O, null, L(X.value, (u) => (c(), p("div", {
          key: u.clave
        }, [
          l("label", {
            class: "form-label mb-1",
            for: `nodo-${u.clave}`
          }, j(u.etiqueta), 9, xo),
          u.tipo === "select" ? A((c(), p("select", {
            key: 0,
            id: `nodo-${u.clave}`,
            "onUpdate:modelValue": (E) => t[u.clave] = E,
            class: "form-select"
          }, [
            (c(!0), p(O, null, L($[u.clave] ?? [], (E) => (c(), p("option", {
              key: E.valor,
              value: E.valor
            }, j(E.etiqueta), 9, $o))), 128))
          ], 8, Eo)), [
            [de, t[u.clave]]
          ]) : u.tipo === "area" ? A((c(), p("textarea", {
            key: 1,
            id: `nodo-${u.clave}`,
            "onUpdate:modelValue": (E) => t[u.clave] = E,
            class: "form-control",
            rows: "5"
          }, null, 8, ko)), [
            [P, t[u.clave]]
          ]) : u.tipo === "numero" ? A((c(), p("input", {
            key: 2,
            id: `nodo-${u.clave}`,
            "onUpdate:modelValue": (E) => t[u.clave] = E,
            type: "number",
            inputmode: "numeric",
            class: "form-control"
          }, null, 8, So)), [
            [
              P,
              t[u.clave],
              void 0,
              { number: !0 }
            ]
          ]) : A((c(), p("input", {
            key: 3,
            id: `nodo-${u.clave}`,
            "onUpdate:modelValue": (E) => t[u.clave] = E,
            type: u.tipo === "fecha" ? "datetime-local" : "text",
            class: "form-control",
            autocapitalize: "off",
            autocorrect: "off",
            spellcheck: "false"
          }, null, 8, Co)), [
            [Se, t[u.clave]]
          ]),
          u.ayuda ? (c(), p("div", Mo, j(u.ayuda), 1)) : S("", !0)
        ]))), 128)),
        k(m).length === 0 ? (c(), p("p", wo, "Este nodo no tiene datos para configurar.")) : S("", !0)
      ], 64)) : k(e).tipo === "comando" ? (c(), p(O, { key: 2 }, [
        l("div", null, [
          v[6] || (v[6] = l("label", {
            class: "form-label mb-1",
            for: "nodo-ejecutable"
          }, "Ejecutable", -1)),
          A(l("input", {
            id: "nodo-ejecutable",
            "onUpdate:modelValue": v[0] || (v[0] = (u) => t.ejecutable = u),
            type: "text",
            class: "form-control",
            maxlength: "255",
            autocapitalize: "off",
            autocorrect: "off",
            spellcheck: "false"
          }, null, 512), [
            [P, t.ejecutable]
          ])
        ]),
        l("div", null, [
          v[7] || (v[7] = l("label", {
            class: "form-label mb-1",
            for: "nodo-argumentos"
          }, "Argumentos (uno por línea)", -1)),
          A(l("textarea", {
            id: "nodo-argumentos",
            "onUpdate:modelValue": v[1] || (v[1] = (u) => t.argumentosTexto = u),
            class: "form-control",
            rows: "5",
            autocapitalize: "off",
            autocorrect: "off",
            spellcheck: "false"
          }, null, 512), [
            [P, t.argumentosTexto]
          ])
        ])
      ], 64)) : k(e).tipo === "espera" ? (c(), p("div", No, [
        v[8] || (v[8] = l("label", {
          class: "form-label mb-1",
          for: "nodo-segundos"
        }, "Segundos (0 a 3600)", -1)),
        A(l("input", {
          id: "nodo-segundos",
          "onUpdate:modelValue": v[2] || (v[2] = (u) => t.segundos = u),
          type: "number",
          inputmode: "numeric",
          min: "0",
          max: "3600",
          class: "form-control"
        }, null, 512), [
          [
            P,
            t.segundos,
            void 0,
            { number: !0 }
          ]
        ])
      ])) : k(n) ? (c(), p(O, { key: 4 }, [
        l("div", null, [
          v[9] || (v[9] = l("label", {
            class: "form-label mb-1",
            for: "nodo-modelo"
          }, "Modelo", -1)),
          A(l("select", {
            id: "nodo-modelo",
            "onUpdate:modelValue": v[3] || (v[3] = (u) => t.modelo = u),
            class: "form-select"
          }, [
            l("option", Ao, j(z.value ? "Cargando modelos…" : "Seleccioná un modelo"), 1),
            (c(!0), p(O, null, L(K.value, (u) => (c(), p("option", {
              key: u.valor,
              value: u.valor
            }, j(u.etiqueta), 9, Do))), 128))
          ], 512), [
            [de, t.modelo]
          ]),
          F.value ? (c(), p("div", Oo, j(F.value), 1)) : S("", !0)
        ]),
        l("div", null, [
          l("label", qo, [
            v[10] || (v[10] = be(" Prompt ", -1)),
            l("span", {
              class: J({ "text-danger": I.value > Q })
            }, "(" + j(I.value) + " / " + j(Q) + " bytes)", 3)
          ]),
          A(l("textarea", {
            id: "nodo-prompt",
            "onUpdate:modelValue": v[4] || (v[4] = (u) => t.prompt = u),
            class: "form-control",
            rows: "8"
          }, null, 512), [
            [P, t.prompt]
          ])
        ])
      ], 64)) : (c(), p("p", Po, ' Este nodo inicia la ejecución desde su botón "Disparar". Se ejecuta el nodo y lo que sigue por sus conexiones, usando la versión guardada del flujo. ')),
      k(f) ? (c(), p("div", zo, [
        v[11] || (v[11] = l("label", {
          class: "form-label mb-1",
          for: "nodo-variable"
        }, "Guardar resultado en la variable (opcional)", -1)),
        A(l("input", {
          id: "nodo-variable",
          "onUpdate:modelValue": v[5] || (v[5] = (u) => t.variable = u),
          type: "text",
          class: "form-control",
          maxlength: "50",
          autocapitalize: "off",
          autocorrect: "off",
          spellcheck: "false"
        }, null, 512), [
          [P, t.variable]
        ]),
        v[12] || (v[12] = l("div", { class: "form-text" }, [
          l("span", null, "Los nodos siguientes la usan como {{nombre}}.")
        ], -1))
      ])) : S("", !0)
    ]));
  }
}, Vo = { class: "d-flex justify-content-end gap-2 p-2" }, Ro = {
  __name: "NodoDatosModalFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    return (o, e) => (c(), p("div", Vo, [
      l("button", {
        type: "button",
        class: "btn btn-secondary",
        onClick: e[0] || (e[0] = (n) => a.parametros.cerrar())
      }, j(a.parametros._modalState.editable === !1 ? "Cerrar" : "Cancelar"), 1),
      a.parametros._modalState.editable !== !1 ? (c(), p("button", {
        key: 0,
        type: "button",
        class: "btn btn-success",
        "data-help": "flujos-nodo-aplicar",
        onClick: e[1] || (e[1] = (n) => {
          var r, m;
          return (m = (r = a.parametros._modalState).aplicar) == null ? void 0 : m.call(r);
        })
      }, " Aplicar ")) : S("", !0)
    ]));
  }
}, Io = { class: "flujo-editor d-flex flex-column gap-2" }, Fo = {
  key: 0,
  class: "alert alert-danger py-2 mb-0 small",
  role: "alert"
}, Uo = {
  class: "flujo-lienzo position-relative border rounded overflow-hidden",
  "data-help": "flujos-editor-lienzo"
}, Lo = {
  key: 0,
  class: "d-flex h-100 align-items-center justify-content-center"
}, Bo = ["disabled", "title", "onClick"], Go = {
  key: 0,
  class: "flujo-vacio text-secondary small"
}, Ho = {
  __name: "FlujoEditor",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a, { mostrar_modal: e, ocultar_modal: n } = ue(), r = o.parametros.flujo ?? null, m = [...te, ...o.parametros.tiposNodo ?? []], f = o.parametros._modalState ?? q({});
    f.guardando = !1;
    const s = q({
      nombre: r ? r.nombre : "",
      descripcion: r ? r.descripcion ?? "" : "",
      activo: r ? r.activo === !0 : !1
    }), i = D(""), t = D(null), x = q({ nodos: [], conexiones: [] }), $ = M(() => !!r && o.parametros.puedeDisparar === !0 && typeof o.parametros.dispararNodo == "function");
    function X(d) {
      var _, h;
      (h = (_ = o.parametros).dispararNodo) == null || h.call(_, d);
    }
    const w = G(Ae());
    if (r && r.grafo)
      try {
        w.cargar(JSON.parse(JSON.stringify(r.grafo)));
      } catch (d) {
        f.sinGrafo = !0, i.value = `El grafo guardado no se pudo cargar: ${d.message}`;
      }
    const I = G(De(w)), B = M(() => t.value ? t.value.nodos.length === 0 : !1), z = M(() => !t.value || x.nodos.length !== 1 ? null : t.value.nodos.find((d) => d.id === x.nodos[0]) ?? null);
    function F(d) {
      x.nodos = [...(d == null ? void 0 : d.nodos) ?? []], x.conexiones = [...(d == null ? void 0 : d.conexiones) ?? []];
    }
    Ce(() => {
      var _, h;
      const d = !!t.value && t.value.seleccion.nodos.size + t.value.seleccion.conexiones.size > 0;
      f.haySeleccion = d, f.puedeDeshacer = !!((_ = t.value) != null && _.puedeDeshacer), f.puedeRehacer = !!((h = t.value) != null && h.puedeRehacer), f.puedeEditarNodo = d && z.value !== null;
    });
    function K() {
      const d = t.value.$el;
      return { ancho: d.clientWidth, alto: d.clientHeight };
    }
    function T() {
      const { ancho: d, alto: _ } = K();
      return { x: d / 2, y: _ / 2 };
    }
    function V() {
      t.value.ajustarVista();
      const d = t.value.vista.k;
      d > 1 && t.value.zoomAlPunto(T(), 1 / d);
    }
    function g() {
      const { x: d, y: _, k: h } = t.value.vista, N = T(), U = (Z) => Math.round(Z / 20) * 20, Y = U((N.x - d) / h - 100);
      let se = U((N.y - _) / h - 40);
      const Ee = w.listarNodos();
      for (; Ee.some((Z) => Math.abs(Z.x - Y) < 200 && Math.abs(Z.y - se) < 80); ) se += 100;
      return { x: Y, y: se };
    }
    function v(d) {
      const _ = `nodo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, { x: h, y: N } = g();
      t.value.ejecutar((U) => {
        U.agregarNodo({
          id: _,
          tipo: d.tipo,
          x: h,
          y: N,
          entradas: structuredClone(d.entradas),
          salidas: structuredClone(d.salidas),
          datos: d.datosIniciales()
        });
      }, "agregar");
    }
    function u(d, _, h, N = { size: "md" }) {
      const U = { code: null }, Y = () => n(U.code);
      U.code = e(d, _, { ...h, cerrar: Y }, N).code;
    }
    function E() {
      u(jo, "Agregar nodo", { elegir: v, tipos: G(m) }, { size: "sm" });
    }
    function R(d = "") {
      u(
        { body: po, footer: fo },
        "Configuración del flujo",
        {
          _modalState: q({}),
          valores: { ...s },
          aviso: d,
          aplicar: (_) => {
            Object.assign(s, _), i.value = "";
          }
        }
      );
    }
    const W = {};
    async function re(d) {
      var _, h;
      return W[d] || (W[d] = await ((h = (_ = o.parametros).listarModelos) == null ? void 0 : h.call(_, d)) ?? []), W[d];
    }
    function ne() {
      var _;
      const d = z.value;
      d && u(
        { body: To, footer: Ro },
        `Datos del nodo: ${((_ = le(d.tipo, m)) == null ? void 0 : _.titulo) ?? d.tipo}`,
        {
          _modalState: q({}),
          definicion: G(le(d.tipo, m) ?? {}),
          nodo: JSON.parse(JSON.stringify(d)),
          proveedor: so[d.tipo] ?? null,
          listarModelos: re,
          aplicar: (h) => t.value.ejecutar((N) => N.actualizarDatos(d.id, h), "datos")
        }
      );
    }
    function b() {
      t.value.borrarSeleccion(), t.value.limpiarSeleccion();
    }
    async function y() {
      if (!f.sinGrafo) {
        if (i.value = "", !s.nombre.trim()) {
          R("El nombre es obligatorio para guardar el flujo.");
          return;
        }
        f.guardando = !0;
        try {
          await o.parametros.guardarFlujo({
            nombre: s.nombre.trim(),
            descripcion: s.descripcion,
            activo: s.activo,
            grafo: w.serializar()
          });
        } catch (d) {
          i.value = d.message;
        } finally {
          f.guardando = !1;
        }
      }
    }
    f.acciones = G({
      guardar: y,
      configurar: () => R(),
      agregar: E,
      deshacer: () => t.value.deshacer(),
      rehacer: () => t.value.rehacer(),
      quitarSeleccion: () => t.value.limpiarSeleccion(),
      editarNodo: ne,
      eliminar: b,
      acercar: () => t.value.zoomAlPunto(T(), 1.2),
      alejar: () => t.value.zoomAlPunto(T(), 1 / 1.2),
      ajustar: V
    });
    let C = null;
    return ce(async () => {
      await Me(), C = setTimeout(() => {
        t.value && w.listarNodos().length > 0 && V();
      }, 200);
    }), ae(() => {
      clearTimeout(C), f.acciones = void 0;
    }), (d, _) => (c(), p("div", Io, [
      i.value ? (c(), p("div", Fo, j(i.value), 1)) : S("", !0),
      l("div", Uo, [
        oe(k(Ne), {
          ref_key: "lienzo",
          ref: t,
          grafo: k(w),
          historial: k(I),
          etiquetas: { lienzo: "Editor de flujo" },
          class: "w-100 h-100",
          onSeleccion: F,
          onCambio: _[2] || (_[2] = (h) => i.value = k(f).sinGrafo ? i.value : "")
        }, {
          nodo: we(({ nodo: h }) => [
            h.tipo === "disparo" ? (c(), p("div", Lo, [
              l("button", {
                type: "button",
                class: "btn btn-sm btn-success w-100",
                disabled: !$.value,
                title: $.value ? "Ejecuta desde este nodo (versión guardada)" : "Guardá el flujo y activalo para disparar",
                onPointerdown: _[0] || (_[0] = ee(() => {
                }, ["stop"])),
                onMousedown: _[1] || (_[1] = ee(() => {
                }, ["stop"])),
                onClick: ee((N) => X(h.id), ["stop"])
              }, " ▶ Disparar ", 40, Bo)
            ])) : S("", !0)
          ]),
          _: 1
        }, 8, ["grafo", "historial"]),
        B.value ? (c(), p("div", Go, "Tocá “Agregar” para sumar el primer nodo.")) : S("", !0)
      ])
    ]));
  }
}, Jo = {
  viewBox: "0 0 24 24",
  width: "18",
  height: "18",
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "2",
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
  "aria-hidden": "true",
  focusable: "false"
}, Xo = ["d"], Ko = {
  __name: "IconoFlujo",
  props: {
    nombre: { type: String, required: !0 }
  },
  setup(a) {
    const o = {
      configurar: "M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0M16 4v4M8 10v4M18 16v4",
      agregar: "M12 5v14M5 12h14",
      deshacer: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
      rehacer: "m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
      quitarSeleccion: "M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M9 9l6 6M15 9l-6 6",
      editarNodo: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
      eliminar: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
      alejar: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20 20l-4-4M8 11h6",
      acercar: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20 20l-4-4M8 11h6M11 8v6",
      ajustar: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"
    };
    return (e, n) => (c(), p("svg", Jo, [
      l("path", {
        d: o[a.nombre]
      }, null, 8, Xo)
    ]));
  }
}, Wo = { class: "flujo-barra" }, Yo = {
  class: "flujo-barra__grupo",
  role: "toolbar",
  "aria-label": "Herramientas del editor"
}, Zo = ["disabled", "title", "aria-label", "data-accion", "data-help", "onClick"], Qo = {
  key: 0,
  class: "flujo-barra__etiqueta"
}, ea = { class: "flujo-barra__grupo flujo-barra__fin" }, oa = ["disabled"], aa = {
  __name: "FlujoEditorFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a, e = M(() => o.parametros._modalState), n = M(() => [
      { accion: "configurar", texto: "Configuración del flujo", etiqueta: "Configuración", clase: "btn-info" },
      { accion: "agregar", texto: "Agregar nodo", etiqueta: "Agregar", clase: "btn-success" },
      { accion: "deshacer", texto: "Deshacer", clase: "btn-outline-secondary", deshabilitado: !e.value.puedeDeshacer },
      { accion: "rehacer", texto: "Rehacer", clase: "btn-outline-secondary", deshabilitado: !e.value.puedeRehacer },
      { accion: "quitarSeleccion", texto: "Cancelar selección", clase: "btn-secondary", deshabilitado: !e.value.haySeleccion },
      { accion: "editarNodo", texto: "Editar datos del nodo", clase: "btn-warning", deshabilitado: !e.value.puedeEditarNodo },
      { accion: "eliminar", texto: "Eliminar selección", clase: "btn-danger", deshabilitado: !e.value.haySeleccion },
      { accion: "alejar", texto: "Alejar", clase: "btn-outline-secondary", soloEscritorio: !0 },
      { accion: "acercar", texto: "Acercar", clase: "btn-outline-secondary", soloEscritorio: !0 },
      { accion: "ajustar", texto: "Ajustar vista", clase: "btn-outline-secondary" }
    ]);
    function r(m) {
      var f;
      (f = e.value.acciones) == null || f[m]();
    }
    return (m, f) => (c(), p("div", Wo, [
      l("div", Yo, [
        (c(!0), p(O, null, L(n.value, (s) => (c(), p("button", {
          key: s.accion,
          type: "button",
          class: J(["btn btn-sm flujo-barra__boton", s.clase, { "flujo-barra__zoom": s.soloEscritorio }]),
          disabled: !e.value.acciones || s.deshabilitado,
          title: s.texto,
          "aria-label": s.texto,
          "data-accion": s.accion,
          "data-help": `flujos-editor-${s.accion}`,
          onClick: (i) => r(s.accion)
        }, [
          oe(Ko, {
            nombre: s.accion
          }, null, 8, ["nombre"]),
          s.etiqueta ? (c(), p("span", Qo, j(s.etiqueta), 1)) : S("", !0)
        ], 10, Zo))), 128))
      ]),
      l("div", ea, [
        l("button", {
          type: "button",
          class: "btn btn-sm btn-secondary flujo-barra__boton",
          "data-help": "flujos-editor-cancelar",
          onClick: f[0] || (f[0] = (s) => a.parametros.cerrar())
        }, " Cancelar "),
        l("button", {
          type: "button",
          class: "btn btn-sm btn-success flujo-barra__boton",
          "data-help": "flujos-editor-guardar",
          disabled: e.value.guardando || e.value.sinGrafo,
          onClick: f[1] || (f[1] = (s) => r("guardar"))
        }, j(e.value.guardando ? "Guardando..." : "Guardar"), 9, oa)
      ])
    ]));
  }
}, ta = /* @__PURE__ */ ye(aa, [["__scopeId", "data-v-ae6e1bd7"]]);
function ra(a) {
  return a("flujos.crear");
}
function na(a) {
  return a("flujos.editar");
}
function sa(a) {
  return a("flujos.eliminar");
}
function ia(a) {
  return a("flujos.activar");
}
function xe(a, o) {
  return !!a && a.activo === !0 && o("flujos.ejecutar");
}
function la(a, o) {
  return xe(a, o);
}
function ca(a) {
  return a("flujos.historial");
}
function ua(a) {
  return a("flujos.ejecutar");
}
const da = { class: "flujos-admin" }, pa = { class: "nav nav-tabs mb-2" }, ma = { class: "nav-item" }, fa = {
  key: 0,
  class: "nav-item"
}, va = {
  key: 0,
  class: "mb-3"
}, ba = {
  key: 1,
  class: "alert alert-danger py-2 small",
  role: "alert"
}, xa = {
  __name: "FlujosAdmin",
  props: {
    api: { type: Object, required: !0 },
    socket: { type: Object, default: null },
    tienePermiso: { type: Function, required: !0 },
    // Tipos de nodo del proyecto: { tipo, titulo, descripcion, entradas, salidas, datosIniciales(), campos }.
    tiposNodo: { type: Array, default: () => [] }
  },
  setup(a) {
    const o = a, { mostrar_modal: e, ocultar_modal: n, mostrar_confirm: r, mostrar_alerta: m } = ue(), f = Pe(o.api), s = Ie({ cliente: f, socket: o.socket }), i = D("flujos"), t = D(""), x = D(null), $ = D(null), X = M(() => ca(o.tienePermiso)), w = M(() => o.tienePermiso("flujos.ver")), I = M(() => ua(o.tienePermiso)), B = { ver: !1, crear: !1, editar: !1, eliminar: !1 }, z = [
      { field: "id", headerName: "N°", type: "number", sortable: !1 },
      { field: "nombre", headerName: "Nombre", sortable: !1 },
      { field: "descripcion", headerName: "Descripción", sortable: !1 },
      { field: "cantidad_nodos", headerName: "Nodos", type: "number", sortable: !1 },
      { field: "activo", headerName: "Activo", type: "boolean", sortable: !1 }
    ], F = {
      list: async (b) => {
        const y = await f.listar({ page: b.page, pageSize: b.pageSize, search: b.search });
        return {
          status: !0,
          data: { rows: y.data, totalRecords: y.total, fields_def: z }
        };
      }
    }, K = M(() => {
      var b, y;
      return {
        lazy: !0,
        infiniteScroll: !1,
        selectionMode: "single",
        elementName: { singular: "Flujo", gender: "M" },
        valueFormatters: {
          nombre: (C) => H(C.nombre),
          descripcion: (C) => H(C.descripcion ?? ""),
          activo: (C) => C.activo ? "Sí" : "No"
        },
        buttons: {
          toolbar: [
            { key: "nuevo", icon: "plus", severity: "success", label: "Nuevo", isDisabled: () => !ra(o.tienePermiso), onClick: u },
            { key: "editar", icon: "pencil", severity: "warning", label: "Editar", isDisabled: () => !$.value || !na(o.tienePermiso), onClick: E },
            {
              key: "activar",
              icon: "refresh",
              severity: (b = $.value) != null && b.activo ? "danger" : "success",
              label: (y = $.value) != null && y.activo ? "Desactivar" : "Activar",
              isDisabled: () => !$.value || !ia(o.tienePermiso),
              onClick: R
            },
            { key: "ejecutar", icon: "plus", severity: "success", label: "Ejecutar", isDisabled: () => !xe($.value, o.tienePermiso), onClick: W },
            { key: "eliminar", icon: "trash", severity: "danger", label: "Eliminar", isDisabled: () => !$.value || !sa(o.tienePermiso), onClick: re }
          ],
          rowActions: []
        }
      };
    });
    function T(b) {
      $.value = Array.isArray(b) ? b[0] ?? null : b;
    }
    function V() {
      var b;
      (b = x.value) == null || b.refresh();
    }
    function g(b) {
      m(b.message, { tipo: "error", texto_plano: !0 });
    }
    function v(b, y) {
      const C = { code: null }, d = q({
        _modalState: q({}),
        flujo: y,
        tiposNodo: G([...o.tiposNodo]),
        guardarFlujo: async (h) => {
          y ? await f.editar(y.id, h) : await f.crear(h), n(C.code), V();
        },
        cerrar: () => n(C.code),
        // Disparo desde un nodo: usa la versión guardada del flujo (el editor lo indica).
        puedeDisparar: la(y, o.tienePermiso),
        dispararNodo: async (h) => {
          try {
            await f.dispararNodo(y.id, h), m('Ejecución iniciada. La seguís en "En ejecución" o en el historial.', { tipo: "info", texto_plano: !0 });
          } catch (N) {
            g(N);
          }
        },
        listarModelos: (h) => f.modelosAgente(h).then((N) => N.data)
      }), { code: _ } = e({ body: Ho, footer: ta }, b, d, {
        size: "full",
        cssClass: "gb-flujo-modal",
        draggable: !1,
        resizable: !1
      });
      C.code = _;
    }
    function u() {
      v("Nuevo flujo", null);
    }
    async function E() {
      if ($.value)
        try {
          const b = await f.ver($.value.id);
          v(`Editar flujo: ${$.value.nombre}`, b.data);
        } catch (b) {
          g(b);
        }
    }
    async function R() {
      const b = $.value;
      if (b)
        try {
          await f.activar(b.id, !b.activo), V();
        } catch (y) {
          g(y);
        }
    }
    function W() {
      const b = $.value;
      b && r({
        title: "Ejecutar flujo",
        text: `¿Ejecutar el flujo "${b.nombre}" ahora?`,
        texto_plano: !0,
        severity_confirmar: "success",
        confirmar_accion: async () => {
          try {
            await f.ejecutar(b.id);
          } catch (y) {
            g(y);
          }
        }
      });
    }
    function re() {
      const b = $.value;
      b && r({
        title: "Eliminar flujo",
        text: `¿Eliminar el flujo "${b.nombre}"? El historial de ejecuciones se conserva.`,
        texto_plano: !0,
        severity_confirmar: "danger",
        confirmar_accion: async () => {
          try {
            await f.eliminar(b.id), $.value = null, V();
          } catch (y) {
            g(y);
          }
        }
      });
    }
    async function ne(b) {
      try {
        await f.cancelar(b);
      } catch (y) {
        t.value = y.message;
      }
    }
    return ce(() => {
      w.value && (s.escuchar(), s.cargar());
    }), ae(() => {
      s.dejar();
    }), (b, y) => (c(), p("div", da, [
      l("ul", pa, [
        l("li", ma, [
          l("button", {
            type: "button",
            class: J(["nav-link", { active: i.value === "flujos" }]),
            onClick: y[0] || (y[0] = (C) => i.value = "flujos")
          }, " Flujos ", 2)
        ]),
        X.value ? (c(), p("li", fa, [
          l("button", {
            type: "button",
            class: J(["nav-link", { active: i.value === "historial" }]),
            onClick: y[1] || (y[1] = (C) => i.value = "historial")
          }, " Historial ", 2)
        ])) : S("", !0)
      ]),
      i.value === "flujos" ? (c(), p(O, { key: 0 }, [
        w.value && k(s).ejecuciones.value.length > 0 ? (c(), p("div", va, [
          y[2] || (y[2] = l("h6", { class: "mb-2" }, "En ejecución", -1)),
          (c(!0), p(O, null, L(k(s).ejecuciones.value, (C) => (c(), ie(he, {
            key: C.ejecucion_id,
            ejecucion: C,
            "puede-cancelar": I.value,
            onCancelar: ne
          }, null, 8, ["ejecucion", "puede-cancelar"]))), 128))
        ])) : S("", !0),
        t.value ? (c(), p("div", ba, j(t.value), 1)) : S("", !0),
        oe(k(ge), {
          id: "flujos",
          ref_key: "tabla",
          ref: x,
          api: F,
          config: K.value,
          permisos: B,
          onRowSelected: T,
          onRowDoubleClick: E
        }, null, 8, ["config"])
      ], 64)) : (c(), ie(ro, {
        key: 1,
        cliente: k(f)
      }, null, 8, ["cliente"]))
    ]));
  }
};
export {
  Oe as EVENTOS_PROGRESO,
  he as EjecucionProgreso,
  Ho as FlujoEditor,
  ta as FlujoEditorFooter,
  xa as FlujosAdmin,
  ro as HistorialEjecuciones,
  so as PROVEEDOR_AGENTE,
  te as TIPOS_NODO,
  Ve as aplicarEvento,
  Re as calcularProgreso,
  Pe as crearClienteFlujos,
  Ie as crearProgreso,
  Te as mezclarEnCurso,
  _e as normalizarEnCurso,
  ia as puedeActivar,
  ua as puedeCancelar,
  ra as puedeCrear,
  la as puedeDispararNodo,
  na as puedeEditar,
  xe as puedeEjecutar,
  sa as puedeEliminar,
  ca as puedeVerHistorial
};
//# sourceMappingURL=vue-greenborn-flujos.js.map
