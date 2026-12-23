import { ref as M, computed as S, openBlock as d, createElementBlock as p, createElementVNode as u, toDisplayString as g, normalizeClass as V, createCommentVNode as C, normalizeStyle as he, Fragment as D, renderList as U, unref as E, createVNode as Y, createBlock as ne, reactive as A, onBeforeUnmount as Z, withModifiers as W, createTextVNode as ue, withDirectives as O, vModelText as F, vModelCheckbox as ye, onMounted as se, vModelSelect as xe, markRaw as re, watchEffect as Ee, nextTick as $e, withCtx as ke } from "vue";
import { TableEditor as de } from "@greenborn/vue-table-editor";
import { useModal as ie } from "@greenborn/vue-greenborn-modal-manager";
import { GrafoLienzo as Se } from "@greenborn/vue-greenborn-node-editor/vue";
import { crearGrafo as Ce, crearHistorial as Me } from "@greenborn/vue-greenborn-node-editor";
const we = [
  "flujos:ejecucion:inicio",
  "flujos:ejecucion:paso",
  "flujos:ejecucion:salida",
  "flujos:ejecucion:fin"
];
async function Ne(a, o, e, n = {}) {
  const r = await a.request(o, e, n);
  if (r && r.status === !1) {
    const c = Array.isArray(r.errors) ? r.errors : [], l = r.message ?? "La operación no se pudo completar", t = new Error(c.length > 0 ? `${l}: ${c.join("; ")}` : l);
    throw t.errores = c, t;
  }
  return r;
}
function Ae(a) {
  if (!a || typeof a.request != "function")
    throw new Error("api.request(metodo, ruta, { params, body }) es requerido");
  const o = (e, n, r) => Ne(a, e, n, r);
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
const Oe = ["ok", "error", "omitido", "cancelado"];
function le(a, o, e) {
  return a.some((r) => r.orden === o) ? a.map((r) => r.orden === o ? { ...r, ...e } : r) : [...a, { orden: o, nodo_id: e.nodo_id ?? null, estado: "pendiente", salida: "", ...e }].sort((r, c) => r.orden - c.orden);
}
function ce(a, o, e) {
  return a.map((n) => n.ejecucion_id === o ? e(n) : n);
}
function pe(a) {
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
function De(a, o) {
  const e = o.map(pe), n = new Set(e.map((r) => r.ejecucion_id));
  return [...e, ...a.filter((r) => !n.has(r.ejecucion_id))];
}
function Pe(a, o, e) {
  switch (o) {
    case "flujos:ejecucion:inicio":
      return a.some((n) => n.ejecucion_id === e.ejecucion_id) ? a : [...a, pe({ ...e, paso_actual: null, pasos: [] })];
    case "flujos:ejecucion:paso":
      return ce(a, e.ejecucion_id, (n) => ({
        ...n,
        paso_actual: e.estado === "en_curso" ? e.orden : n.paso_actual,
        pasos: le(n.pasos, e.orden, { nodo_id: e.nodo_id, estado: e.estado })
      }));
    case "flujos:ejecucion:salida":
      return ce(a, e.ejecucion_id, (n) => {
        const r = n.pasos.find((l) => l.orden === e.orden), c = r ? r.salida : "";
        return {
          ...n,
          pasos: le(n.pasos, e.orden, { nodo_id: e.nodo_id, salida: c + e.fragmento })
        };
      });
    case "flujos:ejecucion:fin":
      return a.filter((n) => n.ejecucion_id !== e.ejecucion_id);
    default:
      return a;
  }
}
function ze(a) {
  const o = a.total_pasos ?? 0, e = (a.pasos ?? []).filter((r) => Oe.includes(r.estado)).length, n = o > 0 ? Math.round(e / o * 100) : 0;
  return { terminados: e, total: o, porcentaje: n };
}
function Te({ cliente: a, socket: o }) {
  const e = M([]), n = M(""), r = /* @__PURE__ */ new Map();
  async function c() {
    try {
      const s = await a.enCurso();
      e.value = De(e.value, s.data ?? []), n.value = "";
    } catch (s) {
      n.value = s.message;
    }
  }
  function l() {
    if (!(!o || r.size > 0))
      for (const s of we) {
        const h = (j) => {
          e.value = Pe(e.value, s, j);
        };
        r.set(s, h), o.on(s, h);
      }
  }
  function t() {
    if (o) {
      for (const [s, h] of r) o.off(s, h);
      r.clear();
    }
  }
  return { ejecuciones: e, error: n, cargar: c, escuchar: l, dejar: t };
}
const me = {
  en_curso: "En curso",
  completado: "Completado",
  error: "Error",
  cancelado: "Cancelado"
}, qe = {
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
}, Re = {
  pendiente: "text-bg-light",
  en_curso: "text-bg-primary",
  ok: "text-bg-success",
  error: "text-bg-danger",
  omitido: "text-bg-light",
  cancelado: "text-bg-secondary"
};
function R(a) {
  return String(a ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const fe = (a, o) => {
  const e = a.__vccOpts || a;
  for (const [n, r] of o)
    e[n] = r;
  return e;
}, Ve = { class: "ejecucion-progreso border rounded p-2 mb-2 bg-body" }, Ie = { class: "d-flex justify-content-between align-items-center gap-2 mb-1" }, Le = { class: "text-truncate" }, Be = { class: "d-flex align-items-center gap-2" }, Ge = ["aria-valuenow"], Ue = { class: "list-unstyled mb-0 small" }, He = { class: "d-flex align-items-center gap-2" }, Je = { class: "text-truncate" }, Xe = {
  key: 0,
  class: "text-secondary"
}, Ke = {
  key: 0,
  class: "salida-paso bg-body-tertiary rounded p-2 mt-1 mb-0"
}, We = {
  key: 0,
  class: "text-danger small mt-1"
}, Ye = {
  __name: "EjecucionProgreso",
  props: {
    ejecucion: { type: Object, required: !0 },
    mostrarSalida: { type: Boolean, default: !0 },
    puedeCancelar: { type: Boolean, default: !1 }
  },
  emits: ["cancelar"],
  setup(a) {
    const o = a, e = S(() => ze(o.ejecucion)), n = S(() => [...o.ejecucion.pasos ?? []].sort((s, h) => s.orden - h.orden)), r = S(() => me[o.ejecucion.estado] ?? o.ejecucion.estado), c = S(() => Fe[o.ejecucion.estado] ?? "text-bg-light");
    function l(s) {
      return qe[s] ?? s;
    }
    function t(s) {
      return Re[s] ?? "text-bg-light";
    }
    return (s, h) => (d(), p("div", Ve, [
      u("div", Ie, [
        u("strong", Le, g(a.ejecucion.flujo_nombre), 1),
        u("div", Be, [
          u("span", {
            class: V(["badge", c.value])
          }, g(r.value), 3),
          a.puedeCancelar && a.ejecucion.estado === "en_curso" ? (d(), p("button", {
            key: 0,
            type: "button",
            class: "btn btn-sm btn-danger",
            onClick: h[0] || (h[0] = (j) => s.$emit("cancelar", a.ejecucion.ejecucion_id))
          }, " Cancelar ")) : C("", !0)
        ])
      ]),
      u("div", {
        class: "progress mb-2",
        role: "progressbar",
        "aria-label": "Progreso de la ejecución",
        "aria-valuenow": e.value.porcentaje,
        "aria-valuemin": "0",
        "aria-valuemax": "100",
        style: { height: "14px" }
      }, [
        u("div", {
          class: "progress-bar",
          style: he({ width: `${e.value.porcentaje}%` })
        }, g(e.value.terminados) + "/" + g(e.value.total), 5)
      ], 8, Ge),
      u("ol", Ue, [
        (d(!0), p(D, null, U(n.value, (j) => (d(), p("li", {
          key: j.orden,
          class: "mb-1"
        }, [
          u("div", He, [
            u("span", {
              class: V(["badge", t(j.estado)])
            }, g(l(j.estado)), 3),
            u("span", Je, g(j.nodo_id), 1),
            j.codigo_salida !== null && j.codigo_salida !== void 0 ? (d(), p("span", Xe, " (código " + g(j.codigo_salida) + ") ", 1)) : C("", !0)
          ]),
          a.mostrarSalida && j.salida ? (d(), p("pre", Ke, g(j.salida), 1)) : C("", !0)
        ]))), 128))
      ]),
      a.ejecucion.error ? (d(), p("div", We, g(a.ejecucion.error), 1)) : C("", !0)
    ]));
  }
}, be = /* @__PURE__ */ fe(Ye, [["__scopeId", "data-v-adaa9394"]]), Ze = { class: "small text-secondary mb-2" }, Qe = {
  __name: "EjecucionDetalle",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const e = a.parametros.ejecucion;
    function n(r) {
      return r ? new Date(r).toLocaleString("es-AR") : "-";
    }
    return (r, c) => (d(), p("div", null, [
      u("p", Ze, " Iniciada: " + g(n(E(e).iniciado_en)) + " · Terminada: " + g(n(E(e).terminado_en)) + " · Disparo: " + g(E(e).disparo), 1),
      Y(be, { ejecucion: E(e) }, null, 8, ["ejecucion"])
    ]));
  }
}, eo = {
  __name: "HistorialEjecuciones",
  props: {
    cliente: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a, { mostrar_modal: e } = ie(), n = [
      { field: "id", headerName: "N°", type: "number", sortable: !1 },
      { field: "flujo_nombre", headerName: "Flujo", sortable: !1 },
      { field: "estado", headerName: "Estado", sortable: !1 },
      { field: "disparo", headerName: "Disparo", sortable: !1 },
      { field: "total_pasos", headerName: "Pasos", type: "number", sortable: !1 },
      { field: "iniciado_en", headerName: "Iniciado", sortable: !1 },
      { field: "terminado_en", headerName: "Terminado", sortable: !1 }
    ], r = {
      list: async (t) => {
        const s = await o.cliente.historialGlobal({
          page: t.page,
          pageSize: t.pageSize,
          search: t.search
        });
        return {
          status: !0,
          data: { rows: s.data, totalRecords: s.total, fields_def: n }
        };
      }
    }, c = {
      lazy: !0,
      infiniteScroll: !1,
      selectionMode: "single",
      elementName: { singular: "Ejecución", gender: "F" },
      buttons: { toolbar: [], rowActions: [] },
      valueFormatters: {
        flujo_nombre: (t) => R(t.flujo_nombre),
        estado: (t) => R(me[t.estado] ?? t.estado),
        iniciado_en: (t) => R(t.iniciado_en ? new Date(t.iniciado_en).toLocaleString("es-AR") : "-"),
        terminado_en: (t) => R(t.terminado_en ? new Date(t.terminado_en).toLocaleString("es-AR") : "-")
      }
    };
    async function l(t) {
      const s = await o.cliente.ejecucion(t.id);
      e(Qe, `Ejecución ${t.id}`, { ejecucion: s.data }, { size: "lg" });
    }
    return (t, s) => (d(), ne(E(de), {
      id: "flujos-historial",
      api: r,
      config: c,
      permisos: { ver: !0, crear: !1, editar: !1, eliminar: !1 },
      onRowDoubleClick: l
    }));
  }
}, ve = [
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
], oo = { "agente-claude": "claude", "agente-opencode": "opencode" };
function ge(a) {
  return ve.find((o) => o.tipo === a) ?? null;
}
const ao = {
  key: 0,
  class: "alert alert-danger py-2 mb-0 small",
  role: "alert"
}, to = { "data-help": "flujos-config-nombre" }, ro = { "data-help": "flujos-config-descripcion" }, no = {
  class: "form-check form-switch",
  "data-help": "flujos-config-activo"
}, so = {
  __name: "FlujoConfigModal",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a, e = A({ ...o.parametros.valores }), n = M(o.parametros.aviso ?? ""), r = o.parametros._modalState;
    function c() {
      if (!e.nombre.trim()) {
        n.value = "El nombre es obligatorio";
        return;
      }
      o.parametros.aplicar({ ...e }), o.parametros.cerrar();
    }
    return r.aplicar = c, Z(() => {
      r.aplicar = void 0;
    }), (l, t) => (d(), p("form", {
      class: "d-flex flex-column gap-3 overflow-auto",
      onSubmit: W(c, ["prevent"])
    }, [
      n.value ? (d(), p("div", ao, g(n.value), 1)) : C("", !0),
      u("div", to, [
        t[3] || (t[3] = u("label", {
          class: "form-label mb-1",
          for: "flujo-nombre"
        }, [
          ue("Nombre "),
          u("span", { class: "text-danger" }, "*")
        ], -1)),
        O(u("input", {
          id: "flujo-nombre",
          "onUpdate:modelValue": t[0] || (t[0] = (s) => e.nombre = s),
          type: "text",
          class: "form-control",
          maxlength: "150"
        }, null, 512), [
          [F, e.nombre]
        ])
      ]),
      u("div", ro, [
        t[4] || (t[4] = u("label", {
          class: "form-label mb-1",
          for: "flujo-descripcion"
        }, "Descripción", -1)),
        O(u("textarea", {
          id: "flujo-descripcion",
          "onUpdate:modelValue": t[1] || (t[1] = (s) => e.descripcion = s),
          class: "form-control",
          rows: "3",
          maxlength: "2000"
        }, null, 512), [
          [F, e.descripcion]
        ])
      ]),
      u("div", no, [
        O(u("input", {
          id: "flujo-activo",
          "onUpdate:modelValue": t[2] || (t[2] = (s) => e.activo = s),
          type: "checkbox",
          class: "form-check-input"
        }, null, 512), [
          [ye, e.activo]
        ]),
        t[5] || (t[5] = u("label", {
          class: "form-check-label",
          for: "flujo-activo"
        }, "Activo", -1))
      ])
    ], 32));
  }
}, io = { class: "d-flex justify-content-end gap-2 p-2" }, lo = {
  __name: "FlujoConfigModalFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    return (o, e) => (d(), p("div", io, [
      u("button", {
        type: "button",
        class: "btn btn-secondary",
        onClick: e[0] || (e[0] = (n) => a.parametros.cerrar())
      }, "Cancelar"),
      u("button", {
        type: "button",
        class: "btn btn-success",
        "data-help": "flujos-config-aceptar",
        onClick: e[1] || (e[1] = (n) => {
          var r, c;
          return (c = (r = a.parametros._modalState).aplicar) == null ? void 0 : c.call(r);
        })
      }, " Aceptar ")
    ]));
  }
}, co = {
  class: "list-group overflow-auto",
  "data-help": "flujos-agregar-opciones"
}, uo = ["data-tipo", "onClick"], po = { class: "d-block" }, mo = { class: "small text-secondary" }, fo = {
  __name: "AgregarNodoModal",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a;
    function e(n) {
      o.parametros.cerrar(), o.parametros.elegir(n);
    }
    return (n, r) => (d(), p("div", co, [
      (d(!0), p(D, null, U(E(ve), (c) => (d(), p("button", {
        key: c.tipo,
        type: "button",
        class: "list-group-item list-group-item-action py-3",
        "data-tipo": c.tipo,
        onClick: (l) => e(c)
      }, [
        u("strong", po, g(c.titulo), 1),
        u("span", mo, g(c.descripcion), 1)
      ], 8, uo))), 128))
    ]));
  }
}, bo = {
  class: "d-flex flex-column gap-3 overflow-auto",
  "data-help": "flujos-nodo-datos"
}, vo = {
  key: 0,
  class: "alert alert-danger py-2 mb-0 small",
  role: "alert"
}, go = { key: 2 }, _o = {
  value: "",
  disabled: ""
}, jo = ["value"], ho = {
  key: 0,
  class: "text-danger small mt-1"
}, yo = {
  class: "form-label mb-1",
  for: "nodo-prompt"
}, xo = {
  key: 4,
  class: "text-secondary mb-0"
}, K = 65536, Eo = {
  __name: "NodoDatosModal",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a, { nodo: e, proveedor: n } = o.parametros, r = o.parametros._modalState, c = e.datos ?? {}, l = A({
      ejecutable: c.ejecutable ?? "",
      argumentosTexto: Array.isArray(c.argumentos) ? c.argumentos.join(`
`) : "",
      segundos: typeof c.segundos == "number" ? c.segundos : 1,
      prompt: typeof c.prompt == "string" ? c.prompt : "",
      modelo: typeof c.modelo == "string" ? c.modelo : ""
    });
    r.editable = e.tipo !== "disparo";
    const t = M(""), s = S(() => new TextEncoder().encode(l.prompt).length), h = M([]), j = M(!1), y = M(""), N = S(() => {
      const k = [...h.value];
      return l.modelo && !k.some((v) => v.valor === l.modelo) && k.unshift({ valor: l.modelo, etiqueta: `${l.modelo} (no está en la lista)` }), k;
    });
    se(async () => {
      if (n) {
        j.value = !0;
        try {
          h.value = await o.parametros.listarModelos(n);
        } catch (k) {
          y.value = k.message;
        } finally {
          j.value = !1;
        }
      }
    });
    function z() {
      return l.modelo ? l.prompt.trim() ? s.value > K ? `El prompt supera los ${K} bytes` : "" : "El agente necesita el texto del prompt" : "Elegí un modelo para el agente";
    }
    function I() {
      if (t.value = n ? z() : "", t.value) return;
      const k = ge(e.tipo).titulo, v = e.tipo === "comando" ? { titulo: k, ejecutable: l.ejecutable.trim(), argumentos: l.argumentosTexto.split(`
`).filter((x) => x.length > 0) } : n ? { titulo: k, prompt: l.prompt, modelo: l.modelo } : { titulo: k, segundos: Number(l.segundos) };
      o.parametros.aplicar(v), o.parametros.cerrar();
    }
    return r.aplicar = I, Z(() => {
      r.aplicar = void 0;
    }), (k, v) => (d(), p("div", bo, [
      t.value ? (d(), p("div", vo, g(t.value), 1)) : C("", !0),
      E(e).tipo === "comando" ? (d(), p(D, { key: 1 }, [
        u("div", null, [
          v[5] || (v[5] = u("label", {
            class: "form-label mb-1",
            for: "nodo-ejecutable"
          }, "Ejecutable", -1)),
          O(u("input", {
            id: "nodo-ejecutable",
            "onUpdate:modelValue": v[0] || (v[0] = (x) => l.ejecutable = x),
            type: "text",
            class: "form-control",
            maxlength: "255",
            autocapitalize: "off",
            autocorrect: "off",
            spellcheck: "false"
          }, null, 512), [
            [F, l.ejecutable]
          ])
        ]),
        u("div", null, [
          v[6] || (v[6] = u("label", {
            class: "form-label mb-1",
            for: "nodo-argumentos"
          }, "Argumentos (uno por línea)", -1)),
          O(u("textarea", {
            id: "nodo-argumentos",
            "onUpdate:modelValue": v[1] || (v[1] = (x) => l.argumentosTexto = x),
            class: "form-control",
            rows: "5",
            autocapitalize: "off",
            autocorrect: "off",
            spellcheck: "false"
          }, null, 512), [
            [F, l.argumentosTexto]
          ])
        ])
      ], 64)) : E(e).tipo === "espera" ? (d(), p("div", go, [
        v[7] || (v[7] = u("label", {
          class: "form-label mb-1",
          for: "nodo-segundos"
        }, "Segundos (0 a 3600)", -1)),
        O(u("input", {
          id: "nodo-segundos",
          "onUpdate:modelValue": v[2] || (v[2] = (x) => l.segundos = x),
          type: "number",
          inputmode: "numeric",
          min: "0",
          max: "3600",
          class: "form-control"
        }, null, 512), [
          [
            F,
            l.segundos,
            void 0,
            { number: !0 }
          ]
        ])
      ])) : E(n) ? (d(), p(D, { key: 3 }, [
        u("div", null, [
          v[8] || (v[8] = u("label", {
            class: "form-label mb-1",
            for: "nodo-modelo"
          }, "Modelo", -1)),
          O(u("select", {
            id: "nodo-modelo",
            "onUpdate:modelValue": v[3] || (v[3] = (x) => l.modelo = x),
            class: "form-select"
          }, [
            u("option", _o, g(j.value ? "Cargando modelos…" : "Seleccioná un modelo"), 1),
            (d(!0), p(D, null, U(N.value, (x) => (d(), p("option", {
              key: x.valor,
              value: x.valor
            }, g(x.etiqueta), 9, jo))), 128))
          ], 512), [
            [xe, l.modelo]
          ]),
          y.value ? (d(), p("div", ho, g(y.value), 1)) : C("", !0)
        ]),
        u("div", null, [
          u("label", yo, [
            v[9] || (v[9] = ue(" Prompt ", -1)),
            u("span", {
              class: V({ "text-danger": s.value > K })
            }, "(" + g(s.value) + " / " + g(K) + " bytes)", 3)
          ]),
          O(u("textarea", {
            id: "nodo-prompt",
            "onUpdate:modelValue": v[4] || (v[4] = (x) => l.prompt = x),
            class: "form-control",
            rows: "8"
          }, null, 512), [
            [F, l.prompt]
          ])
        ])
      ], 64)) : (d(), p("p", xo, ' Este nodo inicia la ejecución desde su botón "Disparar". Se ejecuta el nodo y lo que sigue por sus conexiones, usando la versión guardada del flujo. '))
    ]));
  }
}, $o = { class: "d-flex justify-content-end gap-2 p-2" }, ko = {
  __name: "NodoDatosModalFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    return (o, e) => (d(), p("div", $o, [
      u("button", {
        type: "button",
        class: "btn btn-secondary",
        onClick: e[0] || (e[0] = (n) => a.parametros.cerrar())
      }, g(a.parametros._modalState.editable === !1 ? "Cerrar" : "Cancelar"), 1),
      a.parametros._modalState.editable !== !1 ? (d(), p("button", {
        key: 0,
        type: "button",
        class: "btn btn-success",
        "data-help": "flujos-nodo-aplicar",
        onClick: e[1] || (e[1] = (n) => {
          var r, c;
          return (c = (r = a.parametros._modalState).aplicar) == null ? void 0 : c.call(r);
        })
      }, " Aplicar ")) : C("", !0)
    ]));
  }
}, So = { class: "flujo-editor d-flex flex-column gap-2" }, Co = {
  key: 0,
  class: "alert alert-danger py-2 mb-0 small",
  role: "alert"
}, Mo = {
  class: "flujo-lienzo position-relative border rounded overflow-hidden",
  "data-help": "flujos-editor-lienzo"
}, wo = {
  key: 0,
  class: "d-flex h-100 align-items-center justify-content-center"
}, No = ["disabled", "title", "onClick"], Ao = {
  key: 0,
  class: "flujo-vacio text-secondary small"
}, Oo = {
  __name: "FlujoEditor",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a, { mostrar_modal: e, ocultar_modal: n } = ie(), r = o.parametros.flujo ?? null, c = o.parametros._modalState ?? A({});
    c.guardando = !1;
    const l = A({
      nombre: r ? r.nombre : "",
      descripcion: r ? r.descripcion ?? "" : "",
      activo: r ? r.activo === !0 : !1
    }), t = M(""), s = M(null), h = A({ nodos: [], conexiones: [] }), j = S(() => !!r && o.parametros.puedeDisparar === !0 && typeof o.parametros.dispararNodo == "function");
    function y(i) {
      var f, _;
      (_ = (f = o.parametros).dispararNodo) == null || _.call(f, i);
    }
    const N = re(Ce());
    if (r && r.grafo)
      try {
        N.cargar(JSON.parse(JSON.stringify(r.grafo)));
      } catch (i) {
        c.sinGrafo = !0, t.value = `El grafo guardado no se pudo cargar: ${i.message}`;
      }
    const z = re(Me(N)), I = S(() => s.value ? s.value.nodos.length === 0 : !1), k = S(() => !s.value || h.nodos.length !== 1 ? null : s.value.nodos.find((i) => i.id === h.nodos[0]) ?? null);
    function v(i) {
      h.nodos = [...(i == null ? void 0 : i.nodos) ?? []], h.conexiones = [...(i == null ? void 0 : i.conexiones) ?? []];
    }
    Ee(() => {
      var f, _;
      const i = !!s.value && s.value.seleccion.nodos.size + s.value.seleccion.conexiones.size > 0;
      c.haySeleccion = i, c.puedeDeshacer = !!((f = s.value) != null && f.puedeDeshacer), c.puedeRehacer = !!((_ = s.value) != null && _.puedeRehacer), c.puedeEditarNodo = i && k.value !== null;
    });
    function x() {
      const i = s.value.$el;
      return { ancho: i.clientWidth, alto: i.clientHeight };
    }
    function T() {
      const { ancho: i, alto: f } = x();
      return { x: i / 2, y: f / 2 };
    }
    function H() {
      s.value.ajustarVista();
      const i = s.value.vista.k;
      i > 1 && s.value.zoomAlPunto(T(), 1 / i);
    }
    function L() {
      const { x: i, y: f, k: _ } = s.value.vista, $ = T(), w = (X) => Math.round(X / 20) * 20, J = w(($.x - i) / _ - 100);
      let te = w(($.y - f) / _ - 40);
      const je = N.listarNodos();
      for (; je.some((X) => Math.abs(X.x - J) < 200 && Math.abs(X.y - te) < 80); ) te += 100;
      return { x: J, y: te };
    }
    function P(i) {
      const f = `nodo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, { x: _, y: $ } = L();
      s.value.ejecutar((w) => {
        w.agregarNodo({
          id: f,
          tipo: i.tipo,
          x: _,
          y: $,
          entradas: structuredClone(i.entradas),
          salidas: structuredClone(i.salidas),
          datos: i.datosIniciales()
        });
      }, "agregar");
    }
    function q(i, f, _, $ = { size: "md" }) {
      const w = { code: null }, J = () => n(w.code);
      w.code = e(i, f, { ..._, cerrar: J }, $).code;
    }
    function Q() {
      q(fo, "Agregar nodo", { elegir: P }, { size: "sm" });
    }
    function B(i = "") {
      q(
        { body: so, footer: lo },
        "Configuración del flujo",
        {
          _modalState: A({}),
          valores: { ...l },
          aviso: i,
          aplicar: (f) => {
            Object.assign(l, f), t.value = "";
          }
        }
      );
    }
    const G = {};
    async function ee(i) {
      var f, _;
      return G[i] || (G[i] = await ((_ = (f = o.parametros).listarModelos) == null ? void 0 : _.call(f, i)) ?? []), G[i];
    }
    function oe() {
      var f;
      const i = k.value;
      i && q(
        { body: Eo, footer: ko },
        `Datos del nodo: ${((f = ge(i.tipo)) == null ? void 0 : f.titulo) ?? i.tipo}`,
        {
          _modalState: A({}),
          nodo: JSON.parse(JSON.stringify(i)),
          proveedor: oo[i.tipo] ?? null,
          listarModelos: ee,
          aplicar: (_) => s.value.ejecutar(($) => $.actualizarDatos(i.id, _), "datos")
        }
      );
    }
    function ae() {
      s.value.borrarSeleccion(), s.value.limpiarSeleccion();
    }
    async function m() {
      if (!c.sinGrafo) {
        if (t.value = "", !l.nombre.trim()) {
          B("El nombre es obligatorio para guardar el flujo.");
          return;
        }
        c.guardando = !0;
        try {
          await o.parametros.guardarFlujo({
            nombre: l.nombre.trim(),
            descripcion: l.descripcion,
            activo: l.activo,
            grafo: N.serializar()
          });
        } catch (i) {
          t.value = i.message;
        } finally {
          c.guardando = !1;
        }
      }
    }
    c.acciones = re({
      guardar: m,
      configurar: () => B(),
      agregar: Q,
      deshacer: () => s.value.deshacer(),
      rehacer: () => s.value.rehacer(),
      quitarSeleccion: () => s.value.limpiarSeleccion(),
      editarNodo: oe,
      eliminar: ae,
      acercar: () => s.value.zoomAlPunto(T(), 1.2),
      alejar: () => s.value.zoomAlPunto(T(), 1 / 1.2),
      ajustar: H
    });
    let b = null;
    return se(async () => {
      await $e(), b = setTimeout(() => {
        s.value && N.listarNodos().length > 0 && H();
      }, 200);
    }), Z(() => {
      clearTimeout(b), c.acciones = void 0;
    }), (i, f) => (d(), p("div", So, [
      t.value ? (d(), p("div", Co, g(t.value), 1)) : C("", !0),
      u("div", Mo, [
        Y(E(Se), {
          ref_key: "lienzo",
          ref: s,
          grafo: E(N),
          historial: E(z),
          etiquetas: { lienzo: "Editor de flujo" },
          class: "w-100 h-100",
          onSeleccion: v,
          onCambio: f[2] || (f[2] = (_) => t.value = E(c).sinGrafo ? t.value : "")
        }, {
          nodo: ke(({ nodo: _ }) => [
            _.tipo === "disparo" ? (d(), p("div", wo, [
              u("button", {
                type: "button",
                class: "btn btn-sm btn-success w-100",
                disabled: !j.value,
                title: j.value ? "Ejecuta desde este nodo (versión guardada)" : "Guardá el flujo y activalo para disparar",
                onPointerdown: f[0] || (f[0] = W(() => {
                }, ["stop"])),
                onMousedown: f[1] || (f[1] = W(() => {
                }, ["stop"])),
                onClick: W(($) => y(_.id), ["stop"])
              }, " ▶ Disparar ", 40, No)
            ])) : C("", !0)
          ]),
          _: 1
        }, 8, ["grafo", "historial"]),
        I.value ? (d(), p("div", Ao, "Tocá “Agregar” para sumar el primer nodo.")) : C("", !0)
      ])
    ]));
  }
}, Do = {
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
}, Po = ["d"], zo = {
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
    return (e, n) => (d(), p("svg", Do, [
      u("path", {
        d: o[a.nombre]
      }, null, 8, Po)
    ]));
  }
}, To = { class: "flujo-barra" }, qo = {
  class: "flujo-barra__grupo",
  role: "toolbar",
  "aria-label": "Herramientas del editor"
}, Fo = ["disabled", "title", "aria-label", "data-accion", "data-help", "onClick"], Ro = {
  key: 0,
  class: "flujo-barra__etiqueta"
}, Vo = { class: "flujo-barra__grupo flujo-barra__fin" }, Io = ["disabled"], Lo = {
  __name: "FlujoEditorFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(a) {
    const o = a, e = S(() => o.parametros._modalState), n = S(() => [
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
    function r(c) {
      var l;
      (l = e.value.acciones) == null || l[c]();
    }
    return (c, l) => (d(), p("div", To, [
      u("div", qo, [
        (d(!0), p(D, null, U(n.value, (t) => (d(), p("button", {
          key: t.accion,
          type: "button",
          class: V(["btn btn-sm flujo-barra__boton", t.clase, { "flujo-barra__zoom": t.soloEscritorio }]),
          disabled: !e.value.acciones || t.deshabilitado,
          title: t.texto,
          "aria-label": t.texto,
          "data-accion": t.accion,
          "data-help": `flujos-editor-${t.accion}`,
          onClick: (s) => r(t.accion)
        }, [
          Y(zo, {
            nombre: t.accion
          }, null, 8, ["nombre"]),
          t.etiqueta ? (d(), p("span", Ro, g(t.etiqueta), 1)) : C("", !0)
        ], 10, Fo))), 128))
      ]),
      u("div", Vo, [
        u("button", {
          type: "button",
          class: "btn btn-sm btn-secondary flujo-barra__boton",
          "data-help": "flujos-editor-cancelar",
          onClick: l[0] || (l[0] = (t) => a.parametros.cerrar())
        }, " Cancelar "),
        u("button", {
          type: "button",
          class: "btn btn-sm btn-success flujo-barra__boton",
          "data-help": "flujos-editor-guardar",
          disabled: e.value.guardando || e.value.sinGrafo,
          onClick: l[1] || (l[1] = (t) => r("guardar"))
        }, g(e.value.guardando ? "Guardando..." : "Guardar"), 9, Io)
      ])
    ]));
  }
}, Bo = /* @__PURE__ */ fe(Lo, [["__scopeId", "data-v-ae6e1bd7"]]);
function Go(a) {
  return a("flujos.crear");
}
function Uo(a) {
  return a("flujos.editar");
}
function Ho(a) {
  return a("flujos.eliminar");
}
function Jo(a) {
  return a("flujos.activar");
}
function _e(a, o) {
  return !!a && a.activo === !0 && o("flujos.ejecutar");
}
function Xo(a, o) {
  return _e(a, o);
}
function Ko(a) {
  return a("flujos.historial");
}
function Wo(a) {
  return a("flujos.ejecutar");
}
const Yo = { class: "flujos-admin" }, Zo = { class: "nav nav-tabs mb-2" }, Qo = { class: "nav-item" }, ea = {
  key: 0,
  class: "nav-item"
}, oa = {
  key: 0,
  class: "mb-3"
}, aa = {
  key: 1,
  class: "alert alert-danger py-2 small",
  role: "alert"
}, la = {
  __name: "FlujosAdmin",
  props: {
    api: { type: Object, required: !0 },
    socket: { type: Object, default: null },
    tienePermiso: { type: Function, required: !0 }
  },
  setup(a) {
    const o = a, { mostrar_modal: e, ocultar_modal: n, mostrar_confirm: r, mostrar_alerta: c } = ie(), l = Ae(o.api), t = Te({ cliente: l, socket: o.socket }), s = M("flujos"), h = M(""), j = M(null), y = M(null), N = S(() => Ko(o.tienePermiso)), z = S(() => o.tienePermiso("flujos.ver")), I = S(() => Wo(o.tienePermiso)), k = { ver: !1, crear: !1, editar: !1, eliminar: !1 }, v = [
      { field: "id", headerName: "N°", type: "number", sortable: !1 },
      { field: "nombre", headerName: "Nombre", sortable: !1 },
      { field: "descripcion", headerName: "Descripción", sortable: !1 },
      { field: "cantidad_nodos", headerName: "Nodos", type: "number", sortable: !1 },
      { field: "activo", headerName: "Activo", type: "boolean", sortable: !1 }
    ], x = {
      list: async (m) => {
        const b = await l.listar({ page: m.page, pageSize: m.pageSize, search: m.search });
        return {
          status: !0,
          data: { rows: b.data, totalRecords: b.total, fields_def: v }
        };
      }
    }, T = S(() => {
      var m, b;
      return {
        lazy: !0,
        infiniteScroll: !1,
        selectionMode: "single",
        elementName: { singular: "Flujo", gender: "M" },
        valueFormatters: {
          nombre: (i) => R(i.nombre),
          descripcion: (i) => R(i.descripcion ?? ""),
          activo: (i) => i.activo ? "Sí" : "No"
        },
        buttons: {
          toolbar: [
            { key: "nuevo", icon: "plus", severity: "success", label: "Nuevo", isDisabled: () => !Go(o.tienePermiso), onClick: Q },
            { key: "editar", icon: "pencil", severity: "warning", label: "Editar", isDisabled: () => !y.value || !Uo(o.tienePermiso), onClick: B },
            {
              key: "activar",
              icon: "refresh",
              severity: (m = y.value) != null && m.activo ? "danger" : "success",
              label: (b = y.value) != null && b.activo ? "Desactivar" : "Activar",
              isDisabled: () => !y.value || !Jo(o.tienePermiso),
              onClick: G
            },
            { key: "ejecutar", icon: "plus", severity: "success", label: "Ejecutar", isDisabled: () => !_e(y.value, o.tienePermiso), onClick: ee },
            { key: "eliminar", icon: "trash", severity: "danger", label: "Eliminar", isDisabled: () => !y.value || !Ho(o.tienePermiso), onClick: oe }
          ],
          rowActions: []
        }
      };
    });
    function H(m) {
      y.value = Array.isArray(m) ? m[0] ?? null : m;
    }
    function L() {
      var m;
      (m = j.value) == null || m.refresh();
    }
    function P(m) {
      c(m.message, { tipo: "error", texto_plano: !0 });
    }
    function q(m, b) {
      const i = { code: null }, f = A({
        _modalState: A({}),
        flujo: b,
        guardarFlujo: async ($) => {
          b ? await l.editar(b.id, $) : await l.crear($), n(i.code), L();
        },
        cerrar: () => n(i.code),
        // Disparo desde un nodo: usa la versión guardada del flujo (el editor lo indica).
        puedeDisparar: Xo(b, o.tienePermiso),
        dispararNodo: async ($) => {
          try {
            await l.dispararNodo(b.id, $), c('Ejecución iniciada. La seguís en "En ejecución" o en el historial.', { tipo: "info", texto_plano: !0 });
          } catch (w) {
            P(w);
          }
        },
        listarModelos: ($) => l.modelosAgente($).then((w) => w.data)
      }), { code: _ } = e({ body: Oo, footer: Bo }, m, f, {
        size: "full",
        cssClass: "gb-flujo-modal",
        draggable: !1,
        resizable: !1
      });
      i.code = _;
    }
    function Q() {
      q("Nuevo flujo", null);
    }
    async function B() {
      if (y.value)
        try {
          const m = await l.ver(y.value.id);
          q(`Editar flujo: ${y.value.nombre}`, m.data);
        } catch (m) {
          P(m);
        }
    }
    async function G() {
      const m = y.value;
      if (m)
        try {
          await l.activar(m.id, !m.activo), L();
        } catch (b) {
          P(b);
        }
    }
    function ee() {
      const m = y.value;
      m && r({
        title: "Ejecutar flujo",
        text: `¿Ejecutar el flujo "${m.nombre}" ahora?`,
        texto_plano: !0,
        severity_confirmar: "success",
        confirmar_accion: async () => {
          try {
            await l.ejecutar(m.id);
          } catch (b) {
            P(b);
          }
        }
      });
    }
    function oe() {
      const m = y.value;
      m && r({
        title: "Eliminar flujo",
        text: `¿Eliminar el flujo "${m.nombre}"? El historial de ejecuciones se conserva.`,
        texto_plano: !0,
        severity_confirmar: "danger",
        confirmar_accion: async () => {
          try {
            await l.eliminar(m.id), y.value = null, L();
          } catch (b) {
            P(b);
          }
        }
      });
    }
    async function ae(m) {
      try {
        await l.cancelar(m);
      } catch (b) {
        h.value = b.message;
      }
    }
    return se(() => {
      z.value && (t.escuchar(), t.cargar());
    }), Z(() => {
      t.dejar();
    }), (m, b) => (d(), p("div", Yo, [
      u("ul", Zo, [
        u("li", Qo, [
          u("button", {
            type: "button",
            class: V(["nav-link", { active: s.value === "flujos" }]),
            onClick: b[0] || (b[0] = (i) => s.value = "flujos")
          }, " Flujos ", 2)
        ]),
        N.value ? (d(), p("li", ea, [
          u("button", {
            type: "button",
            class: V(["nav-link", { active: s.value === "historial" }]),
            onClick: b[1] || (b[1] = (i) => s.value = "historial")
          }, " Historial ", 2)
        ])) : C("", !0)
      ]),
      s.value === "flujos" ? (d(), p(D, { key: 0 }, [
        z.value && E(t).ejecuciones.value.length > 0 ? (d(), p("div", oa, [
          b[2] || (b[2] = u("h6", { class: "mb-2" }, "En ejecución", -1)),
          (d(!0), p(D, null, U(E(t).ejecuciones.value, (i) => (d(), ne(be, {
            key: i.ejecucion_id,
            ejecucion: i,
            "puede-cancelar": I.value,
            onCancelar: ae
          }, null, 8, ["ejecucion", "puede-cancelar"]))), 128))
        ])) : C("", !0),
        h.value ? (d(), p("div", aa, g(h.value), 1)) : C("", !0),
        Y(E(de), {
          id: "flujos",
          ref_key: "tabla",
          ref: j,
          api: x,
          config: T.value,
          permisos: k,
          onRowSelected: H,
          onRowDoubleClick: B
        }, null, 8, ["config"])
      ], 64)) : (d(), ne(eo, {
        key: 1,
        cliente: E(l)
      }, null, 8, ["cliente"]))
    ]));
  }
};
export {
  we as EVENTOS_PROGRESO,
  be as EjecucionProgreso,
  Oo as FlujoEditor,
  Bo as FlujoEditorFooter,
  la as FlujosAdmin,
  eo as HistorialEjecuciones,
  oo as PROVEEDOR_AGENTE,
  ve as TIPOS_NODO,
  Pe as aplicarEvento,
  ze as calcularProgreso,
  Ae as crearClienteFlujos,
  Te as crearProgreso,
  De as mezclarEnCurso,
  pe as normalizarEnCurso,
  Jo as puedeActivar,
  Wo as puedeCancelar,
  Go as puedeCrear,
  Xo as puedeDispararNodo,
  Uo as puedeEditar,
  _e as puedeEjecutar,
  Ho as puedeEliminar,
  Ko as puedeVerHistorial
};
//# sourceMappingURL=vue-greenborn-flujos.js.map
