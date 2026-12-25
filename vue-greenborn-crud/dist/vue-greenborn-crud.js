import { reactive as K, ref as L, openBlock as m, createElementBlock as p, withModifiers as Ke, toDisplayString as j, createCommentVNode as M, Fragment as q, renderList as J, unref as u, mergeProps as Je, createElementVNode as k, createTextVNode as re, withDirectives as P, vModelCheckbox as ye, vModelSelect as Z, vModelText as be, vModelDynamic as ee, computed as A, watch as ve, createVNode as Ye } from "vue";
import { BtnConfig as B, TableEditor as Qe } from "@greenborn/vue-table-editor";
import { useModal as se } from "@greenborn/vue-greenborn-modal-manager";
const $e = ["listar", "crear", "editar", "eliminar"], We = 4, Xe = {
  text: "text",
  number: "number",
  date: "date",
  boolean: "checkbox",
  select: "select",
  multiselect: "multiselect"
}, Ze = [
  "text",
  "number",
  "date",
  "checkbox",
  "select",
  "multiselect",
  "textarea",
  "markdown",
  "email"
];
function _(e, t) {
  if (e == null || e === "")
    throw new Error(`[crud] Parámetro requerido faltante: ${t}`);
  return e;
}
function er({ recurso: e, endpoint: t, http: n, permisos: r }) {
  if (_(e, "recurso"), _(t, "endpoint"), _(n, "http"), typeof n.get != "function" || typeof n.post != "function" || typeof n.put != "function" || typeof n.delete != "function")
    throw new Error('[crud] "http" debe exponer get, post, put y delete');
  if (!Array.isArray(r))
    throw new Error('[crud] "permisos" es requerido y debe ser un array de strings');
  return !0;
}
function rr(e) {
  _(e, "recurso");
  const t = {};
  for (const n of $e)
    t[n] = `${e}.${n}`;
  return t;
}
function Ae(e, t) {
  if (!Array.isArray(e))
    throw new Error('[crud] tienePermiso: "permisos" debe ser un array');
  return e.includes(t);
}
function Se(e) {
  if (_(e, "campo"), _(e.field, "campo.field"), e.form_type !== void 0) {
    if (!Ze.includes(e.form_type))
      throw new Error(`[crud] form_type inválido en "${e.field}": ${e.form_type}`);
    return e.form_type;
  }
  const t = Xe[e.type];
  return t === void 0 ? "text" : t;
}
function W(e) {
  if (!Array.isArray(e))
    throw new Error('[crud] camposFormulario: "campos" debe ser un array');
  return e.filter((t) => t.writable !== !1).map((t) => ({ ...t, form_type: Se(t) }));
}
function nr(e, t) {
  if (!Array.isArray(e))
    throw new Error('[crud] combinarOpciones: "campos" debe ser un array');
  if (t == null) return e;
  if (!Array.isArray(t))
    throw new Error('[crud] combinarOpciones: "fieldsDef" debe ser un array o null');
  return e.map((n) => {
    if (n.options !== void 0) return n;
    const r = t.find((o) => o !== null && typeof o == "object" && o.field === n.field);
    return r === void 0 || !Array.isArray(r.options) ? n : { ...n, options: r.options };
  });
}
function ue(e) {
  return _(e, "campo"), Array.isArray(e.options) ? e.options : [];
}
function tr(e) {
  if (_(e, "campo"), e.filas === void 0) return We;
  if (!Number.isInteger(e.filas) || e.filas < 1)
    throw new Error(`[crud] "filas" inválido en "${e.field}": debe ser un entero >= 1`);
  return e.filas;
}
function Ce(e) {
  return e == null ? !0 : Array.isArray(e) ? e.length === 0 : String(e).trim() === "";
}
function or(e) {
  if (!Array.isArray(e))
    throw new Error('[crud] fieldsDefDesdeCampos: "campos" debe ser un array');
  return e.map((t) => {
    _(t.field, "campo.field");
    const n = {
      field: t.field,
      headerName: t.headerName === void 0 ? t.field : t.headerName,
      type: t.type,
      sortable: t.sortable,
      filterable: t.filterable,
      form_type: Se(t)
    };
    return t.css !== void 0 && (n.css = t.css), n;
  });
}
function je(e, t) {
  const n = {};
  for (const r of W(e)) {
    const o = t == null ? void 0 : t[r.field];
    r.form_type === "checkbox" ? n[r.field] = o === !0 || o === 1 : r.form_type === "multiselect" ? n[r.field] = Array.isArray(o) ? o.slice() : [] : n[r.field] = o ?? "";
  }
  return n;
}
function ir(e, t) {
  const n = {};
  for (const r of W(e)) {
    const o = t[r.field];
    if (r.form_type === "checkbox") continue;
    const i = Ce(o);
    if (r.required === !0 && i) {
      n[r.field] = `${r.headerName === void 0 ? r.field : r.headerName} es obligatorio`;
      continue;
    }
    r.form_type === "number" && !i && Number.isNaN(Number(o)) && (n[r.field] = "Debe ser un número");
  }
  return n;
}
function lr(e, t) {
  const n = {};
  for (const r of W(e)) {
    const o = t[r.field];
    r.form_type === "checkbox" ? n[r.field] = o === !0 || o === 1 : r.form_type === "multiselect" ? n[r.field] = Array.isArray(o) ? o.slice() : [] : Ce(o) ? n[r.field] = null : r.form_type === "number" ? n[r.field] = Number(o) : n[r.field] = o;
  }
  return n;
}
const ar = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
function sr(e) {
  return String(e).replace(/[&<>"']/g, (t) => ar[t]);
}
function he(e, t) {
  const n = ue(e).find((r) => String(r.value) === String(t));
  return n === void 0 ? void 0 : n.label;
}
function ur(e, t) {
  _(e, "campo"), _(t, "fila");
  const n = t[e.field], r = `${e.field}_etiqueta`;
  if (t[r] !== void 0 && t[r] !== null)
    return String(t[r]);
  if (e.form_type === "multiselect" || e.type === "multiselect")
    return Array.isArray(n) ? n.map((i) => {
      const a = he(e, i);
      return String(a === void 0 ? i : a);
    }).join(", ") : n == null ? "" : String(n);
  if (n == null) return "";
  const o = he(e, n);
  return String(o === void 0 ? n : o);
}
function dr(e) {
  if (e == null) return {};
  if (!Array.isArray(e))
    throw new Error('[crud] formateadoresCeldas: "campos" debe ser un array o null');
  const t = {};
  for (const n of e)
    t[n.field] = (r) => ur(n, r);
  return t;
}
function cr(e) {
  if (typeof e != "string")
    throw new Error('[crud] markdownAHtmlSeguro: "texto" debe ser string');
  const t = (i) => i.replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\*([^*]+)\*/g, "<em>$1</em>"), n = [];
  let r = [];
  const o = () => {
    r.length > 0 && (n.push(`<p>${r.join("<br>")}</p>`), r = []);
  };
  for (const i of sr(e).split(/\r?\n/)) {
    const a = /^(#{1,3})\s+(.*)$/.exec(i);
    if (a !== null) {
      o();
      const s = a[1].length;
      n.push(`<h${s}>${t(a[2])}</h${s}>`);
    } else i.trim() === "" ? o() : r.push(t(i));
  }
  return o(), n.join(`
`);
}
function Q(e) {
  let t = null;
  e !== null && typeof e == "object" && e.response && typeof e.response == "object" ? t = e.response.data === void 0 ? null : e.response.data : e !== null && typeof e == "object" && e.status === !1 && (t = e);
  const n = t && typeof t.message == "string" ? t.message : e instanceof Error ? e.message : "Error desconocido", r = t && t.errors && typeof t.errors == "object" ? t.errors : {};
  return { message: n, errors: r };
}
function ge(e) {
  return e !== null && typeof e == "object" && e.status === !1;
}
const xe = {
  igual: "Igual a",
  distinto: "Distinto de",
  contiene: "Contiene",
  en: "En la lista",
  rango: "Entre",
  nulo: "Es nulo"
};
function ne(e) {
  return _(e, "campo"), e.filterable !== !0 ? [] : Array.isArray(e.operadores) ? e.operadores.filter((t) => xe[t] !== void 0) : [];
}
function le(e, t) {
  if (t == null) return;
  const n = String(t).trim();
  if (n !== "") {
    if (e.type === "number") {
      const r = Number(n);
      if (Number.isNaN(r)) throw new Error(`[crud] "${e.field}": debe ser un número`);
      return r;
    }
    if (e.type === "boolean") {
      if (n === "si") return !0;
      if (n === "no") return !1;
      throw new Error(`[crud] "${e.field}": debe ser si o no`);
    }
    return n;
  }
}
function fr(e, t) {
  if (!Array.isArray(e)) throw new Error('[crud] construirFiltrosAvanzados: "campos" debe ser un array');
  const n = {};
  for (const r of e) {
    const o = t[r.field];
    if (o == null) continue;
    const i = o.op;
    if (!(i === void 0 || i === "" || i === null)) {
      if (!ne(r).includes(i))
        throw new Error(`[crud] operador "${i}" no permitido en "${r.field}"`);
      if (i === "rango") {
        const a = le(r, o.desde), s = le(r, o.hasta);
        if (a === void 0 && s === void 0) continue;
        const w = { op: i };
        a !== void 0 && (w.desde = a), s !== void 0 && (w.hasta = s), n[r.field] = w;
      } else if (i === "en") {
        const a = String(o.valor === void 0 || o.valor === null ? "" : o.valor).split(",").map((s) => s.trim()).filter((s) => s !== "").map((s) => r.type === "number" ? Number(s) : s);
        if (a.length === 0) continue;
        n[r.field] = { op: i, valor: a };
      } else if (i === "nulo")
        (o.valor === "si" || o.valor === "no") && (n[r.field] = { op: i, valor: o.valor === "si" });
      else {
        const a = le(r, o.valor);
        if (a === void 0) continue;
        n[r.field] = { op: i, valor: a };
      }
    }
  }
  return n;
}
function mr(e, t) {
  let n = {};
  if (e != null && e !== "") {
    if (typeof e != "string") throw new Error('[crud] combinarFiltros: "filters" debe ser string JSON');
    const o = JSON.parse(e);
    if (o === null || typeof o != "object" || Array.isArray(o))
      throw new Error('[crud] combinarFiltros: "filters" debe ser un objeto JSON');
    n = o;
  }
  const r = { ...n, ...t ?? {} };
  return Object.keys(r).length === 0 ? void 0 : JSON.stringify(r);
}
function Oe(e) {
  _(e, "paginacion");
  const n = (Array.isArray(e.tamanosPermitidos) ? e.tamanosPermitidos : [10, 25, 50, 100, 200]).filter((r) => r <= e.tamanoMaximo);
  return n.includes(e.tamanoDefecto) || n.push(e.tamanoDefecto), [...new Set(n)].sort((r, o) => r - o);
}
function we(e, t) {
  if (t == null) return;
  const n = Oe(t);
  return e !== void 0 && n.includes(Number(e)) ? Number(e) : t.tamanoDefecto;
}
const _e = ["listar", "crear", "editar", "eliminar"];
function pr(e, { recurso: t }) {
  _(t, "recurso");
  const n = { botones: {}, campos: {} };
  for (const a of _e) n.botones[a] = null;
  if (e == null) return n;
  if (typeof e != "object") throw new Error('[crud] "ayuda" debe ser un objeto');
  let r = null;
  if (typeof e.clave == "function") {
    if (r = e.clave({ recurso: t }), typeof r != "string" || r === "") throw new Error("[crud] ayuda.clave(ctx) debe devolver un string no vacío");
  } else if (e.clave !== void 0) {
    if (typeof e.clave != "string" || e.clave === "") throw new Error("[crud] ayuda.clave debe ser string o función");
    r = e.clave;
  }
  const o = e.botones === void 0 ? {} : e.botones;
  for (const a of _e) {
    const s = o[a];
    if (!(s === void 0 || s === !1))
      if (s === !0) {
        if (r === null) throw new Error(`[crud] ayuda.botones.${a}: true requiere ayuda.clave`);
        n.botones[a] = `${r}-${a}`;
      } else if (typeof s == "string" && s !== "")
        n.botones[a] = s;
      else
        throw new Error(`[crud] ayuda.botones.${a} debe ser string, true o false`);
  }
  const i = o.campo === void 0 ? {} : o.campo;
  if (i === null || typeof i != "object") throw new Error("[crud] ayuda.botones.campo debe ser un objeto");
  for (const [a, s] of Object.entries(i))
    if (s === !0) {
      if (r === null) throw new Error(`[crud] ayuda.botones.campo.${a}: true requiere ayuda.clave`);
      n.campos[a] = `${r}-campo-${a}`;
    } else if (typeof s == "string" && s !== "")
      n.campos[a] = s;
    else if (s !== !1 && s !== void 0)
      throw new Error(`[crud] ayuda.botones.campo.${a} debe ser string, true o false`);
  return n;
}
function yr(e) {
  return e == null ? {} : { "data-help": e };
}
function br(e) {
  return _(e, "recurso"), `te_cfg_${e}`;
}
function yn(e, t = "crud_prefs:") {
  return _(e, "storage"), {
    leer(n) {
      try {
        return e.getItem(`${t}${n}`);
      } catch (r) {
        return console.error("[crud] preferencias locales: error al leer", r), null;
      }
    },
    guardar(n, r) {
      try {
        e.setItem(`${t}${n}`, typeof r == "string" ? r : JSON.stringify(r));
      } catch (o) {
        console.error("[crud] preferencias locales: error al guardar", o);
      }
    }
  };
}
function vr(e, t) {
  if (e == null) return null;
  if (typeof e.leer != "function" || typeof e.guardar != "function")
    throw new Error('[crud] "preferencias" debe exponer leer(clave) y guardar(clave, valor)');
  const n = br(t), r = {};
  return {
    get misValores() {
      return r;
    },
    valor(o) {
      const i = r[o];
      return i == null || i === "" ? null : i;
    },
    async fetchMisPreferencias() {
      try {
        const o = await e.leer(n);
        o != null && (r[n] = o);
      } catch (o) {
        console.error("[crud] error al leer preferencias de columnas:", o);
      }
    },
    async guardarValores(o) {
      let i = { status: !0 };
      for (const [a, s] of Object.entries(o)) {
        r[a] = s;
        try {
          await e.guardar(a, s);
        } catch (w) {
          console.error("[crud] error al guardar preferencias de columnas:", w), i = { status: !1, error: String(w && w.message ? w.message : w) };
        }
      }
      return i;
    }
  };
}
const ae = ["crear", "editar", "eliminar", "listar"];
function Fe(e) {
  if (e == null)
    return { crear: !0, editar: !0, eliminar: !0, listar: !0 };
  if (typeof e != "object" || Array.isArray(e))
    throw new Error('[crud] "acciones" debe ser un objeto { crear, editar, eliminar, listar } con booleanos');
  for (const n of Object.keys(e)) {
    if (!ae.includes(n))
      throw new Error(`[crud] "acciones" tiene una clave desconocida: "${n}" (válidas: ${ae.join(", ")})`);
    if (typeof e[n] != "boolean")
      throw new Error(`[crud] "acciones.${n}" debe ser booleano`);
  }
  const t = {};
  for (const n of ae)
    t[n] = e[n] === void 0 ? !0 : e[n];
  return t;
}
function hr(e, t, n, r) {
  if (!$e.includes(r))
    throw new Error(`[crud] acción desconocida: "${r}"`);
  const o = Fe(e), i = rr(n)[r];
  return o[r] === !0 && Ae(t, i);
}
const gr = ["componente", "footer"];
function ke(e) {
  return typeof e == "function" || e !== null && typeof e == "object" && !Array.isArray(e);
}
function wr(e) {
  if (e == null) return null;
  if (typeof e != "object" || Array.isArray(e))
    throw new Error('[crud] "formulario" debe ser un objeto { componente, footer? }');
  for (const t of Object.keys(e))
    if (!gr.includes(t))
      throw new Error(`[crud] "formulario" tiene una clave desconocida: "${t}" (válidas: componente, footer)`);
  if (!ke(e.componente))
    throw new Error('[crud] "formulario.componente" es requerido y debe ser un componente Vue');
  if (e.footer !== void 0 && !ke(e.footer))
    throw new Error('[crud] "formulario.footer" debe ser un componente Vue');
  return {
    componente: e.componente,
    footer: e.footer === void 0 ? null : e.footer
  };
}
function _r({ modo: e, fila: t, campos: n, valores: r, guardar: o, modalState: i }) {
  if (e !== "crear" && e !== "editar")
    throw new Error(`[crud] modo de formulario inválido: ${e}`);
  if (e === "editar" && (t === null || typeof t != "object"))
    throw new Error('[crud] construirParametrosFormulario: "fila" es requerida en modo editar');
  if (e === "crear" && t !== null)
    throw new Error('[crud] construirParametrosFormulario: "fila" debe ser null en modo crear');
  if (!Array.isArray(n)) throw new Error('[crud] construirParametrosFormulario: "campos" debe ser un array');
  if (r === null || typeof r != "object") throw new Error('[crud] construirParametrosFormulario: "valores" debe ser un objeto');
  if (typeof o != "function") throw new Error('[crud] construirParametrosFormulario: "guardar" debe ser una función');
  if (i === null || typeof i != "object") throw new Error('[crud] construirParametrosFormulario: "modalState" debe ser un objeto');
  return { modo: e, fila: t, campos: n, valores: r, guardar: o, _modalState: i };
}
function kr(e, t) {
  const { message: n, errors: r } = Q(e), o = t.map((E) => E.field), i = {};
  for (const E of Object.keys(r))
    o.includes(E) && (i[E] = r[E]);
  const a = Object.keys(r).filter((E) => !o.includes(E)), s = [n, ...a.map((E) => `${E}: ${r[E]}`)], w = Object.keys(r).length === 0 || a.length > 0 ? s.join(" ") : "";
  return { errores: i, errorGeneral: w };
}
async function Ne({ campos: e, valores: t, modo: n, id: r, ejecutar: o, alEnviar: i }) {
  const a = ir(e, t);
  if (Object.keys(a).length > 0)
    return { ok: !1, errores: a, errorGeneral: "" };
  i();
  try {
    return await o(n, r, lr(e, t)), { ok: !0, errores: {}, errorGeneral: "" };
  } catch (s) {
    return console.error("[crud] error al guardar formulario:", s), { ok: !1, ...kr(s, e) };
  }
}
const Er = {
  key: 0,
  class: "crud-error crud-error-general"
}, $r = ["for"], Ar = {
  key: 0,
  class: "crud-required"
}, Sr = ["id", "onUpdate:modelValue"], Cr = ["id", "onUpdate:modelValue"], jr = {
  key: 0,
  value: "",
  disabled: ""
}, xr = {
  key: 1,
  value: ""
}, Or = ["value"], Fr = ["id"], Nr = ["onUpdate:modelValue", "value"], Vr = {
  key: 0,
  class: "crud-help"
}, Pr = ["id", "onUpdate:modelValue", "rows"], Dr = {
  key: 4,
  class: "crud-markdown"
}, Ur = ["id", "onUpdate:modelValue", "rows"], qr = { class: "crud-markdown-barra" }, Mr = ["onClick"], Rr = ["innerHTML"], Tr = ["id", "onUpdate:modelValue", "type"], Lr = {
  key: 6,
  class: "crud-error"
}, Gr = {
  __name: "FormCrud",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(e) {
    const t = e, { ocultar_modal: n } = se(), r = t.parametros, o = r.campos, i = K(je(o, r.fila)), a = K({}), s = L(""), w = K({});
    function E(h) {
      return yr(r.ayudaCampos === void 0 ? void 0 : r.ayudaCampos[h.field]);
    }
    function F(h) {
      return `crud-${r.modo}-${h.field}`;
    }
    function O(h) {
      return ue(h);
    }
    function z(h) {
      return tr(h);
    }
    function b(h) {
      const S = i[h.field];
      return S == null ? "" : String(S);
    }
    function R(h) {
      w[h.field] = w[h.field] !== !0;
    }
    function N(h) {
      return h.form_type === "date" ? "date" : h.form_type === "number" ? "number" : h.form_type === "email" ? "email" : "text";
    }
    function I() {
      for (const h of Object.keys(a)) delete a[h];
      s.value = "";
    }
    async function T() {
      I();
      const h = r._modalState, S = await Ne({
        campos: o,
        valores: i,
        modo: r.modo,
        id: r.id,
        ejecutar: r.ejecutar,
        alEnviar: () => {
          h.guardando = !0;
        }
      });
      if (h.guardando = !1, S.ok) {
        n(r._modal_cod), r.onGuardado();
        return;
      }
      Object.assign(a, S.errores), s.value = S.errorGeneral;
    }
    return r._modalState.guardar = T, (h, S) => (m(), p("form", {
      class: "crud-form",
      novalidate: "",
      onSubmit: Ke(T, ["prevent"])
    }, [
      s.value ? (m(), p("div", Er, j(s.value), 1)) : M("", !0),
      (m(!0), p(q, null, J(u(o), (d) => (m(), p("div", Je({
        key: d.field,
        class: "crud-field"
      }, { ref_for: !0 }, E(d)), [
        k("label", {
          for: F(d)
        }, [
          re(j(d.headerName === void 0 ? d.field : d.headerName) + " ", 1),
          d.required === !0 ? (m(), p("span", Ar, "*")) : M("", !0)
        ], 8, $r),
        d.form_type === "checkbox" ? P((m(), p("input", {
          key: 0,
          id: F(d),
          "onUpdate:modelValue": (y) => i[d.field] = y,
          type: "checkbox",
          class: "crud-checkbox"
        }, null, 8, Sr)), [
          [ye, i[d.field]]
        ]) : d.form_type === "select" ? P((m(), p("select", {
          key: 1,
          id: F(d),
          "onUpdate:modelValue": (y) => i[d.field] = y,
          class: "crud-input"
        }, [
          d.required === !0 ? (m(), p("option", jr, "— Seleccionar —")) : (m(), p("option", xr, "— Seleccionar —")),
          (m(!0), p(q, null, J(O(d), (y) => (m(), p("option", {
            key: String(y.value),
            value: y.value
          }, j(y.label), 9, Or))), 128))
        ], 8, Cr)), [
          [Z, i[d.field]]
        ]) : d.form_type === "multiselect" ? (m(), p("div", {
          key: 2,
          id: F(d),
          class: "crud-checks",
          role: "group"
        }, [
          (m(!0), p(q, null, J(O(d), (y) => (m(), p("label", {
            key: String(y.value),
            class: "crud-check"
          }, [
            P(k("input", {
              "onUpdate:modelValue": (C) => i[d.field] = C,
              type: "checkbox",
              class: "crud-checkbox",
              value: y.value
            }, null, 8, Nr), [
              [ye, i[d.field]]
            ]),
            re(" " + j(y.label), 1)
          ]))), 128)),
          O(d).length === 0 ? (m(), p("div", Vr, "Sin opciones disponibles.")) : M("", !0)
        ], 8, Fr)) : d.form_type === "textarea" ? P((m(), p("textarea", {
          key: 3,
          id: F(d),
          "onUpdate:modelValue": (y) => i[d.field] = y,
          rows: z(d),
          class: "crud-input"
        }, null, 8, Pr)), [
          [be, i[d.field]]
        ]) : d.form_type === "markdown" ? (m(), p("div", Dr, [
          P(k("textarea", {
            id: F(d),
            "onUpdate:modelValue": (y) => i[d.field] = y,
            rows: z(d),
            class: "crud-input"
          }, null, 8, Ur), [
            [be, i[d.field]]
          ]),
          k("div", qr, [
            S[0] || (S[0] = k("small", { class: "crud-help" }, "Acepta markdown.", -1)),
            k("button", {
              type: "button",
              class: "crud-btn-preview",
              onClick: (y) => R(d)
            }, j(w[d.field] === !0 ? "Editar" : "Vista previa"), 9, Mr)
          ]),
          w[d.field] === !0 ? (m(), p("div", {
            key: 0,
            class: "crud-markdown-preview",
            innerHTML: u(cr)(b(d))
          }, null, 8, Rr)) : M("", !0)
        ])) : P((m(), p("input", {
          key: 5,
          id: F(d),
          "onUpdate:modelValue": (y) => i[d.field] = y,
          type: N(d),
          class: "crud-input"
        }, null, 8, Tr)), [
          [ee, i[d.field]]
        ]),
        a[d.field] ? (m(), p("div", Lr, j(a[d.field]), 1)) : M("", !0)
      ], 16))), 128))
    ], 32));
  }
}, zr = { class: "gmm-footer-bar" }, Ir = ["disabled"], Ee = {
  __name: "FormCrudFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(e) {
    const t = e, { ocultar_modal: n } = se(), r = t.parametros._modalState;
    function o() {
      if (r.guardar === null)
        throw new Error("[crud] el formulario no registró su función guardar");
      return r.guardar();
    }
    function i() {
      n(t.parametros._modal_cod);
    }
    return (a, s) => (m(), p("div", zr, [
      k("button", {
        type: "button",
        class: "gmm-btn gmm-btn-secondary",
        onClick: i
      }, "Cancelar"),
      k("button", {
        type: "button",
        class: "gmm-btn gmm-btn-success",
        disabled: u(r).guardando,
        onClick: o
      }, j(u(r).guardando ? "Guardando…" : "Guardar"), 9, Ir)
    ]));
  }
};
function Hr(e) {
  er({ recurso: e.recurso, endpoint: e.endpoint, http: e.http, permisos: u(e.permisos) });
  const t = A(() => Fe(u(e.acciones)));
  t.value;
  const n = A(() => wr(u(e.formulario)));
  n.value;
  const r = e.pk === void 0 ? "id" : e.pk, o = vr(e.preferencias, e.recurso), i = pr(e.ayuda, { recurso: e.recurso }), a = L(null), s = K({}), w = L({}), E = L(""), { mostrar_modal: F, mostrar_alerta: O, mostrar_confirm: z } = se(), b = e.http, R = e.endpoint, N = A(() => {
    const l = u(e.elemento);
    return l == null || l.singular === void 0 ? "Registro" : l.singular;
  });
  function I() {
    const l = u(e.accionesExtra);
    return l ?? [];
  }
  const T = L(null), h = L(null), S = A(() => {
    const l = T.value;
    return l === null ? [] : l.filter((f) => ne(f).length > 0);
  });
  function d(l) {
    for (const f of l)
      ne(f).length !== 0 && s[f.field] === void 0 && (s[f.field] = { op: "", valor: "", desde: "", hasta: "" });
  }
  function y() {
    E.value = "";
    try {
      w.value = fr(S.value, s);
    } catch (l) {
      console.error("[crud] filtros inválidos:", l), E.value = l.message;
      return;
    }
    H();
  }
  function C() {
    for (const l of Object.keys(s))
      s[l] = { op: "", valor: "", desde: "", hasta: "" };
    w.value = {}, E.value = "", H();
  }
  const c = A(() => u(e.permisos)), v = (l) => hr(t.value, c.value, e.recurso, l);
  function Ve() {
    const l = u(e.campos);
    return l != null;
  }
  const X = A(() => Ve() ? nr(u(e.campos), T.value) : T.value);
  function H() {
    h.value !== null && h.value.refresh();
  }
  function Pe(l) {
    h.value = l;
  }
  function de(l, f) {
    console.error(`[crud] ${l}:`, f);
    const { message: g } = Q(f);
    O(g);
  }
  const De = {
    list: async (l) => {
      try {
        _(l, "params");
        const { pageSize: f, filters: g, ...U } = l, $ = { ...U }, D = we(f, a.value);
        D !== void 0 && ($.pageSize = D);
        const V = mr(g, w.value);
        V !== void 0 && ($.filters = V);
        const x = await b.get(`${R}/list`, { params: $ });
        if (ge(x))
          return O(Q(x).message), x;
        const G = x.data.fields_def;
        return G !== void 0 && (T.value = G, d(G)), x.data.paginacion !== void 0 && (a.value = x.data.paginacion), x;
      } catch (f) {
        return de("error al listar", f), { status: !1, message: Q(f).message };
      }
    }
  };
  async function te(l, f, g) {
    if (l === "crear")
      return b.post(R, g);
    if (l === "editar")
      return _(f, "id"), b.put(`${R}/${f}`, g);
    throw new Error(`[crud] modo de formulario inválido: ${l}`);
  }
  async function Ue(l, f, g, U, $, D) {
    const V = await Ne({
      campos: g,
      valores: U,
      modo: l,
      id: f,
      ejecutar: te,
      alEnviar: () => {
        $.guardando = !0;
      }
    });
    return $.guardando = !1, $.errores = V.errores, $.errorGeneral = V.errorGeneral, V.ok && (ocultar_modal(D()), O(`${N.value} guardado correctamente.`), H()), V;
  }
  function ce(l, f) {
    const g = X.value;
    if (g === null) {
      O("Todavía no hay definición de campos. Actualizá la tabla e intentá de nuevo.");
      return;
    }
    const U = l === "editar" ? f[r] : void 0, $ = K({
      guardar: null,
      guardando: !1,
      errores: {},
      errorGeneral: ""
    }), D = N.value.toLowerCase(), V = l === "crear" ? `Nuevo ${D}` : `Editar ${D}`, x = n.value;
    if (x !== null) {
      qe(x, l, U, f, g, $, V);
      return;
    }
    const G = {
      campos: W(g),
      ayudaCampos: i.campos,
      fila: f === void 0 ? null : f,
      modo: l,
      id: U,
      singular: N.value,
      ejecutar: te,
      onGuardado: () => {
        O(`${N.value} guardado correctamente.`), H();
      },
      _modalState: $
    };
    F({ body: Gr, footer: Ee }, V, G, { size: "md" });
  }
  function qe(l, f, g, U, $, D, V) {
    const x = W($), G = K(je(x, U));
    let me = null;
    const pe = (Be) => Ue(f, g, x, Be, D, () => me);
    D.guardar = () => pe(G);
    const ze = _r({
      modo: f,
      fila: f === "editar" ? U : null,
      campos: x,
      valores: G,
      guardar: pe,
      modalState: D
    }), Ie = l.footer === null ? Ee : l.footer, { code: He } = F({ body: l.componente, footer: Ie }, V, ze, { size: "md" });
    me = He;
  }
  function fe() {
    v("crear") && ce("crear");
  }
  function oe(l) {
    v("editar") && (_(l, "fila"), ce("editar", l));
  }
  function ie(l) {
    if (!v("eliminar")) return;
    _(l, "fila");
    const f = _(l[r], `fila.${r}`);
    z({
      title: "Eliminar",
      text: `¿Eliminar ${N.value.toLowerCase()} (${r}: ${f})? Esta acción no se puede deshacer.`,
      severity_confirmar: "danger",
      confirmar_accion: async () => {
        try {
          const g = await b.delete(`${R}/${f}`);
          if (ge(g)) {
            O(Q(g).message);
            return;
          }
          O(`${N.value} eliminado.`), H();
        } catch (g) {
          de("error al eliminar", g);
        }
      }
    });
  }
  const Y = L(null);
  function Me(l) {
    Y.value = Array.isArray(l) || l === void 0 ? null : l;
  }
  const Re = A(() => {
    const l = [];
    return v("crear") && l.push(new B({
      key: "crud-crear",
      icon: "plus",
      severity: "success",
      label: "Nuevo",
      helpKey: i.botones.crear,
      onClick: () => fe()
    })), v("editar") && l.push(new B({
      key: "crud-editar",
      icon: "pencil",
      severity: "warning",
      label: "Editar",
      helpKey: i.botones.editar,
      isDisabled: () => Y.value === null,
      onClick: () => oe(Y.value)
    })), v("eliminar") && l.push(new B({
      key: "crud-eliminar",
      icon: "trash",
      severity: "danger",
      label: "Eliminar",
      helpKey: i.botones.eliminar,
      isDisabled: () => Y.value === null,
      onClick: () => ie(Y.value)
    })), l;
  }), Te = A(() => {
    const l = [];
    v("editar") && l.push(new B({
      key: "crud-fila-editar",
      icon: "pencil",
      severity: "outline-warning",
      label: "Editar",
      helpKey: i.botones.editar,
      onClick: (f) => oe(f)
    })), v("eliminar") && l.push(new B({
      key: "crud-fila-eliminar",
      icon: "trash",
      severity: "outline-danger",
      label: "Eliminar",
      helpKey: i.botones.eliminar,
      onClick: (f) => ie(f)
    }));
    for (const f of I())
      _(f.key, "accionesExtra[].key"), !(f.permiso !== void 0 && !Ae(c.value, f.permiso)) && l.push(new B({
        key: `extra-${f.key}`,
        icon: f.icon,
        severity: f.severity,
        label: f.label,
        onClick: (g) => f.onClick(g)
      }));
    return l;
  });
  function Le() {
    const l = u(e.elemento);
    return l == null || l.gender === void 0 ? "M" : l.gender;
  }
  const Ge = A(() => {
    const l = {
      lazy: !0,
      infiniteScroll: !1,
      selectionMode: "single",
      elementName: { singular: N.value, gender: Le() },
      dataPipeline: {
        processFields: (f) => {
          const g = X.value;
          return (g === null ? f : or(g)).map(($) => i.campos[$.field] === void 0 ? $ : { ...$, helpKey: i.campos[$.field] });
        }
      },
      // Lookups (<campo>_etiqueta) y multiselect (labels), en texto plano: CrudModulo activa `escaparHtml`.
      valueFormatters: dr(X.value),
      buttons: {
        toolbar: Re.value,
        rowActions: Te.value
      }
    };
    return a.value !== null && (l.pageSize = we(void 0, a.value), l.pageSizeOptions = Oe(a.value)), o !== null && (l.preferencesStore = o), l;
  });
  return {
    api: De,
    tableConfig: Ge,
    puede: v,
    permisosActuales: c,
    camposEfectivos: X,
    puedeListar: A(() => v("listar")),
    accionesActuales: A(() => t.value),
    onRowSelected: Me,
    setTabla: Pe,
    refresh: H,
    filtrosDisponibles: S,
    filtrosEstado: s,
    errorFiltros: E,
    aplicarFiltros: y,
    limpiarFiltros: C,
    paginacion: a,
    ayudaResuelta: i,
    abrirCrear: fe,
    abrirEditar: oe,
    confirmarEliminar: ie,
    ejecutar: te
  };
}
const Br = { class: "crud-modulo" }, Kr = {
  key: 0,
  class: "crud-titulo"
}, Jr = {
  key: 1,
  class: "crud-sin-permiso"
}, Yr = {
  key: 0,
  class: "crud-filtros"
}, Qr = ["aria-expanded"], Wr = {
  key: 0,
  class: "crud-filtros-panel"
}, Xr = ["for"], Zr = ["id", "onUpdate:modelValue"], en = ["value"], rn = ["onUpdate:modelValue", "type", "aria-label"], nn = ["onUpdate:modelValue", "type", "aria-label"], tn = ["onUpdate:modelValue", "aria-label"], on = { value: "si" }, ln = { value: "no" }, an = ["onUpdate:modelValue", "aria-label"], sn = ["value"], un = ["onUpdate:modelValue", "type", "placeholder", "aria-label"], dn = {
  key: 0,
  class: "crud-error"
}, cn = { class: "crud-filtros-acciones" }, bn = {
  __name: "CrudModulo",
  props: {
    recurso: { type: String, required: !0 },
    endpoint: { type: String, required: !0 },
    http: { type: Object, required: !0 },
    permisos: { type: Array, required: !0 },
    campos: { type: Array, default: null },
    titulo: { type: String, default: "" },
    elemento: { type: Object, default: null },
    accionesExtra: { type: Array, default: () => [] },
    pk: { type: String, default: "id" },
    // Dependencia opcional { leer(clave), guardar(clave, valor) } para preferencias de columnas (sin SSO: ver README).
    preferencias: { type: Object, default: null },
    // Configuración de ayuda contextual: { clave, botones: { listar, crear, editar, eliminar, campo } }.
    ayuda: { type: Object, default: null },
    // Operaciones habilitadas: { crear, editar, eliminar, listar } booleanos. Default: todas true.
    // Un botón se muestra sólo si está habilitado aquí Y el usuario tiene `<recurso>.<accion>`.
    acciones: { type: Object, default: null },
    // Formulario personalizado: { componente, footer? } en lugar de FormCrud (y FormCrudFooter).
    formulario: { type: Object, default: null }
  },
  setup(e, { expose: t }) {
    const n = e, r = L(null), o = L(!1), {
      api: i,
      tableConfig: a,
      puedeListar: s,
      accionesActuales: w,
      onRowSelected: E,
      setTabla: F,
      refresh: O,
      filtrosDisponibles: z,
      filtrosEstado: b,
      errorFiltros: R,
      aplicarFiltros: N,
      limpiarFiltros: I
    } = Hr({
      recurso: n.recurso,
      endpoint: n.endpoint,
      http: n.http,
      permisos: A(() => n.permisos),
      campos: A(() => n.campos),
      pk: n.pk,
      elemento: A(() => n.elemento),
      accionesExtra: A(() => n.accionesExtra),
      preferencias: n.preferencias,
      ayuda: n.ayuda,
      acciones: A(() => n.acciones),
      formulario: A(() => n.formulario)
    });
    function T(y) {
      return ne(y);
    }
    function h(y) {
      return xe[y];
    }
    function S(y) {
      return ue(y);
    }
    function d(y) {
      return y.type === "number" ? "number" : y.type === "date" ? "date" : "text";
    }
    return ve(r, (y) => F(y), { immediate: !0 }), ve(a, () => {
      r.value !== null && r.value.applyConfig();
    }), t({ refresh: O }), (y, C) => (m(), p("div", Br, [
      e.titulo ? (m(), p("h2", Kr, j(e.titulo), 1)) : M("", !0),
      u(s) ? (m(), p(q, { key: 2 }, [
        u(z).length > 0 ? (m(), p("div", Yr, [
          k("button", {
            type: "button",
            class: "btn btn-sm btn-outline-secondary",
            "aria-expanded": o.value ? "true" : "false",
            onClick: C[0] || (C[0] = (c) => o.value = !o.value)
          }, j(o.value ? "Ocultar filtros" : "Filtros avanzados"), 9, Qr),
          o.value ? (m(), p("div", Wr, [
            (m(!0), p(q, null, J(u(z), (c) => (m(), p("div", {
              key: c.field,
              class: "crud-filtro-fila"
            }, [
              k("label", {
                for: `crud-filtro-op-${e.recurso}-${c.field}`,
                class: "form-label small mb-0"
              }, j(c.headerName), 9, Xr),
              P(k("select", {
                id: `crud-filtro-op-${e.recurso}-${c.field}`,
                "onUpdate:modelValue": (v) => u(b)[c.field].op = v,
                class: "form-select form-select-sm"
              }, [
                C[3] || (C[3] = k("option", { value: "" }, "Sin filtro", -1)),
                (m(!0), p(q, null, J(T(c), (v) => (m(), p("option", {
                  key: v,
                  value: v
                }, j(h(v)), 9, en))), 128))
              ], 8, Zr), [
                [Z, u(b)[c.field].op]
              ]),
              u(b)[c.field].op === "rango" ? (m(), p(q, { key: 0 }, [
                P(k("input", {
                  "onUpdate:modelValue": (v) => u(b)[c.field].desde = v,
                  type: d(c),
                  class: "form-control form-control-sm",
                  placeholder: "Desde",
                  "aria-label": `${c.headerName} desde`
                }, null, 8, rn), [
                  [ee, u(b)[c.field].desde]
                ]),
                P(k("input", {
                  "onUpdate:modelValue": (v) => u(b)[c.field].hasta = v,
                  type: d(c),
                  class: "form-control form-control-sm",
                  placeholder: "Hasta",
                  "aria-label": `${c.headerName} hasta`
                }, null, 8, nn), [
                  [ee, u(b)[c.field].hasta]
                ])
              ], 64)) : u(b)[c.field].op === "nulo" || c.type === "boolean" && u(b)[c.field].op !== "" && u(b)[c.field].op !== "en" ? P((m(), p("select", {
                key: 1,
                "onUpdate:modelValue": (v) => u(b)[c.field].valor = v,
                class: "form-select form-select-sm",
                "aria-label": `${c.headerName} valor`
              }, [
                C[4] || (C[4] = k("option", { value: "" }, "—", -1)),
                k("option", on, j(u(b)[c.field].op === "nulo" ? "Sí" : "Sí / verdadero"), 1),
                k("option", ln, j(u(b)[c.field].op === "nulo" ? "No" : "No / falso"), 1)
              ], 8, tn)), [
                [Z, u(b)[c.field].valor]
              ]) : u(b)[c.field].op !== "" && u(b)[c.field].op !== "en" && S(c).length > 0 ? P((m(), p("select", {
                key: 2,
                "onUpdate:modelValue": (v) => u(b)[c.field].valor = v,
                class: "form-select form-select-sm",
                "aria-label": `${c.headerName} valor`
              }, [
                C[5] || (C[5] = k("option", { value: "" }, "—", -1)),
                (m(!0), p(q, null, J(S(c), (v) => (m(), p("option", {
                  key: String(v.value),
                  value: String(v.value)
                }, j(v.label), 9, sn))), 128))
              ], 8, an)), [
                [Z, u(b)[c.field].valor]
              ]) : u(b)[c.field].op !== "" ? P((m(), p("input", {
                key: 3,
                "onUpdate:modelValue": (v) => u(b)[c.field].valor = v,
                type: u(b)[c.field].op === "en" ? "text" : d(c),
                class: "form-control form-control-sm",
                placeholder: u(b)[c.field].op === "en" ? "Valores separados por coma" : "Valor",
                "aria-label": `${c.headerName} valor`
              }, null, 8, un)), [
                [ee, u(b)[c.field].valor]
              ]) : M("", !0)
            ]))), 128)),
            u(R) ? (m(), p("div", dn, j(u(R)), 1)) : M("", !0),
            k("div", cn, [
              k("button", {
                type: "button",
                class: "btn btn-sm btn-primary",
                onClick: C[1] || (C[1] = (...c) => u(N) && u(N)(...c))
              }, "Aplicar filtros"),
              k("button", {
                type: "button",
                class: "btn btn-sm btn-outline-secondary",
                onClick: C[2] || (C[2] = (...c) => u(I) && u(I)(...c))
              }, "Limpiar")
            ])
          ])) : M("", !0)
        ])) : M("", !0),
        Ye(u(Qe), {
          ref_key: "tabla",
          ref: r,
          id: e.recurso,
          api: u(i),
          config: u(a),
          "escapar-html": "",
          onRowSelected: u(E)
        }, null, 8, ["id", "api", "config", "onRowSelected"])
      ], 64)) : (m(), p("div", Jr, [
        u(w).listar === !1 ? (m(), p(q, { key: 0 }, [
          re("Este listado está deshabilitado.")
        ], 64)) : (m(), p(q, { key: 1 }, [
          re("No tenés permiso para ver este listado (" + j(e.recurso) + ".listar).", 1)
        ], 64))
      ]))
    ]));
  }
};
export {
  $e as ACCIONES,
  bn as CrudModulo,
  xe as ETIQUETAS_OPERADOR,
  hr as accionPermitida,
  yr as atributosAyuda,
  W as camposFormulario,
  br as clavePreferenciasTabla,
  mr as combinarFiltros,
  fr as construirFiltrosAvanzados,
  _r as construirParametrosFormulario,
  lr as construirPayload,
  vr as crearAdaptadorPreferencias,
  yn as crearPreferenciasLocales,
  bn as default,
  kr as erroresDeRespuesta,
  Q as extraerError,
  or as fieldsDefDesdeCampos,
  Se as formTypeDeCampo,
  Fe as normalizarAcciones,
  wr as normalizarFormulario,
  Oe as opcionesTamanoPagina,
  ne as operadoresDeFiltro,
  we as pageSizeAceptado,
  rr as permisosDeRecurso,
  Ne as procesarGuardado,
  pr as resolverAyuda,
  Ae as tienePermiso,
  Hr as useCrud,
  ir as validarFormulario,
  je as valoresIniciales
};
//# sourceMappingURL=vue-greenborn-crud.js.map
