import { ref as D, computed as C, openBlock as c, createElementBlock as p, createElementVNode as l, toDisplayString as j, normalizeClass as H, createCommentVNode as S, normalizeStyle as Ee, Fragment as O, renderList as L, unref as k, createVNode as ee, createBlock as se, reactive as q, onBeforeUnmount as oe, withModifiers as Q, createTextVNode as ve, withDirectives as A, vModelText as P, vModelCheckbox as $e, onMounted as le, vModelSelect as ue, vModelDynamic as ke, markRaw as G, watchEffect as Se, nextTick as Ce, withCtx as Me } from "vue";
import { TableEditor as be } from "@greenborn/vue-table-editor";
import { useModal as ce } from "@greenborn/vue-greenborn-modal-manager";
import { GrafoLienzo as we } from "@greenborn/vue-greenborn-node-editor/vue";
import { crearGrafo as Ne, crearHistorial as Ae } from "@greenborn/vue-greenborn-node-editor";
const De = [
  "flujos:ejecucion:inicio",
  "flujos:ejecucion:paso",
  "flujos:ejecucion:salida",
  "flujos:ejecucion:fin"
];
async function Oe(a, o, e, n = {}) {
  const r = await a.request(o, e, n);
  if (r && r.status === !1) {
    const m = Array.isArray(r.errors) ? r.errors : [], f = r.message ?? "La operación no se pudo completar", s = new Error(m.length > 0 ? `${f}: ${m.join("; ")}` : f);
    throw s.errores = m, s;
  }
  return r;
}
function qe(a) {
  if (!a || typeof a.request != "function")
    throw new Error("api.request(metodo, ruta, { params, body }) es requerido");
  const o = (e, n, r) => Oe(a, e, n, r);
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
const Pe = ["ok", "error", "omitido", "cancelado"];
function de(a, o, e) {
  return a.some((r) => r.orden === o) ? a.map((r) => r.orden === o ? { ...r, ...e } : r) : [...a, { orden: o, nodo_id: e.nodo_id ?? null, estado: "pendiente", salida: "", ...e }].sort((r, m) => r.orden - m.orden);
}
function pe(a, o, e) {
  return a.map((n) => n.ejecucion_id === o ? e(n) : n);
}
function ge(a) {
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
function ze(a, o) {
  const e = o.map(ge), n = new Set(e.map((r) => r.ejecucion_id));
  return [...e, ...a.filter((r) => !n.has(r.ejecucion_id))];
}
function Te(a, o, e) {
  switch (o) {
    case "flujos:ejecucion:inicio":
      return a.some((n) => n.ejecucion_id === e.ejecucion_id) ? a : [...a, ge({ ...e, paso_actual: null, pasos: [] })];
    case "flujos:ejecucion:paso":
      return pe(a, e.ejecucion_id, (n) => ({
        ...n,
        paso_actual: e.estado === "en_curso" ? e.orden : n.paso_actual,
        pasos: de(n.pasos, e.orden, { nodo_id: e.nodo_id, estado: e.estado })
      }));
    case "flujos:ejecucion:salida":
      return pe(a, e.ejecucion_id, (n) => {
        const r = n.pasos.find((f) => f.orden === e.orden), m = r ? r.salida : "";
        return {
          ...n,
          pasos: de(n.pasos, e.orden, { nodo_id: e.nodo_id, salida: m + e.fragmento })
        };
      });
    case "flujos:ejecucion:fin":
      return a.filter((n) => n.ejecucion_id !== e.ejecucion_id);
    default:
      return a;
  }
}
function Ve(a) {
  const o = a.total_pasos ?? 0, e = (a.pasos ?? []).filter((r) => Pe.includes(r.estado)).length, n = o > 0 ? Math.round(e / o * 100) : 0;
  return { terminados: e, total: o, porcentaje: n };
}
function Re({ cliente: a, socket: o }) {
  const e = D([]), n = D(""), r = /* @__PURE__ */ new Map();
  async function m() {
    try {
      const i = await a.enCurso();
      e.value = ze(e.value, i.data ?? []), n.value = "";
    } catch (i) {
      n.value = i.message;
    }
  }
  function f() {
    if (!(!o || r.size > 0))
      for (const i of De) {
        const t = (x) => {
          e.value = Te(e.value, i, x);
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
const _e = {
  en_curso: "En curso",
  completado: "Completado",
  error: "Error",
  cancelado: "Cancelado"
}, Ie = {
  pendiente: "Pendiente",
  en_curso: "En curso",
  ok: "OK",
  error: "Error",
  omitido: "Omitido",
  cancelado: "Cancelado"
}, Fe = {
  en_curso: "text-bg-primary",
  completado: "text-bg-success",
  error: "text-bg-danger",
  cancelado: "text-bg-secondary"
}, Ue = {
  pendiente: "text-bg-light",
  en_curso: "text-bg-primary",
  ok: "text-bg-success",
  error: "text-bg-danger",
  omitido: "text-bg-light",
  cancelado: "text-bg-secondary"
}, je = (a, o) => {
  const e = a.__vccOpts || a;
  for (const [n, r] of o)
    e[n] = r;
  return e;
}, Le = { class: "ejecucion-progreso border rounded p-2 mb-2 bg-body" }, Be = { class: "d-flex justify-content-between align-items-center gap-2 mb-1" }, Ge = { class: "text-truncate" }, He = { class: "d-flex align-items-center gap-2" }, Je = ["aria-valuenow"], Xe = { class: "list-unstyled mb-0 small" }, Ke = { class: "d-flex align-items-center gap-2" }, We = { class: "text-truncate" }, Ye = {
  key: 0,
  class: "text-secondary"
}, Ze = {
  key: 0,
  class: "salida-paso bg-body-tertiary rounded p-2 mt-1 mb-0"
}, Qe = {
  key: 0,
  class: "text-danger small mt-1"
}, eo = {
  __name: "EjecucionProgreso",
  props: {
    ejecucion: { type: Object, required: !0 },
    mostrarSalida: { type: Boolean, default: !0 },
    puedeCancelar: { type: Boolean, default: !1 }
  },
  emits: ["cancelar"],
  setup(a) {
    const o = a, e = C(() => Ve(o.ejecucion)), n = C(() => [...o.ejecucion.pasos ?? []].sort((i, t) => i.orden - t.orden)), r = C(() => _e[o.ejecucion.estado] ?? o.ejecucion.estado), m = C(() => Fe[o.ejecucion.estado] ?? "text-bg-light");
    function f(i) {
      return Ie[i] ?? i;
    }
    function s(i) {
      return Ue[i] ?? "text-bg-light";
    }
    return (i, t) => (c(), p("div", Le, [
      l("div", Be, [
        l("strong", Ge, j(a.ejecucion.flujo_nombre), 1),
        l("div", He, [
          l("span", {
            class: H(["badge", m.value])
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
          style: Ee({ width: `${e.value.porcentaje}%` })
        }, j(e.value.terminados) + "/" + j(e.value.total), 5)
      ], 8, Je),
      l("ol", Xe, [
        (c(!0), p(O, null, L(n.value, (x) => (c(), p("li", {
          key: x.orden,
          class: "mb-1"
        }, [
          l("div", Ke, [
            l("span", {
              class: H(["badge", s(x.estado)])
            }, j(f(x.estado)), 3),
            l("span", We, j(x.nodo_id), 1),
            x.codigo_salida !== null && x.codigo_salida !== void 0 ? (c(), p("span", Ye, " (código " + j(x.codigo_salida) + ") ", 1)) : S("", !0)
          ]),
          a.mostrarSalida && x.salida ? (c(), p("pre", Ze, j(x.salida), 1)) : S("", !0)
        ]))), 128))
      ]),
      a.ejecucion.error ? (c(), p("div", Qe, j(a.ejecucion.error), 1)) : S("", !0)
    ]));
  }
}, ye = /* @__PURE__ */ je(eo, [["__scopeId", "data-v-adaa9394"]]), oo = { class: "small text-secondary mb-2" }, ao = {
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
      l("p", oo, " Iniciada: " + j(n(k(e).iniciado_en)) + " · Terminada: " + j(n(k(e).terminado_en)) + " · Disparo: " + j(k(e).disparo), 1),
      ee(ye, { ejecucion: k(e) }, null, 8, ["ejecucion"])
    ]));
  }
}, to = {
  __name: "HistorialEjecuciones",
  props: {
    cliente: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a, { mostrar_modal: e } = ce(), n = [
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
      // Devuelven texto: TableEditor lo muestra escapado (prop escapar-html).
      valueFormatters: {
        estado: (s) => _e[s.estado] ?? s.estado,
        iniciado_en: (s) => s.iniciado_en ? new Date(s.iniciado_en).toLocaleString("es-AR") : "-",
        terminado_en: (s) => s.terminado_en ? new Date(s.terminado_en).toLocaleString("es-AR") : "-"
      }
    };
    async function f(s) {
      const i = await o.cliente.ejecucion(s.id);
      e(ao, `Ejecución ${s.id}`, { ejecucion: i.data }, { size: "lg" });
    }
    return (s, i) => (c(), se(k(be), {
      id: "flujos-historial",
      "escapar-html": "",
      api: r,
      config: m,
      permisos: { ver: !0, crear: !1, editar: !1, eliminar: !1 },
      onRowDoubleClick: f
    }));
  }
}, ae = [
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
], me = [{ id: "entrada", nombre: "Entrada" }], fe = [{ id: "cuerpo", nombre: "Cuerpo" }, { id: "salida", nombre: "Salida" }], ro = [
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
ae.push(
  {
    tipo: "para",
    titulo: "Para (for)",
    descripcion: 'Repite la salida "Cuerpo" por cada elemento de una lista o una cantidad de veces.',
    entradas: me,
    salidas: fe,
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
    entradas: me,
    salidas: fe,
    datosIniciales: () => ({ titulo: "Mientras (while)", izquierda: "", operador: "no_vacio", derecha: "", maxIteraciones: 100, variable: "" }),
    campos: [
      { clave: "izquierda", etiqueta: "Valor a evaluar", tipo: "texto", ayuda: "Admite variables, ej. {{notas.length}}." },
      { clave: "operador", etiqueta: "Condición", tipo: "select", opciones: ro },
      { clave: "derecha", etiqueta: "Comparar con", tipo: "texto", visible: (a) => !["vacio", "no_vacio"].includes(a.operador) },
      { clave: "maxIteraciones", etiqueta: "Máximo de iteraciones (1 a 1000)", tipo: "numero" },
      { clave: "variable", etiqueta: "Variable con el número de iteración (opcional)", tipo: "texto" }
    ]
  }
);
const no = { "agente-claude": "claude", "agente-opencode": "opencode" };
function ie(a, o = ae) {
  return o.find((e) => e.tipo === a) ?? null;
}
const so = {
  key: 0,
  class: "alert alert-danger py-2 mb-0 small",
  role: "alert"
}, io = { "data-help": "flujos-config-nombre" }, lo = { "data-help": "flujos-config-descripcion" }, co = {
  class: "form-check form-switch",
  "data-help": "flujos-config-activo"
}, uo = {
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
    return r.aplicar = m, oe(() => {
      r.aplicar = void 0;
    }), (f, s) => (c(), p("form", {
      class: "d-flex flex-column gap-3 overflow-auto",
      onSubmit: Q(m, ["prevent"])
    }, [
      n.value ? (c(), p("div", so, j(n.value), 1)) : S("", !0),
      l("div", io, [
        s[3] || (s[3] = l("label", {
          class: "form-label mb-1",
          for: "flujo-nombre"
        }, [
          ve("Nombre "),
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
      l("div", lo, [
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
      l("div", co, [
        A(l("input", {
          id: "flujo-activo",
          "onUpdate:modelValue": s[2] || (s[2] = (i) => e.activo = i),
          type: "checkbox",
          class: "form-check-input"
        }, null, 512), [
          [$e, e.activo]
        ]),
        s[5] || (s[5] = l("label", {
          class: "form-check-label",
          for: "flujo-activo"
        }, "Activo", -1))
      ])
    ], 32));
  }
}, po = { class: "d-flex justify-content-end gap-2 p-2" }, mo = {
  __name: "FlujoConfigModalFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    return (o, e) => (c(), p("div", po, [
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
}, fo = {
  class: "list-group overflow-auto",
  "data-help": "flujos-agregar-opciones"
}, vo = ["data-tipo", "onClick"], bo = { class: "d-block" }, go = { class: "small text-secondary" }, _o = {
  __name: "AgregarNodoModal",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a;
    function e(n) {
      o.parametros.cerrar(), o.parametros.elegir(n);
    }
    return (n, r) => (c(), p("div", fo, [
      (c(!0), p(O, null, L(a.parametros.tipos ?? k(ae), (m) => (c(), p("button", {
        key: m.tipo,
        type: "button",
        class: "list-group-item list-group-item-action py-3",
        "data-tipo": m.tipo,
        onClick: (f) => e(m)
      }, [
        l("strong", bo, j(m.titulo), 1),
        l("span", go, j(m.descripcion), 1)
      ], 8, vo))), 128))
    ]));
  }
}, jo = {
  class: "d-flex flex-column gap-3 overflow-auto",
  "data-help": "flujos-nodo-datos"
}, yo = {
  key: 0,
  class: "alert alert-danger py-2 mb-0 small",
  role: "alert"
}, ho = ["for"], xo = ["id", "onUpdate:modelValue"], Eo = ["value"], $o = ["id", "onUpdate:modelValue"], ko = ["id", "onUpdate:modelValue"], So = ["id", "onUpdate:modelValue", "type"], Co = {
  key: 4,
  class: "form-text"
}, Mo = {
  key: 0,
  class: "text-secondary mb-0"
}, wo = { key: 3 }, No = {
  value: "",
  disabled: ""
}, Ao = ["value"], Do = {
  key: 0,
  class: "text-danger small mt-1"
}, Oo = {
  class: "form-label mb-1",
  for: "nodo-prompt"
}, qo = {
  key: 5,
  class: "text-secondary mb-0"
}, Po = { key: 6 }, Z = 65536, zo = {
  __name: "NodoDatosModal",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a, { nodo: e, proveedor: n } = o.parametros, r = o.parametros.definicion ?? ie(e.tipo), m = (r == null ? void 0 : r.campos) ?? null, f = !m && (e.tipo === "comando" || !!n), s = o.parametros._modalState, i = e.datos ?? {}, t = q({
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
    const J = C(() => (m ?? []).filter((g) => !g.visible || g.visible(t)));
    s.editable = e.tipo !== "disparo" && (m == null ? void 0 : m.length) !== 0;
    const M = D(""), I = C(() => new TextEncoder().encode(t.prompt).length), B = D([]), z = D(!1), F = D(""), X = C(() => {
      const g = [...B.value];
      return t.modelo && !g.some((v) => v.valor === t.modelo) && g.unshift({ valor: t.modelo, etiqueta: `${t.modelo} (no está en la lista)` }), g;
    });
    le(async () => {
      for (const g of m ?? [])
        if (g.tipo === "select")
          try {
            const v = typeof g.opciones == "function" ? await g.opciones() : g.opciones, u = t[g.clave];
            $[g.clave] = u === "" || v.some((E) => E.valor === u) ? v : [...v, { valor: u, etiqueta: `${u} (no está en la lista)` }];
          } catch (v) {
            M.value = v.message;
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
      return t.modelo ? t.prompt.trim() ? I.value > Z ? `El prompt supera los ${Z} bytes` : "" : "El agente necesita el texto del prompt" : "Elegí un modelo para el agente";
    }
    function V() {
      if (M.value = n ? T() : "", M.value) return;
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
    return s.aplicar = V, oe(() => {
      s.aplicar = void 0;
    }), (g, v) => (c(), p("div", jo, [
      M.value ? (c(), p("div", yo, j(M.value), 1)) : S("", !0),
      k(m) ? (c(), p(O, { key: 1 }, [
        (c(!0), p(O, null, L(J.value, (u) => (c(), p("div", {
          key: u.clave
        }, [
          l("label", {
            class: "form-label mb-1",
            for: `nodo-${u.clave}`
          }, j(u.etiqueta), 9, ho),
          u.tipo === "select" ? A((c(), p("select", {
            key: 0,
            id: `nodo-${u.clave}`,
            "onUpdate:modelValue": (E) => t[u.clave] = E,
            class: "form-select"
          }, [
            (c(!0), p(O, null, L($[u.clave] ?? [], (E) => (c(), p("option", {
              key: E.valor,
              value: E.valor
            }, j(E.etiqueta), 9, Eo))), 128))
          ], 8, xo)), [
            [ue, t[u.clave]]
          ]) : u.tipo === "area" ? A((c(), p("textarea", {
            key: 1,
            id: `nodo-${u.clave}`,
            "onUpdate:modelValue": (E) => t[u.clave] = E,
            class: "form-control",
            rows: "5"
          }, null, 8, $o)), [
            [P, t[u.clave]]
          ]) : u.tipo === "numero" ? A((c(), p("input", {
            key: 2,
            id: `nodo-${u.clave}`,
            "onUpdate:modelValue": (E) => t[u.clave] = E,
            type: "number",
            inputmode: "numeric",
            class: "form-control"
          }, null, 8, ko)), [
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
          }, null, 8, So)), [
            [ke, t[u.clave]]
          ]),
          u.ayuda ? (c(), p("div", Co, j(u.ayuda), 1)) : S("", !0)
        ]))), 128)),
        k(m).length === 0 ? (c(), p("p", Mo, "Este nodo no tiene datos para configurar.")) : S("", !0)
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
      ], 64)) : k(e).tipo === "espera" ? (c(), p("div", wo, [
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
            l("option", No, j(z.value ? "Cargando modelos…" : "Seleccioná un modelo"), 1),
            (c(!0), p(O, null, L(X.value, (u) => (c(), p("option", {
              key: u.valor,
              value: u.valor
            }, j(u.etiqueta), 9, Ao))), 128))
          ], 512), [
            [ue, t.modelo]
          ]),
          F.value ? (c(), p("div", Do, j(F.value), 1)) : S("", !0)
        ]),
        l("div", null, [
          l("label", Oo, [
            v[10] || (v[10] = ve(" Prompt ", -1)),
            l("span", {
              class: H({ "text-danger": I.value > Z })
            }, "(" + j(I.value) + " / " + j(Z) + " bytes)", 3)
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
      ], 64)) : (c(), p("p", qo, ' Este nodo inicia la ejecución desde su botón "Disparar". Se ejecuta el nodo y lo que sigue por sus conexiones, usando la versión guardada del flujo. ')),
      k(f) ? (c(), p("div", Po, [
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
}, To = { class: "d-flex justify-content-end gap-2 p-2" }, Vo = {
  __name: "NodoDatosModalFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    return (o, e) => (c(), p("div", To, [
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
}, Ro = { class: "flujo-editor d-flex flex-column gap-2" }, Io = {
  key: 0,
  class: "alert alert-danger py-2 mb-0 small",
  role: "alert"
}, Fo = {
  class: "flujo-lienzo position-relative border rounded overflow-hidden",
  "data-help": "flujos-editor-lienzo"
}, Uo = {
  key: 0,
  class: "d-flex h-100 align-items-center justify-content-center"
}, Lo = ["disabled", "title", "onClick"], Bo = {
  key: 0,
  class: "flujo-vacio text-secondary small"
}, Go = {
  __name: "FlujoEditor",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a, { mostrar_modal: e, ocultar_modal: n } = ce(), r = o.parametros.flujo ?? null, m = [...ae, ...o.parametros.tiposNodo ?? []], f = o.parametros._modalState ?? q({});
    f.guardando = !1;
    const s = q({
      nombre: r ? r.nombre : "",
      descripcion: r ? r.descripcion ?? "" : "",
      activo: r ? r.activo === !0 : !1
    }), i = D(""), t = D(null), x = q({ nodos: [], conexiones: [] }), $ = C(() => !!r && o.parametros.puedeDisparar === !0 && typeof o.parametros.dispararNodo == "function");
    function J(d) {
      var _, h;
      (h = (_ = o.parametros).dispararNodo) == null || h.call(_, d);
    }
    const M = G(Ne());
    if (r && r.grafo)
      try {
        M.cargar(JSON.parse(JSON.stringify(r.grafo)));
      } catch (d) {
        f.sinGrafo = !0, i.value = `El grafo guardado no se pudo cargar: ${d.message}`;
      }
    const I = G(Ae(M)), B = C(() => t.value ? t.value.nodos.length === 0 : !1), z = C(() => !t.value || x.nodos.length !== 1 ? null : t.value.nodos.find((d) => d.id === x.nodos[0]) ?? null);
    function F(d) {
      x.nodos = [...(d == null ? void 0 : d.nodos) ?? []], x.conexiones = [...(d == null ? void 0 : d.conexiones) ?? []];
    }
    Se(() => {
      var _, h;
      const d = !!t.value && t.value.seleccion.nodos.size + t.value.seleccion.conexiones.size > 0;
      f.haySeleccion = d, f.puedeDeshacer = !!((_ = t.value) != null && _.puedeDeshacer), f.puedeRehacer = !!((h = t.value) != null && h.puedeRehacer), f.puedeEditarNodo = d && z.value !== null;
    });
    function X() {
      const d = t.value.$el;
      return { ancho: d.clientWidth, alto: d.clientHeight };
    }
    function T() {
      const { ancho: d, alto: _ } = X();
      return { x: d / 2, y: _ / 2 };
    }
    function V() {
      t.value.ajustarVista();
      const d = t.value.vista.k;
      d > 1 && t.value.zoomAlPunto(T(), 1 / d);
    }
    function g() {
      const { x: d, y: _, k: h } = t.value.vista, N = T(), U = (Y) => Math.round(Y / 20) * 20, W = U((N.x - d) / h - 100);
      let ne = U((N.y - _) / h - 40);
      const xe = M.listarNodos();
      for (; xe.some((Y) => Math.abs(Y.x - W) < 200 && Math.abs(Y.y - ne) < 80); ) ne += 100;
      return { x: W, y: ne };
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
      const U = { code: null }, W = () => n(U.code);
      U.code = e(d, _, { ...h, cerrar: W }, N).code;
    }
    function E() {
      u(_o, "Agregar nodo", { elegir: v, tipos: G(m) }, { size: "sm" });
    }
    function R(d = "") {
      u(
        { body: uo, footer: mo },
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
    const K = {};
    async function te(d) {
      var _, h;
      return K[d] || (K[d] = await ((h = (_ = o.parametros).listarModelos) == null ? void 0 : h.call(_, d)) ?? []), K[d];
    }
    function re() {
      var _;
      const d = z.value;
      d && u(
        { body: zo, footer: Vo },
        `Datos del nodo: ${((_ = ie(d.tipo, m)) == null ? void 0 : _.titulo) ?? d.tipo}`,
        {
          _modalState: q({}),
          definicion: G(ie(d.tipo, m) ?? {}),
          nodo: JSON.parse(JSON.stringify(d)),
          proveedor: no[d.tipo] ?? null,
          listarModelos: te,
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
            grafo: M.serializar()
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
      editarNodo: re,
      eliminar: b,
      acercar: () => t.value.zoomAlPunto(T(), 1.2),
      alejar: () => t.value.zoomAlPunto(T(), 1 / 1.2),
      ajustar: V
    });
    let w = null;
    return le(async () => {
      await Ce(), w = setTimeout(() => {
        t.value && M.listarNodos().length > 0 && V();
      }, 200);
    }), oe(() => {
      clearTimeout(w), f.acciones = void 0;
    }), (d, _) => (c(), p("div", Ro, [
      i.value ? (c(), p("div", Io, j(i.value), 1)) : S("", !0),
      l("div", Fo, [
        ee(k(we), {
          ref_key: "lienzo",
          ref: t,
          grafo: k(M),
          historial: k(I),
          etiquetas: { lienzo: "Editor de flujo" },
          class: "w-100 h-100",
          onSeleccion: F,
          onCambio: _[2] || (_[2] = (h) => i.value = k(f).sinGrafo ? i.value : "")
        }, {
          nodo: Me(({ nodo: h }) => [
            h.tipo === "disparo" ? (c(), p("div", Uo, [
              l("button", {
                type: "button",
                class: "btn btn-sm btn-success w-100",
                disabled: !$.value,
                title: $.value ? "Ejecuta desde este nodo (versión guardada)" : "Guardá el flujo y activalo para disparar",
                onPointerdown: _[0] || (_[0] = Q(() => {
                }, ["stop"])),
                onMousedown: _[1] || (_[1] = Q(() => {
                }, ["stop"])),
                onClick: Q((N) => J(h.id), ["stop"])
              }, " ▶ Disparar ", 40, Lo)
            ])) : S("", !0)
          ]),
          _: 1
        }, 8, ["grafo", "historial"]),
        B.value ? (c(), p("div", Bo, "Tocá “Agregar” para sumar el primer nodo.")) : S("", !0)
      ])
    ]));
  }
}, Ho = {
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
}, Jo = ["d"], Xo = {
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
    return (e, n) => (c(), p("svg", Ho, [
      l("path", {
        d: o[a.nombre]
      }, null, 8, Jo)
    ]));
  }
}, Ko = { class: "flujo-barra" }, Wo = {
  class: "flujo-barra__grupo",
  role: "toolbar",
  "aria-label": "Herramientas del editor"
}, Yo = ["disabled", "title", "aria-label", "data-accion", "data-help", "onClick"], Zo = {
  key: 0,
  class: "flujo-barra__etiqueta"
}, Qo = { class: "flujo-barra__grupo flujo-barra__fin" }, ea = ["disabled"], oa = {
  __name: "FlujoEditorFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a, e = C(() => o.parametros._modalState), n = C(() => [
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
    return (m, f) => (c(), p("div", Ko, [
      l("div", Wo, [
        (c(!0), p(O, null, L(n.value, (s) => (c(), p("button", {
          key: s.accion,
          type: "button",
          class: H(["btn btn-sm flujo-barra__boton", s.clase, { "flujo-barra__zoom": s.soloEscritorio }]),
          disabled: !e.value.acciones || s.deshabilitado,
          title: s.texto,
          "aria-label": s.texto,
          "data-accion": s.accion,
          "data-help": `flujos-editor-${s.accion}`,
          onClick: (i) => r(s.accion)
        }, [
          ee(Xo, {
            nombre: s.accion
          }, null, 8, ["nombre"]),
          s.etiqueta ? (c(), p("span", Zo, j(s.etiqueta), 1)) : S("", !0)
        ], 10, Yo))), 128))
      ]),
      l("div", Qo, [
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
        }, j(e.value.guardando ? "Guardando..." : "Guardar"), 9, ea)
      ])
    ]));
  }
}, aa = /* @__PURE__ */ je(oa, [["__scopeId", "data-v-ae6e1bd7"]]);
function ta(a) {
  return a("flujos.crear");
}
function ra(a) {
  return a("flujos.editar");
}
function na(a) {
  return a("flujos.eliminar");
}
function sa(a) {
  return a("flujos.activar");
}
function he(a, o) {
  return !!a && a.activo === !0 && o("flujos.ejecutar");
}
function ia(a, o) {
  return he(a, o);
}
function la(a) {
  return a("flujos.historial");
}
function ca(a) {
  return a("flujos.ejecutar");
}
const ua = { class: "flujos-admin" }, da = { class: "nav nav-tabs mb-2" }, pa = { class: "nav-item" }, ma = {
  key: 0,
  class: "nav-item"
}, fa = {
  key: 0,
  class: "mb-3"
}, va = {
  key: 1,
  class: "alert alert-danger py-2 small",
  role: "alert"
}, ha = {
  __name: "FlujosAdmin",
  props: {
    api: { type: Object, required: !0 },
    socket: { type: Object, default: null },
    tienePermiso: { type: Function, required: !0 },
    // Tipos de nodo del proyecto: { tipo, titulo, descripcion, entradas, salidas, datosIniciales(), campos }.
    tiposNodo: { type: Array, default: () => [] }
  },
  setup(a) {
    const o = a, { mostrar_modal: e, ocultar_modal: n, mostrar_confirm: r, mostrar_alerta: m } = ce(), f = qe(o.api), s = Re({ cliente: f, socket: o.socket }), i = D("flujos"), t = D(""), x = D(null), $ = D(null), J = C(() => la(o.tienePermiso)), M = C(() => o.tienePermiso("flujos.ver")), I = C(() => ca(o.tienePermiso)), B = { ver: !1, crear: !1, editar: !1, eliminar: !1 }, z = [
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
    }, X = C(() => {
      var b, y;
      return {
        lazy: !0,
        infiniteScroll: !1,
        selectionMode: "single",
        elementName: { singular: "Flujo", gender: "M" },
        valueFormatters: {
          activo: (w) => w.activo ? "Sí" : "No"
        },
        buttons: {
          toolbar: [
            { key: "nuevo", icon: "plus", severity: "success", label: "Nuevo", isDisabled: () => !ta(o.tienePermiso), onClick: u },
            { key: "editar", icon: "pencil", severity: "warning", label: "Editar", isDisabled: () => !$.value || !ra(o.tienePermiso), onClick: E },
            {
              key: "activar",
              icon: "refresh",
              severity: (b = $.value) != null && b.activo ? "danger" : "success",
              label: (y = $.value) != null && y.activo ? "Desactivar" : "Activar",
              isDisabled: () => !$.value || !sa(o.tienePermiso),
              onClick: R
            },
            { key: "ejecutar", icon: "plus", severity: "success", label: "Ejecutar", isDisabled: () => !he($.value, o.tienePermiso), onClick: K },
            { key: "eliminar", icon: "trash", severity: "danger", label: "Eliminar", isDisabled: () => !$.value || !na(o.tienePermiso), onClick: te }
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
      const w = { code: null }, d = q({
        _modalState: q({}),
        flujo: y,
        tiposNodo: G([...o.tiposNodo]),
        guardarFlujo: async (h) => {
          y ? await f.editar(y.id, h) : await f.crear(h), n(w.code), V();
        },
        cerrar: () => n(w.code),
        // Disparo desde un nodo: usa la versión guardada del flujo (el editor lo indica).
        puedeDisparar: ia(y, o.tienePermiso),
        dispararNodo: async (h) => {
          try {
            await f.dispararNodo(y.id, h), m('Ejecución iniciada. La seguís en "En ejecución" o en el historial.', { tipo: "info", texto_plano: !0 });
          } catch (N) {
            g(N);
          }
        },
        listarModelos: (h) => f.modelosAgente(h).then((N) => N.data)
      }), { code: _ } = e({ body: Go, footer: aa }, b, d, {
        size: "full",
        cssClass: "gb-flujo-modal",
        draggable: !1,
        resizable: !1
      });
      w.code = _;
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
    function K() {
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
    function te() {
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
    async function re(b) {
      try {
        await f.cancelar(b);
      } catch (y) {
        t.value = y.message;
      }
    }
    return le(() => {
      M.value && (s.escuchar(), s.cargar());
    }), oe(() => {
      s.dejar();
    }), (b, y) => (c(), p("div", ua, [
      l("ul", da, [
        l("li", pa, [
          l("button", {
            type: "button",
            class: H(["nav-link", { active: i.value === "flujos" }]),
            onClick: y[0] || (y[0] = (w) => i.value = "flujos")
          }, " Flujos ", 2)
        ]),
        J.value ? (c(), p("li", ma, [
          l("button", {
            type: "button",
            class: H(["nav-link", { active: i.value === "historial" }]),
            onClick: y[1] || (y[1] = (w) => i.value = "historial")
          }, " Historial ", 2)
        ])) : S("", !0)
      ]),
      i.value === "flujos" ? (c(), p(O, { key: 0 }, [
        M.value && k(s).ejecuciones.value.length > 0 ? (c(), p("div", fa, [
          y[2] || (y[2] = l("h6", { class: "mb-2" }, "En ejecución", -1)),
          (c(!0), p(O, null, L(k(s).ejecuciones.value, (w) => (c(), se(ye, {
            key: w.ejecucion_id,
            ejecucion: w,
            "puede-cancelar": I.value,
            onCancelar: re
          }, null, 8, ["ejecucion", "puede-cancelar"]))), 128))
        ])) : S("", !0),
        t.value ? (c(), p("div", va, j(t.value), 1)) : S("", !0),
        ee(k(be), {
          id: "flujos",
          "escapar-html": "",
          ref_key: "tabla",
          ref: x,
          api: F,
          config: X.value,
          permisos: B,
          onRowSelected: T,
          onRowDoubleClick: E
        }, null, 8, ["config"])
      ], 64)) : (c(), se(to, {
        key: 1,
        cliente: k(f)
      }, null, 8, ["cliente"]))
    ]));
  }
};
export {
  De as EVENTOS_PROGRESO,
  ye as EjecucionProgreso,
  Go as FlujoEditor,
  aa as FlujoEditorFooter,
  ha as FlujosAdmin,
  to as HistorialEjecuciones,
  no as PROVEEDOR_AGENTE,
  ae as TIPOS_NODO,
  Te as aplicarEvento,
  Ve as calcularProgreso,
  qe as crearClienteFlujos,
  Re as crearProgreso,
  ze as mezclarEnCurso,
  ge as normalizarEnCurso,
  sa as puedeActivar,
  ca as puedeCancelar,
  ta as puedeCrear,
  ia as puedeDispararNodo,
  ra as puedeEditar,
  he as puedeEjecutar,
  na as puedeEliminar,
  la as puedeVerHistorial
};
//# sourceMappingURL=vue-greenborn-flujos.js.map
